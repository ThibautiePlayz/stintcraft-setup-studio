import type { ParamKey } from '../types';

export type PurposeTag = 'qualifying' | 'sprint' | 'enduro' | 'wet' | 'aggressive' | 'safe';

export interface PurposeTip {
  title: string;
  detail: string;
}

export interface PurposeProfile {
  raw: string;
  tags: PurposeTag[];
  matched: boolean;
  label: string;
  summary: string;
  focus: string[];
  tips: PurposeTip[];
}

export interface PurposeFit {
  tone: 'supports' | 'conflicts';
  note: string;
}

export interface PurposeChange {
  key: ParamKey;
  delta: number;
}

export const PURPOSE_PRESETS: { label: string; value: string }[] = [
  { label: 'Qualifying', value: 'Qualifying' },
  { label: 'Sprint', value: 'Sprint' },
  { label: 'Enduro', value: 'Enduro' },
  { label: 'Wet', value: 'Wet' },
  { label: 'Aggressive', value: 'Aggressive' },
  { label: 'Safe (wet + dry)', value: 'Safe (wet + dry hybrid)' },
];

const TAG_ORDER: PurposeTag[] = ['qualifying', 'sprint', 'enduro', 'wet', 'aggressive', 'safe'];

const TAG_PATTERNS: Record<PurposeTag, RegExp> = {
  qualifying: /\bqualif\w*\b|\bquali\b|\b(?:one|1)[\s-]*lap\s+pace\b|\bsingle[\s-]*lap\b/,
  sprint:
    /\bsprint\w*\b|\bshort[\s-]*(?:race|sprint|stint)s?\b|\bhot\s?lap\w*\b|\btime\s?attack\b|\b1\s?lap\b/,
  enduro:
    /\bendur\w*\b|\b(?:4|6|8|12|24)\s?(?:h|hr|hrs|hour|hours)\b|\blong[\s-]*(?:race|stint|run|distance)\b|\bstint[\s-]*race\b|\bmulti[\s-]*class\b/,
  wet: /\bwet\w*\b|\brain\w*\b|\bdamp\b|\bdrying\b|\bpuddle\w*\b|\bstorm\w*\b|\bmonsoon\b|\bshower\w*\b/,
  aggressive:
    /\baggress\w*\b|\bpeak\w*\b|\bpointy\b|\btwitchy\b|\bmaximum\s+attack\b|\bhot\s?lap\w*\b/,
  safe:
    /\bsafe\w*\b|\bstable\b|\bhybrid\b|\bforgiving\b|\bconsistent\b|\ball[\s-]*round\w*\b|\bmixed[\s-]*(?:condition|weather|race|surface)\w*\b|\bwet\s*(?:and|&|\+|\/)\s*dry\b|\bdry\s*(?:and|&|\+|\/)\s*wet\b/,
};

/** "wet and dry" describes a hybrid purpose, not a pure wet setup. */
const HYBRID_PAIR = /\b(?:wet\s*(?:and|&|\+|\/)\s*dry|dry\s*(?:and|&|\+|\/)\s*wet)\b/g;

