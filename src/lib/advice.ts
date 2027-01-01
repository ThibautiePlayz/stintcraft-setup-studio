import type {
  AdviceFeedbackEntry,
  ParamKey,
  SavedSetup,
  SetupParams,
  SymptomId,
} from '../types';
import {
  PARAM_META,
  formatParamValue,
  formatParamWithUnit,
  formatSignedParam,
  getParamLimits,
  roundParam,
} from './params';
import { getEffectiveLimits, normalizeBrief } from './brief';
import { computeBalance, type Confidence } from './analysis';
import { applyRawChanges } from './setupOps';
import { isLmu } from './game';

export type SymptomGroupId = 'entry' | 'mid' | 'exit' | 'ride';

export interface SymptomDef {
  id: SymptomId;
  label: string;
  desc: string;
  group: SymptomGroupId;
}

export interface SymptomGroup {
  id: SymptomGroupId;
  title: string;
  hint: string;
  symptoms: SymptomDef[];
}

export const SYMPTOM_GROUPS: SymptomGroup[] = [
  {
    id: 'entry',
    title: 'Corner entry',
    hint: 'Turn-in and braking',
    symptoms: [
      { id: 'entry_push', label: "Won't turn in", desc: 'Understeer as I turn in', group: 'entry' },
      { id: 'entry_lock', label: 'Front locks', desc: 'Inside front locks under braking', group: 'entry' },
      { id: 'entry_loose', label: 'Rear steps out', desc: 'Loose under braking or trail braking', group: 'entry' },
    ],
  },
  {
    id: 'mid',
    title: 'Mid-corner',
    hint: 'Apex speed',
    symptoms: [
      { id: 'mid_push_slow', label: 'Push in slow corners', desc: "Won't bite at low speed", group: 'mid' },
      { id: 'mid_push_fast', label: 'Push in fast corners', desc: 'Needs steering at speed', group: 'mid' },
      { id: 'apex_no_rotation', label: "Won't rotate at apex", desc: 'Stuck mid-corner', group: 'mid' },
      { id: 'mid_loose_slow', label: 'Loose in slow corners', desc: 'Rear slides at low speed', group: 'mid' },
      { id: 'mid_loose_fast', label: 'Loose in fast corners', desc: 'Rear feels nervous at speed', group: 'mid' },
    ],
  },
  {
    id: 'exit',
    title: 'Corner exit',
    hint: 'Throttle and traction',
    symptoms: [
      { id: 'exit_push', label: 'Pushes on throttle', desc: "Won't turn as power goes down", group: 'exit' },
      { id: 'exit_wheelspin', label: 'Wheelspin', desc: 'Rear spins up on throttle', group: 'exit' },
      { id: 'exit_snap', label: 'Snap oversteer', desc: 'Sudden rear breakaway', group: 'exit' },
    ],
  },
  {
    id: 'ride',
    title: 'Brakes, kerbs & bumps',
    hint: 'Stability and clearance',
    symptoms: [
      { id: 'brake_instability', label: 'Unstable under braking', desc: 'Rear dances when I brake', group: 'ride' },
      { id: 'kerb_harsh', label: 'Harsh over kerbs', desc: 'Crashes over bumps and kerbs', group: 'ride' },
      { id: 'bottoming_front', label: 'Front bottoms out', desc: 'Scrapes on crests and kerbs', group: 'ride' },
      { id: 'bottoming_rear', label: 'Rear bottoms out', desc: 'Scrapes under load or compression', group: 'ride' },
    ],
  },
];

export const SYMPTOMS: SymptomDef[] = SYMPTOM_GROUPS.flatMap((group) => group.symptoms);
export const SYMPTOM_MAP: Record<SymptomId, SymptomDef> = Object.fromEntries(
  SYMPTOMS.map((symptom) => [symptom.id, symptom]),
) as Record<SymptomId, SymptomDef>;

const CONFLICT_PAIRS: [SymptomId, SymptomId][] = [
  ['entry_push', 'entry_loose'],
  ['mid_push_slow', 'mid_loose_slow'],
  ['mid_push_fast', 'mid_loose_fast'],
  ['exit_push', 'exit_wheelspin'],
  ['exit_push', 'exit_snap'],
];

export function findConflicts(debrief: SymptomId[]): { a: SymptomDef; b: SymptomDef }[] {
  const selected = new Set(debrief);
  const conflicts: { a: SymptomDef; b: SymptomDef }[] = [];
  for (const [left, right] of CONFLICT_PAIRS) {
    if (selected.has(left) && selected.has(right)) {
      conflicts.push({ a: SYMPTOM_MAP[left], b: SYMPTOM_MAP[right] });
    }
  }
  return conflicts;
}

type Priority = 1 | 2 | 3;

interface RuleChange {
  key: ParamKey;
  delta: number;
}

interface RuleDef {
  id: string;
  symptoms: SymptomId[];
  priority: Priority;
  confidence: Confidence;
  title: string;
  why: string;
  watch: string;
  changes: RuleChange[];
}