const TAG_META: Record<PurposeTag, { label: string; summary: string; focus: string[]; tips: PurposeTip[] }> = {
  qualifying: {
    label: 'Qualifying',
    summary: 'Qualifying setup: peak one-lap grip and sharp response, with low fuel and no focus on tyre life.',
    focus: [
      'Peak grip for one lap matters more than tyre wear or long-stint stability.',
      'Use the lowest fuel load for your qualifying plan; less weight adds acceleration and turn-in.',
      'Lower ride height and add camber for peak cornering grip where the car does not bottom out.',
      'Sharpen turn-in with front toe-out and a pointier balance, but keep the car stable under braking.',
      'Prepare tyre temperatures: use a warm-up lap and check that pressures and camber put the tyre in its peak window on the flying lap.',
    ],
    tips: [
      {
        title: 'Qualifying purpose',
        detail:
          'Build for one flying lap. Use low fuel, lower ride height where clearance allows, more camber and a sharper balance. Do not soften the car for tyre life. Test on low fuel and check lap time over one to two flying laps, not a long run.',
      },
      {
        title: 'Qualifying tyres and warm-up',
        detail:
          'Qualifying grip depends on the tyre window. Use a warm-up lap and check hot pressures and temperatures before the flying lap. Adjust pressures in small steps (about 0.2 psi or 2 kPa) and avoid locking a front wheel on the out-lap. If the car is nervous after one lap, keep a small safety margin for the braking zones.',
      },
    ],
  },
  sprint: {
    label: 'Sprint',
    summary: 'Sprint setup: peak pace for a short race, with sharper response and a short fuel load.',
    focus: [
      'Peak grip and quick response matter more than long-stint tyre life.',
      'Run the lowest fuel load that covers the race distance plus a small margin.',
      'A slightly more responsive balance is fine: more camber, lower ride height and firmer damping where the car allows.',
      'Check tyre temperatures and wear after 3–5 laps; sprint setups can overheat tyres quickly.',
    ],
    tips: [
      {
        title: 'Sprint purpose',
        detail:
          'Set fuel for the race distance, not a full tank, and tune for peak grip. Run 3–5 lap runs to check tyre temperatures and keep a safer setup as a backup.',
      },
      {
        title: 'Sprint balance',
        detail:
          'A sprint setup can be sharper than an enduro setup. If you add rotation with a stiffer rear ARB, less rear wing or more front camber, check that the car stays stable under braking and over kerbs.',
      },
    ],
  },
  enduro: {
    label: 'Enduro',
    summary: 'Enduro setup: consistent pace and tyre life over long stints.',
    focus: [
      'Protect the tyres: avoid extreme camber, toe and peaky ARB settings.',
      'Stability under a changing fuel load matters more than one fast lap.',
      'Keep the balance predictable near the end of the stint when the tank is light.',
      'Use slightly softer, more compliant suspension and a safer balance.',
    ],
    tips: [
      {
        title: 'Enduro purpose',
        detail:
          'Build for long stints, not one lap. Use less aggressive camber and toe, softer ARBs and dampers, and a stable balance so the tyres stay in their window. Test with race fuel.',
      },
      {
        title: 'Enduro fuel and tyres',
        detail:
          'Check tyre wear and temperatures after a long run, not after 3 laps. Carry race fuel and re-check the car near the end of the stint when the tank is light.',
      },
    ],
  },
  wet: {
    label: 'Wet',
    summary: 'Wet setup: grip and stability in low-grip wet conditions.',
    focus: [
      'Add downforce: more rear wing helps high-speed stability and traction.',
      'Raise ride height a little to clear standing water and reduce bottoming.',
      'Soften springs, ARBs and dampers for mechanical grip and smoother weight transfer.',
      'Move brake bias rearward to reduce front lockup, and reduce camber for a wider contact patch.',
      'Use a softer, more open differential. Check cold and hot tyre pressures after a wet run.',
    ],
    tips: [
      {
        title: 'Wet purpose',
        detail:
          'Tune for low grip: more wing, slightly higher ride height, softer springs, ARBs and dampers, less camber and brake bias a little rearward. Make one change at a time and test in the wet.',
      },
      {
        title: 'Wet tyre pressures',
        detail:
          'Wet tyres heat differently. Start cold pressures slightly low, then check hot pressures and tyre temperatures after 3–5 wet laps. Adjust in small steps (about 0.2 psi or 2 kPa) and check for aquaplaning.',
      },
    ],
  },
  aggressive: {
    label: 'Aggressive',
    summary: 'Aggressive setup: sharp response and more rotation, with less safety margin.',
    focus: [
      'Lower ride height and add camber for sharper response where limits allow.',
      'Use a pointier balance: firmer roll control and less rear wing if the track allows.',
      'Add front toe-out to sharpen turn-in.',
      'Expect a smaller margin: watch brake stability, kerbs and tyre overheating.',
    ],
    tips: [
      {
        title: 'Aggressive purpose',
        detail:
          'This setup is tuned for sharp turn-in and rotation. Changes that add front grip or free the rear rank higher. Make one change at a time and check that the car is controllable under braking and on exit.',
      },
      {
        title: 'Aggressive setup margin',
        detail:
          'An aggressive setup is easier to overdrive and harder on tyres. Use it for sprint or qualifying runs, keep a safer setup as a backup, and check tyre wear over a full stint.',
      },
    ],
  },
  safe: {
    label: 'Safe hybrid',
    summary: 'Safe hybrid setup: predictable grip for mixed wet and dry conditions.',
    focus: [
      'Start closer to the wet/safe balance than to a dry sprint setup.',
      'Use moderate downforce and slightly higher ride height so the car is safe if rain returns.',
      'Soften ARBs and dampers and reduce camber for more even tyre wear and wet grip.',
      'Keep brake bias a little rearward and the differential smooth for traction.',
      'Accept a little dry-lap time: test in both conditions and check tyre temperatures and lockup.',
    ],
    tips: [
      {
        title: 'Safe hybrid purpose',
        detail:
          'Aim for a setup that works in both wet and dry. Keep downforce and ride height on the conservative side, soften ARBs and dampers, avoid extreme camber and move brake bias a little rearward. Test once in dry trim and once in wet trim.',
      },
      {
        title: 'Safe hybrid compromise',
        detail:
          'Do not chase the last tenth in the dry. Check that the car still stops straight, does not bottom out and keeps tyre temperatures in range as the track dries.',
      },
    ],
  },
};

export function analyzePurpose(input: string): PurposeProfile {
  const raw = typeof input === 'string' ? input.trim().slice(0, 80) : '';
  if (!raw) {
    return { raw: '', tags: [], matched: false, label: '', summary: '', focus: [], tips: [] };
  }
  const lower = raw.toLowerCase();
  const wetScan = lower.replace(HYBRID_PAIR, ' ');
  const tags = TAG_ORDER.filter((tag) => TAG_PATTERNS[tag].test(tag === 'wet' ? wetScan : lower));
  if (!tags.length) {
    return {
      raw,
      tags,
      matched: false,
      label: raw,
      summary: `Custom setup purpose: “${raw}”. Quick Fix keeps this in mind when it ranks and explains fixes.`,
      focus: [
        'Use this setup for what you typed. Change one control at a time and test in the conditions you expect.',
      ],
      tips: [
        {
          title: 'Setup purpose',
          detail: `This setup is marked for “${raw}”. Quick Fix ranks changes that support this purpose higher. Test each change in the conditions you expect.`,
        },
      ],
    };
  }
  return {
    raw,
    tags,
    matched: true,
    label: tags.map((tag) => TAG_META[tag].label).join(' + '),
    summary: tags.map((tag) => TAG_META[tag].summary).join(' '),
    focus: [...new Set(tags.flatMap((tag) => TAG_META[tag].focus))],
    tips: tags.flatMap((tag) => TAG_META[tag].tips),
  };
}

type SetupEffect =
  | 'soften'
  | 'stiffen'
  | 'lowerPressure'
  | 'raisePressure'
  | 'moreCamber'
  | 'lessCamber'
  | 'sharpenTurnIn'
  | 'calmTurnIn'
  | 'moreRearToeIn'
  | 'lessRearToeIn'
  | 'moreWing'
  | 'lessWing'
  | 'raiseRide'
  | 'lowerRide'
  | 'rearBrakeBias'
  | 'forwardBrakeBias'
  | 'softerDiff'
  | 'stifferDiff'
  | 'lessFuel'
  | 'moreFuel';