const rules: RuleDef[] = [
  // ── Corner entry ──────────────────────────────────────────────────────────
  {
    id: 'entry-brake-rear',
    symptoms: ['entry_push'],
    priority: 1,
    confidence: 'High',
    title: 'Move brake bias 0.5% rearward',
    why: 'More rear brake torque helps the nose rotate while you trail brake.',
    watch: 'The rear may feel lighter on entry. Back out if it starts to step out.',
    changes: [{ key: 'brakeBias', delta: -0.5 }],
  },
  {
    id: 'entry-front-arb-soft',
    symptoms: ['entry_push'],
    priority: 2,
    confidence: 'Medium',
    title: 'Soften front ARB by 1 click',
    why: 'Less front roll stiffness lets the front tires bite at turn-in.',
    watch: 'More body roll; kerb response may change.',
    changes: [{ key: 'arbFront', delta: -1 }],
  },
  {
    id: 'entry-toe-out',
    symptoms: ['entry_push'],
    priority: 2,
    confidence: 'Medium',
    title: 'Add 0.04° front toe-out',
    why: 'A little toe-out sharpens the first part of turn-in.',
    watch: 'Tires wear faster and the car may wander on straights.',
    changes: [{ key: 'toeFront', delta: -0.04 }],
  },
  {
    id: 'entry-front-pressure-low',
    symptoms: ['entry_push'],
    priority: 3,
    confidence: 'Medium',
    title: 'Lower front cold pressures by 0.2 psi',
    why: 'A slightly softer front tire helps the front axle grip at low speed.',
    watch: 'Check hot pressures so they stay in your target window.',
    changes: [
      { key: 'tirePsiLF', delta: -0.2 },
      { key: 'tirePsiRF', delta: -0.2 },
    ],
  },
  {
    id: 'entry-front-bump-soft',
    symptoms: ['entry_push'],
    priority: 3,
    confidence: 'Medium',
    title: 'Soften front bump 1 click',
    why: 'Softer compression lets the front suspension absorb load transfer at turn-in.',
    watch: 'The front may feel less controlled over fast direction changes.',
    changes: [{ key: 'bumpFront', delta: -1 }],
  },
  {
    id: 'lock-brake-rear',
    symptoms: ['entry_lock'],
    priority: 1,
    confidence: 'High',
    title: 'Move brake bias 0.5% rearward',
    why: 'Less front brake torque makes an inside-front lock less likely.',
    watch: 'Watch for rear lockups when you release the brake.',
    changes: [{ key: 'brakeBias', delta: -0.5 }],
  },
  {
    id: 'lock-front-pressure-low',
    symptoms: ['entry_lock'],
    priority: 2,
    confidence: 'Medium',
    title: 'Lower front cold pressures by 0.2 psi',
    why: 'A slightly larger front contact patch can help the fronts slow the car without locking.',
    watch: 'Check hot pressures so they stay in your window.',
    changes: [
      { key: 'tirePsiLF', delta: -0.2 },
      { key: 'tirePsiRF', delta: -0.2 },
    ],
  },
  {
    id: 'brake-bias-forward',
    symptoms: ['entry_loose', 'brake_instability'],
    priority: 1,
    confidence: 'High',
    title: 'Move brake bias 0.5% forward',
    why: 'Less rear brake torque keeps the rear planted while you brake.',
    watch: 'The front may lock earlier; release the brake smoothly.',
    changes: [{ key: 'brakeBias', delta: 0.5 }],
  },
  {
    id: 'entry-rear-arb-soft',
    symptoms: ['entry_loose', 'brake_instability'],
    priority: 2,
    confidence: 'Medium',
    title: 'Soften rear ARB by 1 click',
    why: 'Lets the rear tires stay planted as load moves forward under braking.',
    watch: 'More body roll and slightly slower rotation.',
    changes: [{ key: 'arbRear', delta: -1 }],
  },
  {
    id: 'entry-rear-toe-in',
    symptoms: ['entry_loose', 'brake_instability'],
    priority: 2,
    confidence: 'Medium',
    title: 'Add 0.04° rear toe-in',
    why: 'Extra rear toe-in calms the rear under braking and on entry.',
    watch: 'A little more drag and rear tire wear.',
    changes: [{ key: 'toeRear', delta: 0.04 }],
  },
  {
    id: 'entry-rear-camber-more',
    symptoms: ['entry_loose'],
    priority: 3,
    confidence: 'Medium',
    title: 'Add 0.1° more rear camber',
    why: 'More negative rear camber adds rear grip on entry.',
    watch: 'Check inner-edge rear temperatures and wear.',
    changes: [
      { key: 'camberLR', delta: -0.1 },
      { key: 'camberRR', delta: -0.1 },
    ],
  },

  // ── Mid-corner: push ───────────────────────────────────────────────────────
  {
    id: 'mid-front-arb-soft',
    symptoms: ['mid_push_slow', 'apex_no_rotation'],
    priority: 1,
    confidence: 'High',
    title: 'Soften front ARB by 1 click',
    why: 'Less front roll stiffness moves grip to the front axle in slow corners.',
    watch: 'More body roll; the front may feel slower to take a set.',
    changes: [{ key: 'arbFront', delta: -1 }],
  },
  {
    id: 'mid-rear-arb-stiff',
    symptoms: ['mid_push_slow', 'apex_no_rotation'],
    priority: 2,
    confidence: 'High',
    title: 'Stiffen rear ARB by 1 click',
    why: 'More rear roll stiffness helps the rear rotate in slow corners.',
    watch: 'The rear may get nervous on exit or over bumps.',
    changes: [{ key: 'arbRear', delta: 1 }],
  },
  {
    id: 'mid-front-camber-more',
    symptoms: ['mid_push_slow', 'apex_no_rotation'],
    priority: 2,
    confidence: 'Medium',
    title: 'Add 0.1° more front camber',
    why: 'More negative front camber increases front grip at the apex.',
    watch: 'Watch inner-edge tire temperatures and wear.',
    changes: [
      { key: 'camberLF', delta: -0.1 },
      { key: 'camberRF', delta: -0.1 },
    ],
  },
  {
    id: 'mid-front-pressure-low',
    symptoms: ['mid_push_slow', 'apex_no_rotation'],
    priority: 3,
    confidence: 'Medium',
    title: 'Lower front cold pressures by 0.2 psi',
    why: 'A slightly softer front tire helps the front axle bite at low speed.',
    watch: 'Check hot pressures so they stay in your target window.',
    changes: [
      { key: 'tirePsiLF', delta: -0.2 },
      { key: 'tirePsiRF', delta: -0.2 },
    ],
  },
  {
    id: 'mid-front-spring-soft',
    symptoms: ['mid_push_slow', 'apex_no_rotation'],
    priority: 3,
    confidence: 'Low',
    title: 'Soften front springs by 10 N/mm',
    why: 'Softer front springs help the front tires follow the road and find grip.',
    watch: 'Ride height and perches may need to be reset in the garage.',
    changes: [{ key: 'springFront', delta: -10 }],
  },
  {
    id: 'fast-rear-wing-less',
    symptoms: ['mid_push_fast'],
    priority: 1,
    confidence: 'High',
    title: 'Reduce rear wing by 1 setting',
    why: 'Less rear downforce shifts the aero balance forward at speed.',
    watch: 'The rear will be lighter in fast corners and under braking.',
    changes: [{ key: 'rearWing', delta: -1 }],
  },
  {
    id: 'fast-front-arb-soft',
    symptoms: ['mid_push_fast'],
    priority: 2,
    confidence: 'Medium',
    title: 'Soften front ARB by 1 click',
    why: 'Less front roll stiffness adds front grip through fast corners.',
    watch: 'More body roll; check the car over kerbs.',
    changes: [{ key: 'arbFront', delta: -1 }],
  },
  {
    id: 'fast-rear-arb-stiff',
    symptoms: ['mid_push_fast'],
    priority: 2,
    confidence: 'Medium',
    title: 'Stiffen rear ARB by 1 click',
    why: 'More rear roll stiffness helps the car rotate at speed.',
    watch: 'The rear may feel lighter over fast crests and bumps.',
    changes: [{ key: 'arbRear', delta: 1 }],
  },
  {
    id: 'fast-front-rh-lower',
    symptoms: ['mid_push_fast'],
    priority: 3,
    confidence: 'Low',
    title: 'Lower front ride height by 1 mm',
    why: 'A lower front ride height usually adds front downforce at speed.',
    watch: 'Only do this if the car is not bottoming. Check clearance in the garage.',
    changes: [{ key: 'rideHeightFront', delta: -1 }],
  },
  {
    id: 'fast-front-spring-soft',
    symptoms: ['mid_push_fast'],
    priority: 3,
    confidence: 'Low',
    title: 'Soften front springs by 10 N/mm',
    why: 'A softer front spring can help the front axle find grip through fast corners.',
    watch: 'Ride height and perches may need to be reset in the garage.',
    changes: [{ key: 'springFront', delta: -10 }],
  },

  // ── Mid-corner: loose ──────────────────────────────────────────────────────
  {
    id: 'loose-rear-arb-soft',
    symptoms: ['mid_loose_slow'],
    priority: 1,
    confidence: 'High',
    title: 'Soften rear ARB by 1 click',
    why: 'A softer rear bar helps the rear tires stay planted in slow corners.',
    watch: 'More body roll and slightly slower turn-in.',
    changes: [{ key: 'arbRear', delta: -1 }],
  },
  {
    id: 'loose-front-arb-stiff',
    symptoms: ['mid_loose_slow'],
    priority: 2,
    confidence: 'High',
    title: 'Stiffen front ARB by 1 click',
    why: 'More front roll stiffness reduces rear grip and calms rotation.',
    watch: 'The front may push in slower corners and over kerbs.',
    changes: [{ key: 'arbFront', delta: 1 }],
  },
  {
    id: 'loose-rear-camber-more',
    symptoms: ['mid_loose_slow'],
    priority: 2,
    confidence: 'Medium',
    title: 'Add 0.1° more rear camber',
    why: 'More negative rear camber adds rear grip at the apex.',
    watch: 'Check inner-edge rear temperatures and wear.',
    changes: [
      { key: 'camberLR', delta: -0.1 },
      { key: 'camberRR', delta: -0.1 },
    ],
  },
  {
    id: 'loose-rear-pressure-low',
    symptoms: ['mid_loose_slow'],
    priority: 3,
    confidence: 'Medium',
    title: 'Lower rear cold pressures by 0.2 psi',
    why: 'Lower pressure adds contact patch and calms the rear at low speed.',
    watch: 'Check hot pressures so they do not fall too low.',
    changes: [
      { key: 'tirePsiLR', delta: -0.2 },
      { key: 'tirePsiRR', delta: -0.2 },
    ],
  },
  {
    id: 'loose-rear-toe-in',
    symptoms: ['mid_loose_slow'],
    priority: 3,
    confidence: 'Medium',
    title: 'Add 0.04° rear toe-in',
    why: 'A little more rear toe-in settles the rear at the apex.',
    watch: 'Extra drag and rear tire wear.',
    changes: [{ key: 'toeRear', delta: 0.04 }],
  },
  {
    id: 'fast-loose-wing-more',
    symptoms: ['mid_loose_fast'],
    priority: 1,
    confidence: 'High',
    title: 'Add 1 setting of rear wing',
    why: 'More rear downforce plants the rear in fast corners.',
    watch: 'More drag and possible high-speed understeer.',
    changes: [{ key: 'rearWing', delta: 1 }],
  },
  {
    id: 'fast-loose-rear-arb-soft',
    symptoms: ['mid_loose_fast'],
    priority: 2,
    confidence: 'High',
    title: 'Soften rear ARB by 1 click',
    why: 'A softer rear bar calms the rear through fast corners.',
    watch: 'More understeer in slower corners.',
    changes: [{ key: 'arbRear', delta: -1 }],
  },
  {
    id: 'fast-loose-front-arb-stiff',
    symptoms: ['mid_loose_fast'],
    priority: 2,
    confidence: 'Medium',
    title: 'Stiffen front ARB by 1 click',
    why: 'More front roll stiffness reduces rear grip and settles high-speed rotation.',
    watch: 'The front may push over kerbs.',
    changes: [{ key: 'arbFront', delta: 1 }],
  },
  {
    id: 'fast-loose-rear-camber-more',
    symptoms: ['mid_loose_fast'],
    priority: 3,
    confidence: 'Low',
    title: 'Add 0.1° more rear camber',
    why: 'More negative rear camber adds rear grip through fast corners.',
    watch: 'Check inner-edge rear temperatures and wear.',
    changes: [
      { key: 'camberLR', delta: -0.1 },
      { key: 'camberRR', delta: -0.1 },
    ],
  },

  // ── Corner exit ────────────────────────────────────────────────────────────
  {
    id: 'exit-rear-arb-stiff',
    symptoms: ['exit_push'],
    priority: 1,
    confidence: 'Medium',
    title: 'Stiffen rear ARB by 1 click',
    why: 'Reducing rear grip on throttle helps the car rotate out of the corner.',
    watch: 'Easy to overdo: wheelspin can replace the push.',
    changes: [{ key: 'arbRear', delta: 1 }],
  },
  {
    id: 'exit-rear-wing-less',
    symptoms: ['exit_push'],
    priority: 2,
    confidence: 'Medium',
    title: 'Reduce rear wing by 1 setting',
    why: 'Less rear downforce lets the rear rotate on throttle at speed.',
    watch: 'Watch high-speed stability and traction.',
    changes: [{ key: 'rearWing', delta: -1 }],
  },
  {
    id: 'exit-rear-toe-less',
    symptoms: ['exit_push'],
    priority: 3,
    confidence: 'Low',
    title: 'Reduce rear toe-in by 0.04°',
    why: 'Less rear toe-in frees the rear to rotate on throttle.',
    watch: 'The rear may feel less planted under braking.',
    changes: [{ key: 'toeRear', delta: -0.04 }],
  },
  {
    id: 'exit-rear-spring-stiff',
    symptoms: ['exit_push'],
    priority: 3,
    confidence: 'Low',
    title: 'Stiffen rear springs by 10 N/mm',
    why: 'More rear spring rate shifts grip forward under power.',
    watch: 'May make the rear edgier over bumps; re-check ride heights.',
    changes: [{ key: 'springRear', delta: 10 }],
  },
  {
    id: 'spin-rear-pressure-low',
    symptoms: ['exit_wheelspin'],
    priority: 1,
    confidence: 'High',
    title: 'Lower rear cold pressures by 0.2 psi',
    why: 'More rubber on the road helps the rear tires put power down.',
    watch: 'Stay inside your hot-pressure window; do not go below it.',
    changes: [
      { key: 'tirePsiLR', delta: -0.2 },
      { key: 'tirePsiRR', delta: -0.2 },
    ],
  },
  {
    id: 'spin-rear-arb-soft',
    symptoms: ['exit_wheelspin'],
    priority: 2,
    confidence: 'High',
    title: 'Soften rear ARB by 1 click',
    why: 'A softer rear bar lets the rear tires share load better under power.',
    watch: 'More understeer and body roll.',
    changes: [{ key: 'arbRear', delta: -1 }],
  },
  {
    id: 'spin-rear-toe-in',
    symptoms: ['exit_wheelspin'],
    priority: 2,
    confidence: 'Medium',
    title: 'Add 0.04° rear toe-in',
    why: 'More rear toe-in settles the rear under throttle.',
    watch: 'A little more drag and rear tire wear.',
    changes: [{ key: 'toeRear', delta: 0.04 }],
  },
  {
    id: 'spin-rear-bump-soft',
    symptoms: ['exit_wheelspin'],
    priority: 3,
    confidence: 'Medium',
    title: 'Soften rear bump 1 click',
    why: 'Lets the rear suspension absorb bumps while the car is squatting.',
    watch: 'Less control of body movement under braking.',
    changes: [{ key: 'bumpRear', delta: -1 }],
  },
  {
    id: 'spin-drive-ramp-more',
    symptoms: ['exit_wheelspin'],
    priority: 3,
    confidence: 'Low',
    title: 'Increase drive ramp by 5°',
    why: 'More locking under power can send torque to the tire with grip.',
    watch: 'Adds exit understeer and can make the car feel locked.',
    changes: [{ key: 'driveRamp', delta: 5 }],
  },
  {
    id: 'snap-rear-toe-in',
    symptoms: ['exit_snap'],
    priority: 1,
    confidence: 'High',
    title: 'Add 0.04° rear toe-in',
    why: 'Rear toe-in damps sudden rotation under throttle.',
    watch: 'More drag and rear tire wear.',
    changes: [{ key: 'toeRear', delta: 0.04 }],
  },
  {
    id: 'snap-rear-arb-soft',
    symptoms: ['exit_snap'],
    priority: 2,
    confidence: 'High',
    title: 'Soften rear ARB by 1 click',
    why: 'A softer rear bar makes the rear grip break away more gently.',
    watch: 'More understeer and body roll.',
    changes: [{ key: 'arbRear', delta: -1 }],
  },
  {
    id: 'snap-rear-wing-more',
    symptoms: ['exit_snap'],
    priority: 2,
    confidence: 'Medium',
    title: 'Add 1 setting of rear wing',
    why: 'More rear downforce settles the rear when power goes down.',
    watch: 'More drag and exit understeer.',
    changes: [{ key: 'rearWing', delta: 1 }],
  },
  {
    id: 'snap-rear-pressure-low',
    symptoms: ['exit_snap'],
    priority: 3,
    confidence: 'Medium',
    title: 'Lower rear cold pressures by 0.2 psi',
    why: 'More rear contact patch helps the rear stay hooked up under throttle.',
    watch: 'Check hot pressures so they do not fall too low.',
    changes: [
      { key: 'tirePsiLR', delta: -0.2 },
      { key: 'tirePsiRR', delta: -0.2 },
    ],
  },
  {
    id: 'snap-rear-camber-more',
    symptoms: ['exit_snap'],
    priority: 3,
    confidence: 'Low',
    title: 'Add 0.1° more rear camber',
    why: 'More rear camber adds grip as the car leans on exit.',
    watch: 'Check inner-edge rear temperatures and wear.',
    changes: [
      { key: 'camberLR', delta: -0.1 },
      { key: 'camberRR', delta: -0.1 },
    ],
  },

  // ── Kerbs, bumps and bottoming ─────────────────────────────────────────────
  {
    id: 'kerb-bump-soft',
    symptoms: ['kerb_harsh'],
    priority: 1,
    confidence: 'High',
    title: 'Soften bump 1 click front and rear',
    why: 'Softer compression damping lets the suspension absorb kerbs and bumps.',
    watch: 'The car may move more over crests and quick direction changes.',
    changes: [
      { key: 'bumpFront', delta: -1 },
      { key: 'bumpRear', delta: -1 },
    ],
  },
  {
    id: 'kerb-front-arb-soft',
    symptoms: ['kerb_harsh'],
    priority: 2,
    confidence: 'Medium',
    title: 'Soften front ARB by 1 click',
    why: 'A softer front bar lets the front suspension work independently over kerbs.',
    watch: 'More front body roll.',
    changes: [{ key: 'arbFront', delta: -1 }],
  },
  {
    id: 'kerb-rear-arb-soft',
    symptoms: ['kerb_harsh'],
    priority: 2,
    confidence: 'Medium',
    title: 'Soften rear ARB by 1 click',
    why: 'A softer rear bar lets the rear suspension absorb kerbs and bumps.',
    watch: 'More rear body roll.',
    changes: [{ key: 'arbRear', delta: -1 }],
  },
  {
    id: 'kerb-rebound-soft',
    symptoms: ['kerb_harsh'],
    priority: 3,
    confidence: 'Low',
    title: 'Soften rebound 1 click front and rear',
    why: 'Softer rebound lets the wheels follow the road after a kerb.',
    watch: 'Less body control after large bumps.',
    changes: [
      { key: 'reboundFront', delta: -1 },
      { key: 'reboundRear', delta: -1 },
    ],
  },
  {
    id: 'bottom-front-rh-up',
    symptoms: ['bottoming_front'],
    priority: 1,
    confidence: 'High',
    title: 'Raise front ride height by 1 mm',
    why: 'Extra clearance stops the front from grounding on crests and kerbs.',
    watch: 'May reduce front downforce at speed. Confirm the new ride height in the garage.',
    changes: [{ key: 'rideHeightFront', delta: 1 }],
  },
  {
    id: 'bottom-front-spring-up',
    symptoms: ['bottoming_front'],
    priority: 2,
    confidence: 'Low',
    title: 'Stiffen front springs by 10 N/mm',
    why: 'More front spring rate resists bottoming under compression.',
    watch: 'Re-check ride heights and perches; the front may feel sharper over bumps.',
    changes: [{ key: 'springFront', delta: 10 }],
  },
  {
    id: 'bottom-rear-rh-up',
    symptoms: ['bottoming_rear'],
    priority: 1,
    confidence: 'High',
    title: 'Raise rear ride height by 1 mm',
    why: 'Extra clearance stops the rear from grounding under compression.',
    watch: 'Confirm the new ride height and aero balance in the garage.',
    changes: [{ key: 'rideHeightRear', delta: 1 }],
  },
  {
    id: 'bottom-rear-spring-up',
    symptoms: ['bottoming_rear'],
    priority: 2,
    confidence: 'Low',
    title: 'Stiffen rear springs by 10 N/mm',
    why: 'More rear spring rate resists bottoming under load.',
    watch: 'Re-check ride heights and perches.',
    changes: [{ key: 'springRear', delta: 10 }],
  },
];

export const RULE_COUNT = rules.length;

export interface ChangeDetail {
  key: ParamKey;
  label: string;
  short: string;
  unit: string;
  before: number;
  after: number;
  delta: number;
  beforeText: string;
  afterText: string;
  deltaText: string;
}

export interface Recommendation {
  id: string;
  signature: string;
  title: string;
  why: string;
  watch: string;
  confidence: Confidence;
  priority: Priority;
  score: number;
  addresses: SymptomId[];
  addressLabels: string[];
  changeDetails: ChangeDetail[];
  limitNote: string | null;
  balanceBefore: number;
  balanceAfter: number;
  feedbackStats: FeedbackStats | null;
}

export interface FeedbackStats {
  attempts: number;
  better: number;
  same: number;
  worse: number;
  hitRate: number;
}

export interface PlanResult {
  recommendations: Recommendation[];
  conflicts: { a: SymptomDef; b: SymptomDef }[];
  hiddenByApplication: number;
  blockedByLimit: number;
}

export function ruleSignature(changes: { key: ParamKey; delta: number }[]): string {
  return changes
    .map((change) => `${change.key}:${change.delta}`)
    .sort()
    .join('|');
}

const RULE_INFO = new Map<string, { id: string; title: string; symptoms: SymptomId[] }>();
for (const rule of rules) {
  const signature = ruleSignature(rule.changes);
  if (!RULE_INFO.has(signature)) {
    RULE_INFO.set(signature, {
      id: rule.id,
      title: rule.title,
      symptoms: [...rule.symptoms],
    });
  }
}