function classifyChange(change: PurposeChange): SetupEffect | null {
  if (change.delta === 0) return null;
  const down = change.delta < 0;
  switch (change.key) {
    case 'arbFront':
    case 'arbRear':
    case 'springFront':
    case 'springRear':
    case 'bumpFront':
    case 'bumpRear':
    case 'reboundFront':
    case 'reboundRear':
      return down ? 'soften' : 'stiffen';
    case 'tirePsiLF':
    case 'tirePsiRF':
    case 'tirePsiLR':
    case 'tirePsiRR':
      return down ? 'lowerPressure' : 'raisePressure';
    case 'camberLF':
    case 'camberRF':
    case 'camberLR':
    case 'camberRR':
      return down ? 'moreCamber' : 'lessCamber';
    case 'toeFront':
      return down ? 'sharpenTurnIn' : 'calmTurnIn';
    case 'toeRear':
      return down ? 'lessRearToeIn' : 'moreRearToeIn';
    case 'rearWing':
      return down ? 'lessWing' : 'moreWing';
    case 'rideHeightFront':
    case 'rideHeightRear':
      return down ? 'lowerRide' : 'raiseRide';
    case 'brakeBias':
      return down ? 'rearBrakeBias' : 'forwardBrakeBias';
    case 'diffPreload':
    case 'driveRamp':
    case 'coastRamp':
      return down ? 'softerDiff' : 'stifferDiff';
    case 'fuelKg':
      return down ? 'lessFuel' : 'moreFuel';
    default:
      return null;
  }
}

const EFFECT_WEIGHTS: Record<PurposeTag, Partial<Record<SetupEffect, number>>> = {
  qualifying: {
    moreCamber: 6,
    lowerRide: 5,
    sharpenTurnIn: 5,
    lessFuel: 6,
    stiffen: 3,
    lessWing: 3,
    lessRearToeIn: 3,
    rearBrakeBias: 2,
    stifferDiff: 2,
    lowerPressure: 1,
    raiseRide: -4,
    lessCamber: -4,
    moreRearToeIn: -3,
    soften: -2,
    moreWing: -3,
    moreFuel: -5,
    softerDiff: -1,
    calmTurnIn: -3,
    forwardBrakeBias: -2,
  },
  sprint: {
    moreCamber: 5,
    lowerRide: 4,
    stiffen: 3,
    sharpenTurnIn: 4,
    lessWing: 2,
    rearBrakeBias: 2,
    lowerPressure: 1,
    lessFuel: 4,
    softerDiff: 1,
    raiseRide: -4,
    lessCamber: -4,
    moreRearToeIn: -3,
    soften: -2,
    moreFuel: -4,
  },
  enduro: {
    soften: 5,
    lessCamber: 5,
    moreRearToeIn: 4,
    moreWing: 3,
    raiseRide: 4,
    rearBrakeBias: 2,
    softerDiff: 3,
    lowerPressure: 1,
    moreCamber: -5,
    stiffen: -3,
    lessWing: -4,
    lowerRide: -3,
    lessRearToeIn: -4,
    sharpenTurnIn: -3,
    stifferDiff: -2,
  },
  wet: {
    soften: 6,
    moreWing: 5,
    raiseRide: 6,
    rearBrakeBias: 5,
    lessCamber: 5,
    softerDiff: 4,
    stiffen: -6,
    lessWing: -6,
    lowerRide: -6,
    moreCamber: -6,
    sharpenTurnIn: -4,
    lessRearToeIn: -4,
    forwardBrakeBias: -5,
    stifferDiff: -4,
  },
  aggressive: {
    moreCamber: 5,
    lowerRide: 5,
    sharpenTurnIn: 5,
    stiffen: 3,
    lessWing: 3,
    rearBrakeBias: 3,
    lessRearToeIn: 4,
    stifferDiff: 3,
    raiseRide: -2,
    lessCamber: -3,
    moreRearToeIn: -4,
    moreWing: -3,
    softerDiff: -2,
  },
  safe: {
    soften: 5,
    moreWing: 4,
    raiseRide: 5,
    rearBrakeBias: 4,
    lessCamber: 4,
    moreRearToeIn: 3,
    softerDiff: 3,
    stiffen: -4,
    lessWing: -4,
    lowerRide: -4,
    moreCamber: -4,
    sharpenTurnIn: -3,
    lessRearToeIn: -3,
    forwardBrakeBias: -4,
    stifferDiff: -3,
  },
};