export function ruleInfoBySignature(signature: string): { id: string; title: string; symptoms: SymptomId[] } | null {
  return RULE_INFO.get(signature) ?? null;
}

export function carFeedbackKey(setup: SavedSetup): string {
  return (setup.carId || setup.carName).trim().toLowerCase();
}

export function feedbackStatsFor(
  feedback: AdviceFeedbackEntry[],
  ruleId: string,
  carKey?: string,
  signature?: string,
): FeedbackStats | null {
  const entries = feedback.filter((entry) => {
    if (entry.ruleId !== ruleId && (!signature || entry.signature !== signature)) return false;
    if (carKey && entry.carKey.trim().toLowerCase() !== carKey.trim().toLowerCase()) return false;
    return true;
  });
  if (!entries.length) return null;
  const better = entries.filter((entry) => entry.rating === 'better').length;
  const same = entries.filter((entry) => entry.rating === 'same').length;
  const worse = entries.filter((entry) => entry.rating === 'worse').length;
  return {
    attempts: entries.length,
    better,
    same,
    worse,
    hitRate: Math.round(((better + same * 0.5) / entries.length) * 100),
  };
}

export function summarizeFeedback(feedback: AdviceFeedbackEntry[]): FeedbackStats & { cars: number } {
  const better = feedback.filter((entry) => entry.rating === 'better').length;
  const same = feedback.filter((entry) => entry.rating === 'same').length;
  const worse = feedback.filter((entry) => entry.rating === 'worse').length;
  return {
    attempts: feedback.length,
    better,
    same,
    worse,
    hitRate: feedback.length ? Math.round(((better + same * 0.5) / feedback.length) * 100) : 0,
    cars: new Set(feedback.map((entry) => entry.carKey)).size,
  };
}

const priorityScore: Record<Priority, number> = { 1: 100, 2: 65, 3: 35 };
const confidenceScore: Record<Confidence, number> = { High: 12, Medium: 4, Low: -6 };

interface ResolvedRule {
  rule: RuleDef;
  signature: string;
  details: ChangeDetail[];
  nextParams: SetupParams;
  score: number;
  limitNote: string | null;
}

interface RuleAttempt {
  resolved: ResolvedRule | null;
  blockedByLimit: boolean;
}

function unitSuffix(unit: string): string {
  return unit === '%' ? '%' : ` ${unit}`;
}

function lmuDelta(key: ParamKey, delta: number): number {
  const sign = Math.sign(delta);
  if (!sign) return 0;
  switch (key) {
    case 'tirePsiLF':
    case 'tirePsiRF':
    case 'tirePsiLR':
    case 'tirePsiRR':
      return sign * 2; // 2 kPa per step
    case 'camberLF':
    case 'camberRF':
    case 'camberLR':
    case 'camberRR':
    case 'toeFront':
    case 'toeRear':
    case 'springFront':
    case 'springRear':
    case 'driveRamp':
    case 'coastRamp':
    case 'diffPreload':
      return sign;
    case 'rearWing':
      // LMU wing limits are setting indexes; one click is a safe step.
      return sign;
    default:
      return delta;
  }
}