const EFFECT_REASONS: Record<SetupEffect, string> = {
  soften: 'softer suspension and roll bars add mechanical grip and help tyre life',
  stiffen: 'firmer suspension and roll bars sharpen response but ask more of the tyres',
  lowerPressure: 'lower cold pressures add contact patch',
  raisePressure: 'higher cold pressures reduce contact patch',
  moreCamber: 'more negative camber adds peak cornering grip and heats the inner edge',
  lessCamber: 'less negative camber spreads tyre temperature and wear',
  sharpenTurnIn: 'more front toe-out sharpens turn-in and adds drag and tyre wear',
  calmTurnIn: 'less front toe-out calms turn-in and reduces drag and tyre wear',
  moreRearToeIn: 'more rear toe-in settles the rear and adds rear tyre wear',
  lessRearToeIn: 'less rear toe-in frees rear rotation',
  moreWing: 'more rear wing adds high-speed stability',
  lessWing: 'less rear wing adds straight-line speed and frees the rear',
  raiseRide: 'higher ride height adds clearance for kerbs, bumps and standing water',
  lowerRide: 'lower ride height adds aero grip where clearance allows',
  rearBrakeBias: 'rearward brake bias reduces front lockup',
  forwardBrakeBias: 'forward brake bias settles the rear under braking',
  softerDiff: 'a softer differential smooths traction in low grip',
  stifferDiff: 'more differential locking changes traction and rotation',
  lessFuel: 'less fuel improves acceleration and turn-in',
  moreFuel: 'more fuel calms the rear and adds stint length',
};

function uniqueEffects(changes: PurposeChange[]): SetupEffect[] {
  const effects = new Set<SetupEffect>();
  for (const change of changes) {
    const effect = classifyChange(change);
    if (effect) effects.add(effect);
  }
  return [...effects];
}

/** Score adjustment for a proposed change, based on the saved setup purpose. */
export function purposeScoreAdjustment(changes: PurposeChange[], profile: PurposeProfile): number {
  if (!profile.matched) return 0;
  const effects = uniqueEffects(changes);
  if (!effects.length) return 0;
  let total = 0;
  for (const tag of profile.tags) {
    const weights = EFFECT_WEIGHTS[tag];
    for (const effect of effects) total += weights[effect] ?? 0;
  }
  return Math.max(-14, Math.min(14, total));
}

/** Explain how a proposed change fits (or fights) the saved setup purpose. */
export function purposeFitFor(changes: PurposeChange[], profile: PurposeProfile): PurposeFit | null {
  if (!profile.matched) return null;
  const effects = uniqueEffects(changes);
  if (!effects.length) return null;
  let bestScore = 0;
  let bestEffect: SetupEffect | null = null;
  for (const tag of profile.tags) {
    const weights = EFFECT_WEIGHTS[tag];
    for (const effect of effects) {
      const weight = weights[effect] ?? 0;
      if (Math.abs(weight) > Math.abs(bestScore)) {
        bestScore = weight;
        bestEffect = effect;
      }
    }
  }
  if (!bestEffect || bestScore === 0) return null;
  const tone = bestScore > 0 ? 'supports' : 'conflicts';
  const prefix = tone === 'supports' ? 'Supports your' : 'Against your';
  return {
    tone,
    note: `${prefix} ${profile.label} purpose: ${EFFECT_REASONS[bestEffect]}.`,
  };
}