function lmuRuleTitle(setup: SavedSetup, title: string): string {
  let out = title
    .replace(/0\.2 psi/g, '2 kPa')
    .replace(/0\.04°/g, '1 click')
    .replace(/0\.1°/g, '1 click')
    .replace(/10 N\/mm/g, '1 setting')
    .replace(/by 5°/g, 'by 1 setting');
  if (setup.carClass === 'Hypercar' || setup.carClass === 'LMP3') {
    out = out.replace(/rear wing by 1 setting/g, 'rear wing by 1 P step');
  }
  return out;
}

function resolveRule(setup: SavedSetup, rule: RuleDef): RuleAttempt {
  const details: ChangeDetail[] = [];
  const nextParams: SetupParams = { ...setup.params };
  const brief = normalizeBrief(setup.brief);
  const limitNotes: string[] = [];
  let blockedByLimit = false;
  let clamped = false;
  const changes = isLmu()
    ? rule.changes.map((change) => ({ key: change.key, delta: lmuDelta(change.key, change.delta) }))
    : rule.changes;
  const baseTitle = isLmu() ? lmuRuleTitle(setup, rule.title) : rule.title;

  for (const change of changes) {
    const before = setup.params[change.key];
    if (before === null) return { resolved: null, blockedByLimit: false };
    const meta = PARAM_META[change.key];
    const eps = 10 ** -meta.precision / 2;
    const baseline = setup.reference.params[change.key];
    const desired = roundParam(change.key, before + change.delta);

    const limits = getParamLimits(change.key, baseline);
    if (desired < limits.min - 1e-9 || desired > limits.max + 1e-9) {
      return { resolved: null, blockedByLimit: false };
    }

    // Keep the change inside the built-in season limits and the session brief limits.
    const baseLimits = getParamLimits(change.key, baseline);
    const effective = getEffectiveLimits(change.key, baseline, brief, setup);
    const floor = effective.min > baseLimits.min + 1e-9 ? effective.min : null;
    const ceiling = effective.max < baseLimits.max - 1e-9 ? effective.max : null;
    let after = desired;
    let clampedSide: 'min' | 'max' | null = null;
    if (change.delta < 0 && floor !== null && desired < floor - 1e-9) {
      after = roundParam(change.key, floor);
      clampedSide = 'min';
    } else if (change.delta > 0 && ceiling !== null && desired > ceiling + 1e-9) {
      after = roundParam(change.key, ceiling);
      clampedSide = 'max';
    }

    const moved = Math.abs(after - before) >= eps;
    const rightWay = moved && (after - before) * Math.sign(change.delta) > 0;
    if (!rightWay || after < limits.min - 1e-9 || after > limits.max + 1e-9) {
      // A brief limit blocks this change when the value already sits at the limit
      // or between the current value and the wanted value.
      blockedByLimit =
        (change.delta < 0 && floor !== null && before <= floor + eps) ||
        (change.delta > 0 && ceiling !== null && before >= ceiling - eps);
      return { resolved: null, blockedByLimit };
    }
    if (clampedSide) {
      clamped = true;
      const side = clampedSide === 'min' ? 'minimum' : 'maximum';
      limitNotes.push(`${meta.short} stops at your season/BOP ${side} of ${formatParamWithUnit(change.key, after)}`);
    }

    nextParams[change.key] = after;
    details.push({
      key: change.key,
      label: meta.label,
      short: meta.short,
      unit: meta.unit,
      before,
      after,
      delta: after - before,
      beforeText: formatParamValue(change.key, before),
      afterText: formatParamValue(change.key, after),
      deltaText: formatSignedParam(change.key, after - before),
    });
  }

  if (!details.length) return { resolved: null, blockedByLimit: false };
  const signature = ruleSignature(changes);
  const sameAfter = details.every(
    (detail) => detail.afterText === details[0].afterText && detail.unit === details[0].unit,
  );
  const title =
    clamped && details.length === 1
      ? `${details[0].short}: ${details[0].beforeText} → ${details[0].afterText}${unitSuffix(details[0].unit)} (season/BOP limit)`
      : clamped && sameAfter
        ? `${details.map((detail) => detail.short).join(' + ')} limited to ${details[0].afterText}${unitSuffix(details[0].unit)} (season/BOP limit)`
        : clamped
          ? `${baseTitle} (stopped at season/BOP limit)`
          : baseTitle;
  return {
    resolved: {
      rule: { ...rule, title },
      signature,
      details,
      nextParams,
      score: priorityScore[rule.priority] + confidenceScore[rule.confidence],
      limitNote: limitNotes.length ? limitNotes.join('. ') + '.' : null,
    },
    blockedByLimit: false,
  };
}

export function buildPlan(
  setup: SavedSetup,
  debrief: SymptomId[] = setup.debrief,
  feedback: AdviceFeedbackEntry[] = [],
): PlanResult {
  const conflicts = findConflicts(debrief);
  if (!debrief.length) return { recommendations: [], conflicts, hiddenByApplication: 0, blockedByLimit: 0 };

  const selected = new Set(debrief);
  const applied = new Set(setup.appliedRules);
  const carKey = carFeedbackKey(setup);
  const balanceResult = computeBalance(
    setup.params,
    setup.reference.params,
    'baseline',
    setup.conditions,
    setup.forecastTuning,
  );
  const groups = new Map<
    string,
    {
      resolved: ResolvedRule;
      addresses: Set<SymptomId>;
    }
  >();
  let hiddenByApplication = 0;
  let blockedByLimit = 0;

  for (const rule of rules) {
    const matched = rule.symptoms.filter((symptom) => selected.has(symptom));
    if (!matched.length) continue;
    const attempt = resolveRule(setup, rule);
    if (!attempt.resolved) {
      if (attempt.blockedByLimit) blockedByLimit += 1;
      continue;
    }
    const resolved = attempt.resolved;
    if (applied.has(resolved.signature)) {
      hiddenByApplication += 1;
      continue;
    }
    const existing = groups.get(resolved.signature);
    if (existing) {
      for (const symptom of matched) existing.addresses.add(symptom);
      if (resolved.score > existing.resolved.score) existing.resolved = resolved;
    } else {
      groups.set(resolved.signature, {
        resolved,
        addresses: new Set(matched),
      });
    }
  }

  const recommendations: Recommendation[] = [];
  for (const group of groups.values()) {
    const { resolved, addresses } = group;
    const feedbackStats = feedbackStatsFor(feedback, resolved.rule.id, carKey, resolved.signature);
    const feedbackBoost = feedbackStats
      ? Math.max(-10, Math.min(12, ((feedbackStats.better - feedbackStats.worse) / feedbackStats.attempts) * 12))
      : 0;
    const rec: Recommendation = {
      id: resolved.rule.id,
      signature: resolved.signature,
      title: resolved.rule.title,
      why: resolved.rule.why,
      watch: resolved.rule.watch,
      confidence: resolved.rule.confidence,
      priority: resolved.rule.priority,
      score:
        resolved.score +
        Math.max(0, addresses.size - 1) * 8 +
        feedbackBoost,
      addresses: [...addresses],
      addressLabels: [...addresses].map((symptom) => SYMPTOM_MAP[symptom].label),
      changeDetails: resolved.details,
      limitNote: resolved.limitNote,
      balanceBefore: balanceResult.overall,
      balanceAfter: computeBalance(
        resolved.nextParams,
        setup.reference.params,
        'baseline',
        setup.conditions,
        setup.forecastTuning,
      ).overall,
      feedbackStats,
    };
    recommendations.push(rec);
  }

  recommendations.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.priority !== b.priority) return a.priority - b.priority;
    return a.title.localeCompare(b.title);
  });

  return { recommendations, conflicts, hiddenByApplication, blockedByLimit };
}

export function applyRecommendation(setup: SavedSetup, rec: Recommendation): SavedSetup {
  const updated = applyRawChanges(
    setup,
    rec.changeDetails.map((detail) => ({ key: detail.key, value: detail.after })),
  );
  return {
    ...updated,
    appliedRules: setup.appliedRules.includes(rec.signature)
      ? setup.appliedRules
      : [...setup.appliedRules, rec.signature],
  };
}
