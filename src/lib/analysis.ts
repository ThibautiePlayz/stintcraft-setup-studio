import {
  PARAM_KEYS,
  type CornerId,
  type ForecastTuning,
  type ParamKey,
  type PhaseKey,
  type RawField,
  type SavedSetup,
  type SessionConditions,
  type SetupParams,
  type TempReadings,
} from '../types';
import { computeConditionEffect, type ConditionEffect } from './conditions';
import { MAPPED_RAW_NAMES, PARAM_META, formatParamValue, formatSignedParam, paramKeyForRawName } from './params';
import { isLmu } from './game';

export type BalanceTone = 'understeer' | 'balanced' | 'oversteer';
export type Confidence = 'High' | 'Medium' | 'Low';

export interface PhaseSummary {
  key: PhaseKey;
  label: string;
  short: string;
  value: number;
  word: string;
  tone: BalanceTone;
  speed: number;
}

export interface BalanceDriver {
  id: string;
  label: string;
  detail: string;
  amount: number;
}

export interface BalanceResult {
  overall: number;
  entry: number;
  midLow: number;
  midHigh: number;
  exit: number;
  label: string;
  tone: BalanceTone;
  confidence: Confidence;
  confidenceNote: string;
  mappedCount: number;
  totalCount: number;
  comparedWith: string;
  headline: string;
  summary: string;
  topPhase: PhaseSummary;
  phases: PhaseSummary[];
  drivers: BalanceDriver[];
  conditionEffect: ConditionEffect;
  tuned: boolean;
  tuningNote: string | null;
}

export const PHASE_DEFS: Record<
  PhaseKey,
  { label: string; short: string; phrase: string; speed: number }
> = {
  entry: { label: 'Corner entry', short: 'Entry', phrase: 'on corner entry', speed: 30 },
  midLow: { label: 'Slow mid-corner', short: 'Mid · slow', phrase: 'in slow corners', speed: 18 },
  midHigh: { label: 'Fast mid-corner', short: 'Mid · fast', phrase: 'in fast corners', speed: 82 },
  exit: { label: 'Corner exit', short: 'Exit', phrase: 'on corner exit', speed: 50 },
};

const PHASE_ORDER: PhaseKey[] = ['entry', 'midLow', 'midHigh', 'exit'];
const PHASE_WEIGHTS: Record<PhaseKey, number> = { entry: 0.25, midLow: 0.22, midHigh: 0.22, exit: 0.31 };

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function cleanZero(value: number, digits = 0): number {
  const factor = 10 ** digits;
  const rounded = Math.round(value * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function balanceWord(value: number): string {
  if (value <= -25) return 'Understeer';
  if (value <= -8) return 'Mild understeer';
  if (value < 8) return 'Neutral';
  if (value < 25) return 'Mild oversteer';
  return 'Oversteer';
}

export function balanceTone(value: number): BalanceTone {
  if (value <= -8) return 'understeer';
  if (value >= 8) return 'oversteer';
  return 'balanced';
}

function directionWord(value: number): string {
  if (value < -3) return 'understeer';
  if (value > 3) return 'oversteer';
  return 'a neutral balance';
}

function signed(value: number, digits = 1): string {
  const rounded = cleanZero(value, digits);
  if (rounded > 0) return `+${rounded.toFixed(digits)}`;
  if (rounded < 0) return `−${Math.abs(rounded).toFixed(digits)}`;
  return (0).toFixed(digits);
}

function avg2(a: number | null | undefined, b: number | null | undefined): number | null {
  if (a === null || a === undefined || b === null || b === undefined) return null;
  return (a + b) / 2;
}

function deltaOf(cur: SetupParams, ref: SetupParams, key: ParamKey): number | null {
  const a = cur[key];
  const b = ref[key];
  if (a === null || b === null) return null;
  return a - b;
}

interface PhaseWeights {
  entry?: number;
  midLow?: number;
  midHigh?: number;
  exit?: number;
}

export function computeBalance(
  current: SetupParams,
  reference: SetupParams,
  referenceLabel = 'baseline',
  conditions?: SessionConditions | null,
  tuning?: ForecastTuning | null,
): BalanceResult {
  const acc: Record<PhaseKey, number> = { entry: 0, midLow: 0, midHigh: 0, exit: 0 };
  const drivers: BalanceDriver[] = [];

  const contribute = (
    id: string,
    label: string,
    detail: string,
    base: number,
    weights: PhaseWeights,
  ) => {
    if (!Number.isFinite(base) || Math.abs(base) < 1e-9) return;
    const entry = base * (weights.entry ?? 0);
    const midLow = base * (weights.midLow ?? 0);
    const midHigh = base * (weights.midHigh ?? 0);
    const exit = base * (weights.exit ?? 0);
    acc.entry += entry;
    acc.midLow += midLow;
    acc.midHigh += midHigh;
    acc.exit += exit;
    const amount =
      entry * PHASE_WEIGHTS.entry +
      midLow * PHASE_WEIGHTS.midLow +
      midHigh * PHASE_WEIGHTS.midHigh +
      exit * PHASE_WEIGHTS.exit;
    if (Math.abs(amount) >= 0.15) {
      drivers.push({
        id,
        label,
        detail,
        amount: cleanZero(amount, 1),
      });
    }
  };

  // 1. Front-to-rear cold pressure balance.
  const pFL = avg2(current.tirePsiLF, current.tirePsiRF);
  const pFR = avg2(current.tirePsiLR, current.tirePsiRR);
  const bFL = avg2(reference.tirePsiLF, reference.tirePsiRF);
  const bFR = avg2(reference.tirePsiLR, reference.tirePsiRR);
  if (pFL !== null && pFR !== null && bFL !== null && bFR !== null) {
    const frontShift = pFL - bFL;
    const rearShift = pFR - bFR;
    const relative = frontShift - rearShift;
    contribute(
      'pressure',
      'Cold pressures',
      isLmu()
        ? `${signed(relative, 1)} kPa front-to-rear`
        : `${signed(relative)} psi front-to-rear`,
      (isLmu() ? -5.0 / 6.894757 : -5.0) * relative,
      { entry: 0.45, midLow: 0.95, midHigh: 0.85, exit: 0.4 },
    );
  }

  // 2. Camber balance. More negative camber adds cornering grip.
  const camberShift = (keys: ParamKey[]): number | null => {
    const values: number[] = [];
    for (const key of keys) {
      const a = current[key];
      const b = reference[key];
      if (a === null || b === null) continue;
      values.push(-a - -b);
    }
    if (!values.length) return null;
    return values.reduce((sum, value) => sum + value, 0) / values.length;
  };
  const camFront = camberShift(['camberLF', 'camberRF']);
  const camRear = camberShift(['camberLR', 'camberRR']);
  if (camFront !== null && camRear !== null) {
    const advantage = camFront - camRear;
    contribute(
      'camber',
      'Camber balance',
      isLmu()
        ? `${signed(advantage, 0)} setting front grip vs rear`
        : `${signed(advantage, 1)}° front grip vs rear`,
      (isLmu() ? 0.8 : 5.5) * advantage,
      { entry: 0.3, midLow: 1, midHigh: 0.9, exit: 0.2 },
    );
  }

  // 3. Anti-roll bar split.
  const arbF = deltaOf(current, reference, 'arbFront');
  const arbR = deltaOf(current, reference, 'arbRear');
  if (arbF !== null && arbR !== null) {
    const relative = arbF - arbR;
    contribute(
      'arb',
      'Anti-roll bars',
      `${signed(relative, 0)} click front vs rear`,
      -3.0 * relative,
      { entry: 0.5, midLow: 1, midHigh: 0.7, exit: 0.5 },
    );
  }

  // 4. Spring stiffness split (ratio relative to baseline).
  if (
    current.springFront &&
    current.springRear &&
    reference.springFront &&
    reference.springRear &&
    current.springFront > 0 &&
    current.springRear > 0 &&
    reference.springFront > 0 &&
    reference.springRear > 0
  ) {
    const ratioNow = current.springFront / current.springRear;
    const ratioRef = reference.springFront / reference.springRear;
    const relative = Math.log(ratioNow / ratioRef);
    contribute(
      'springs',
      'Spring split',
      `${signed(relative * 100, 1)}% front stiffness vs rear`,
      -45 * relative,
      { entry: 0.35, midLow: 0.85, midHigh: 0.7, exit: 0.45 },
    );
  }

  // 5. Front toe: toe-out sharpens turn-in, toe-in calms it.
  const toeFront = deltaOf(current, reference, 'toeFront');
  if (toeFront !== null) {
    contribute(
      'toeFront',
      'Front toe',
      isLmu() ? `${signed(toeFront, 0)} setting` : `${signed(toeFront, 2)}° toe-in`,
      (isLmu() ? -2.5 : -22) * toeFront,
      { entry: 1, midLow: 0.25 },
    );
  }

  // 6. Rear toe: more toe-in settles the rear.
  const toeRear = deltaOf(current, reference, 'toeRear');
  if (toeRear !== null) {
    contribute(
      'toeRear',
      'Rear toe',
      isLmu() ? `${signed(toeRear, 0)} setting` : `${signed(toeRear, 2)}° toe-in`,
      (isLmu() ? -3.2 : -28) * toeRear,
      { entry: 0.35, midLow: 0.25, exit: 0.7 },
    );
  }

  // 7. Brake bias: more front bias adds entry understeer.
  const brakeBias = deltaOf(current, reference, 'brakeBias');
  if (brakeBias !== null) {
    contribute(
      'brakeBias',
      'Brake bias',
      `${signed(brakeBias, 1)}% forward`,
      -2.4 * brakeBias,
      { entry: 1 },
    );
  }

  // 8. Rear wing: more wing adds high-speed understeer.
  const rearWing = deltaOf(current, reference, 'rearWing');
  if (rearWing !== null) {
    contribute(
      'rearWing',
      'Rear wing',
      `${signed(rearWing, 1)} setting`,
      -2.8 * rearWing,
      { midHigh: 1, exit: 0.25 },
    );
  }

  // 9. Ride height changes alter aero balance at speed.
  const rhFront = deltaOf(current, reference, 'rideHeightFront');
  const rhRear = deltaOf(current, reference, 'rideHeightRear');
  if (rhFront !== null || rhRear !== null) {
    const base = -(rhFront ?? 0) * 0.8 + (rhRear ?? 0) * 0.65;
    const parts: string[] = [];
    if (rhFront !== null) parts.push(`F ${signed(rhFront, 1)} mm`);
    if (rhRear !== null) parts.push(`R ${signed(rhRear, 1)} mm`);
    contribute('rideHeight', 'Ride height', parts.join(' · '), base, { midHigh: 1 });
  }

  // 10. Low-speed bump damping.
  const bumpFront = deltaOf(current, reference, 'bumpFront');
  if (bumpFront !== null) {
    contribute(
      'bumpFront',
      'Front bump',
      `${signed(bumpFront, 0)} click`,
      -1.0 * bumpFront,
      { entry: 0.8, midLow: 0.3 },
    );
  }
  const bumpRear = deltaOf(current, reference, 'bumpRear');
  if (bumpRear !== null) {
    contribute(
      'bumpRear',
      'Rear bump',
      `${signed(bumpRear, 0)} click`,
      0.8 * bumpRear,
      { midLow: 0.2, exit: 0.7 },
    );
  }

  // 11. Differential behaviour.
  const preload = deltaOf(current, reference, 'diffPreload');
  if (preload !== null) {
    contribute(
      'diffPreload',
      'Diff preload',
      isLmu() ? `${signed(preload, 0)} setting` : `${signed(preload, 0)} Nm`,
      clamp(-0.06 * preload, -5, 5),
      { entry: 0.6, midLow: 0.8, exit: 0.3 },
    );
  }
  const driveRamp = deltaOf(current, reference, 'driveRamp');
  if (driveRamp !== null) {
    contribute(
      'driveRamp',
      'Drive ramp',
      isLmu() ? `${signed(driveRamp, 0)} setting` : `${signed(driveRamp, 0)}°`,
      clamp(-0.12 * driveRamp, -5, 5),
      { midLow: 0.2, exit: 0.8 },
    );
  }
  const coastRamp = deltaOf(current, reference, 'coastRamp');
  if (coastRamp !== null) {
    contribute(
      'coastRamp',
      'Coast ramp',
      isLmu() ? `${signed(coastRamp, 0)} setting` : `${signed(coastRamp, 0)}°`,
      clamp(-0.1 * coastRamp, -4, 4),
      { entry: 0.8 },
    );
  }

  // 12. Session conditions (track temperature, surface, rubber and tyre age).
  const conditionEffect = computeConditionEffect(conditions);
  if (conditionEffect.applied) {
    acc.entry += conditionEffect.phaseDelta.entry;
    acc.midLow += conditionEffect.phaseDelta.midLow;
    acc.midHigh += conditionEffect.phaseDelta.midHigh;
    acc.exit += conditionEffect.phaseDelta.exit;
    for (const factor of conditionEffect.factors) {
      drivers.push({
        id: factor.id,
        label: factor.label,
        detail: factor.detail,
        amount: factor.amount,
      });
    }
  }

  const bias = tuning?.phaseBias;
  const biasActive =
    !!bias &&
    (tuning?.checks ?? 0) > 0 &&
    PHASE_ORDER.some((key) => Math.abs(bias[key] ?? 0) > 0.001);
  const phasesRaw: Record<PhaseKey, number> = {
    entry: cleanZero(clamp(acc.entry, -100, 100), 0),
    midLow: cleanZero(clamp(acc.midLow, -100, 100), 0),
    midHigh: cleanZero(clamp(acc.midHigh, -100, 100), 0),
    exit: cleanZero(clamp(acc.exit, -100, 100), 0),
  };
  const phasesTuned: Record<PhaseKey, number> = { ...phasesRaw };
  if (biasActive && bias) {
    for (const key of PHASE_ORDER) {
      phasesTuned[key] = cleanZero(clamp(phasesRaw[key] + (bias[key] ?? 0), -100, 100), 0);
    }
  }
  const overallRaw =
    acc.entry * PHASE_WEIGHTS.entry +
    acc.midLow * PHASE_WEIGHTS.midLow +
    acc.midHigh * PHASE_WEIGHTS.midHigh +
    acc.exit * PHASE_WEIGHTS.exit +
    (biasActive && bias
      ? PHASE_ORDER.reduce((sum, key) => sum + (bias[key] ?? 0) * PHASE_WEIGHTS[key], 0)
      : 0);
  const overall = cleanZero(clamp(overallRaw, -100, 100), 0);

  const phases: PhaseSummary[] = PHASE_ORDER.map((key) => ({
    key,
    label: PHASE_DEFS[key].label,
    short: PHASE_DEFS[key].short,
    value: Math.round(phasesTuned[key]),
    word: balanceWord(phasesTuned[key]),
    tone: balanceTone(phasesTuned[key]),
    speed: PHASE_DEFS[key].speed,
  }));

  const topPhase = phases.reduce((best, phase) =>
    Math.abs(phase.value) > Math.abs(best.value) ? phase : best,
  );

  const mappedCount = PARAM_KEYS.filter((key) => current[key] !== null).length;
  const confidence: Confidence = mappedCount >= 16 ? 'High' : mappedCount >= 9 ? 'Medium' : 'Low';
  const confidenceNote =
    confidence === 'High'
      ? `${mappedCount} of ${PARAM_KEYS.length} mapped values are available.`
      : confidence === 'Medium'
        ? `${mappedCount} of ${PARAM_KEYS.length} mapped values are available. Treat this as a guide.`
        : `Only ${mappedCount} mapped values are available. Treat this as a rough guide.`;

  const label = balanceWord(overall);
  let headline: string;
  let summary: string;
  const topDirection = directionWord(topPhase.value);
  if (Math.abs(topPhase.value) < 4) {
    headline = 'Close to baseline';
    summary = `The setup sits close to ${referenceLabel} through entry, apex and exit.`;
  } else if (Math.abs(overall) <= 7) {
    headline = `Neutral overall, ${topDirection} ${PHASE_DEFS[topPhase.key].phrase}`;
    summary = `Overall balance is close to baseline. The clearest shift is ${topDirection} ${PHASE_DEFS[topPhase.key].phrase}.`;
  } else {
    headline = `${label} overall`;
    summary = `The setup leans toward ${label.toLowerCase()} overall. The strongest signal is ${topDirection} ${PHASE_DEFS[topPhase.key].phrase}.`;
  }

  drivers.sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));

  return {
    overall,
    entry: Math.round(phasesRaw.entry),
    midLow: Math.round(phasesRaw.midLow),
    midHigh: Math.round(phasesRaw.midHigh),
    exit: Math.round(phasesRaw.exit),
    label,
    tone: balanceTone(overall),
    confidence,
    confidenceNote,
    mappedCount,
    totalCount: PARAM_KEYS.length,
    comparedWith: referenceLabel,
    headline,
    summary,
    topPhase,
    phases,
    drivers: drivers.slice(0, 5),
    conditionEffect,
    tuned: biasActive,
    tuningNote: biasActive ? 'Phase bias from saved telemetry checks is included in this forecast.' : null,
  };
}

export interface ParamDiff {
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
  effect: number;
  effectLabel: string;
  direction: 'up' | 'down';
}

export function getParamDiffs(current: SetupParams, reference: SetupParams): ParamDiff[] {
  const diffs: ParamDiff[] = [];
  for (const key of PARAM_KEYS) {
    const after = current[key];
    const before = reference[key];
    if (after === null || before === null) continue;
    const meta = PARAM_META[key];
    const tolerance = 10 ** -meta.precision / 2;
    if (Math.abs(after - before) <= tolerance) continue;

    const single: SetupParams = { ...reference, [key]: after };
    const effectResult = computeBalance(single, reference);
    const effect = effectResult.overall;
    const effectLabel =
      effect > 0.4 ? 'Favors oversteer' : effect < -0.4 ? 'Favors understeer' : 'Neutral effect';

    diffs.push({
      key,
      label: meta.label,
      short: meta.short,
      unit: meta.unit,
      before,
      after,
      delta: after - before,
      beforeText: formatParamValue(key, before),
      afterText: formatParamValue(key, after),
      deltaText: formatSignedParam(key, after - before),
      effect,
      effectLabel,
      direction: after > before ? 'up' : 'down',
    });
  }
  diffs.sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect));
  return diffs;
}

export interface RawFieldDiff {
  name: string;
  before: number | null;
  after: number | null;
}

function rawKeyed(fields: RawField[]): Map<string, number> {
  const map = new Map<string, number>();
  const counts = new Map<string, number>();
  for (const field of fields) {
    const count = (counts.get(field.name) ?? 0) + 1;
    counts.set(field.name, count);
    map.set(`${field.section ?? ''}.${field.name}#${count}`, field.value);
  }
  return map;
}

export function getRawDiffs(current: RawField[], reference: RawField[]): {
  changed: RawFieldDiff[];
  otherChanged: RawFieldDiff[];
} {
  const left = rawKeyed(current);
  const right = rawKeyed(reference);
  const keys = new Set([...left.keys(), ...right.keys()]);
  const changed: RawFieldDiff[] = [];
  const otherChanged: RawFieldDiff[] = [];
  for (const key of keys) {
    const a = left.get(key);
    const b = right.get(key);
    const same =
      a !== undefined && b !== undefined && Math.abs(a - b) <= Math.max(1e-6, Math.abs(b) * 1e-9);
    if (same) continue;
    const path = key.split('#')[0];
    const dot = path.indexOf('.');
    const section = dot >= 0 ? path.slice(0, dot) : '';
    const name = dot >= 0 ? path.slice(dot + 1) : path;
    const item: RawFieldDiff = {
      name: section ? `${section}/${name}` : name,
      before: b ?? null,
      after: a ?? null,
    };
    changed.push(item);
    if (section ? !paramKeyForRawName(name, section) : !MAPPED_RAW_NAMES.has(name)) otherChanged.push(item);
  }
  changed.sort((x, y) => x.name.localeCompare(y.name));
  otherChanged.sort((x, y) => x.name.localeCompare(y.name));
  return { changed, otherChanged };
}

export interface Insight {
  id: string;
  tone: 'info' | 'good' | 'warn';
  title: string;
  detail: string;
}

export function getInsights(setup: SavedSetup): Insight[] {
  const cur = setup.params;
  const ref = setup.reference.params;
  const insights: Insight[] = [];
  const diffs = getParamDiffs(cur, ref);
  const diffByKey = new Map<string, ParamDiff>(diffs.map((diff) => [diff.key, diff]));

  // Pressure balance.
  const fAvg = avg2(cur.tirePsiLF, cur.tirePsiRF);
  const rAvg = avg2(cur.tirePsiLR, cur.tirePsiRR);
  if (fAvg !== null && rAvg !== null) {
    const split = fAvg - rAvg;
    if (split > 1.2) {
      insights.push({
        id: 'pressure-front-high',
        tone: 'warn',
        title: `Front pressures sit ${split.toFixed(1)} psi above rear`,
        detail: 'Expect slower turn-in and mid-corner push. Only keep a stagger this large if you tuned it in on purpose.',
      });
    } else if (split < -1.2) {
      insights.push({
        id: 'pressure-rear-high',
        tone: 'warn',
        title: `Rear pressures sit ${Math.abs(split).toFixed(1)} psi above front`,
        detail: 'Expect more rotation and a looser rear, especially as the tires heat up over a stint.',
      });
    }
    const pressures = [cur.tirePsiLF, cur.tirePsiRF, cur.tirePsiLR, cur.tirePsiRR].filter(
      (value): value is number => value !== null,
    );
    const spread = pressures.length >= 2 ? Math.max(...pressures) - Math.min(...pressures) : 0;
    if (pressures.length >= 2 && spread >= 0.9) {
      insights.push({
        id: 'pressure-spread',
        tone: 'info',
        title: `Cold pressures are staggered by ${spread.toFixed(1)} psi`,
        detail: 'Left-to-right stagger is normal on ovals. On a road course, confirm the split is intentional.',
      });
    }
  }

  // Fuel load.
  const fuelDiff = diffByKey.get('fuelKg');
  if (fuelDiff && Math.abs(fuelDiff.delta) >= 10) {
    insights.push({
      id: 'fuel-change',
      tone: 'info',
      title: `Fuel load is ${fuelDiff.delta > 0 ? 'up' : 'down'} ${Math.abs(fuelDiff.delta).toFixed(1)} kg from baseline`,
      detail: 'Weight and ride height will move, especially over a full stint. Re-check ride heights at race fuel.',
    });
  }

  // Rear wing.
  const wingDiff = diffByKey.get('rearWing');
  if (wingDiff) {
    if (wingDiff.delta <= -0.8) {
      insights.push({
        id: 'wing-less',
        tone: 'warn',
        title: `Rear wing is ${Math.abs(wingDiff.delta).toFixed(1)} setting below baseline`,
        detail: 'Expect more rotation at speed and less rear stability under braking. Watch fast-corner exits first.',
      });
    } else if (wingDiff.delta >= 0.8) {
      insights.push({
        id: 'wing-more',
        tone: 'info',
        title: `Rear wing is ${wingDiff.delta.toFixed(1)} setting above baseline`,
        detail: 'More high-speed stability, with more drag and a chance of high-speed understeer.',
      });
    }
  }

  // Brake bias.
  const biasDiff = diffByKey.get('brakeBias');
  if (biasDiff) {
    if (biasDiff.delta <= -0.9) {
      insights.push({
        id: 'bias-rear',
        tone: 'warn',
        title: 'Brake bias has moved rearward',
        detail: 'Turn-in will be sharper. Watch for rear lockups or the rear stepping out under trail braking.',
      });
    } else if (biasDiff.delta >= 0.9) {
      insights.push({
        id: 'bias-forward',
        tone: 'info',
        title: 'Brake bias has moved forward',
        detail: 'Braking should feel more stable, but the front may push as you turn in.',
      });
    }
  }

  // Ride heights.
  const frontRhDiff = diffByKey.get('rideHeightFront');
  if (frontRhDiff && frontRhDiff.delta <= -0.9) {
    insights.push({
      id: 'front-low',
      tone: 'warn',
      title: `Front ride height is ${Math.abs(frontRhDiff.delta).toFixed(1)} mm lower than baseline`,
      detail: 'Watch for bottoming over kerbs and crests. Confirm the real ride height in the iRacing garage.',
    });
  }
  const rearRhDiff = diffByKey.get('rideHeightRear');
  if (rearRhDiff && rearRhDiff.delta <= -1.5) {
    insights.push({
      id: 'rear-low',
      tone: 'warn',
      title: `Rear ride height is ${Math.abs(rearRhDiff.delta).toFixed(1)} mm lower than baseline`,
      detail: 'Watch for bottoming under compression and for a shift in aero balance at speed.',
    });
  }

  // Rear toe toward toe-out.
  const rearToeDiff = diffByKey.get('toeRear');
  if (rearToeDiff && rearToeDiff.delta <= -0.08) {
    insights.push({
      id: 'rear-toe-out',
      tone: 'warn',
      title: 'Rear toe has moved toward toe-out',
      detail: 'The rear will rotate faster, but it may feel less planted under braking and over bumps.',
    });
  }

  // Anti-roll bar movement.
  const frontArbDiff = diffByKey.get('arbFront');
  if (frontArbDiff && Math.abs(frontArbDiff.delta) >= 3) {
    const stiffer = frontArbDiff.delta > 0;
    insights.push({
      id: 'front-arb-change',
      tone: 'info',
      title: `Front ARB is ${Math.abs(frontArbDiff.delta).toFixed(0)} clicks ${stiffer ? 'stiffer' : 'softer'} than baseline`,
      detail: stiffer
        ? 'More front roll control, but kerbs and bumps may upset the front.'
        : 'More front grip and kerb compliance, with more body roll.',
    });
  }
  const rearArbDiff = diffByKey.get('arbRear');
  if (rearArbDiff && Math.abs(rearArbDiff.delta) >= 3) {
    const stiffer = rearArbDiff.delta > 0;
    insights.push({
      id: 'rear-arb-change',
      tone: 'info',
      title: `Rear ARB is ${Math.abs(rearArbDiff.delta).toFixed(0)} clicks ${stiffer ? 'stiffer' : 'softer'} than baseline`,
      detail: stiffer
        ? 'More rotation, but the rear may step out over bumps or on exit.'
        : 'More rear traction and stability, with more understeer.',
    });
  }

  // Asymmetric camber.
  const frontCamberSplit =
    cur.camberLF !== null && cur.camberRF !== null ? Math.abs(cur.camberLF - cur.camberRF) : 0;
  const rearCamberSplit =
    cur.camberLR !== null && cur.camberRR !== null ? Math.abs(cur.camberLR - cur.camberRR) : 0;
  if (Math.max(frontCamberSplit, rearCamberSplit) >= 0.5) {
    insights.push({
      id: 'camber-split',
      tone: 'info',
      title: 'Camber is split left to right',
      detail: 'That is normal on ovals. On a road course, confirm the asymmetry is intended.',
    });
  }

  if (!insights.length) {
    if (!diffs.length) {
      insights.push({
        id: 'baseline',
        tone: 'info',
        title: `This matches ${setup.reference.label}`,
        detail: 'Nothing has been changed yet. Use Quick tune here, or build a plan from driver feedback in Race Engineer.',
      });
    } else {
      insights.push({
        id: 'clear',
        tone: 'good',
        title: 'No red flags in the compared values',
        detail: 'Keep changes small, confirm with lap time, and check tire temperatures after a representative run.',
      });
    }
  }

  const order = { warn: 0, info: 1, good: 2 };
  return insights.sort((a, b) => order[a.tone] - order[b.tone]);
}

// --- Tyre temperature analysis -------------------------------------------------

export interface CornerTempSummary {
  corner: CornerId;
  name: string;
  outer: number;
  middle: number;
  inner: number;
  avg: number;
  spread: number;
  centerMinusShoulder: number;
  innerMinusOuter: number;
}

export interface TyreAnalysis {
  hasData: boolean;
  completeCorners: CornerTempSummary[];
  insights: Insight[];
}

const CORNER_NAMES: Record<CornerId, string> = {
  lf: 'Left front',
  rf: 'Right front',
  lr: 'Left rear',
  rr: 'Right rear',
};

export function analyzeTyreTemps(readings: TempReadings | null | undefined): TyreAnalysis {
  if (!readings) return { hasData: false, completeCorners: [], insights: [] };
  const toC = (value: number) => (readings.unit === 'F' ? ((value - 32) * 5) / 9 : value);
  const corners: CornerTempSummary[] = [];

  for (const corner of ['lf', 'rf', 'lr', 'rr'] as CornerId[]) {
    const raw = readings.corners[corner];
    if (raw.outer === null || raw.middle === null || raw.inner === null) continue;
    if (![raw.outer, raw.middle, raw.inner].every(Number.isFinite)) continue;
    const outer = toC(raw.outer);
    const middle = toC(raw.middle);
    const inner = toC(raw.inner);
    corners.push({
      corner,
      name: CORNER_NAMES[corner],
      outer,
      middle,
      inner,
      avg: (outer + middle + inner) / 3,
      spread: Math.max(outer, middle, inner) - Math.min(outer, middle, inner),
      centerMinusShoulder: middle - (outer + inner) / 2,
      innerMinusOuter: inner - outer,
    });
  }

  if (!corners.length) return { hasData: false, completeCorners: [], insights: [] };

  const insights: Insight[] = [];
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

  // Pressure guidance from center vs shoulder temperature.
  const centerBias = mean(corners.map((corner) => corner.centerMinusShoulder));
  if (centerBias > 6) {
    insights.push({
      id: 'tyre-pressure-high',
      tone: 'warn',
      title: 'Pressures look high',
      detail: `Tire centers average ${centerBias.toFixed(0)}°C hotter than the shoulders. Try 0.2 psi less cold pressure and re-check.`,
    });
  } else if (centerBias < -6) {
    insights.push({
      id: 'tyre-pressure-low',
      tone: 'warn',
      title: 'Pressures look low',
      detail: `Shoulders average ${Math.abs(centerBias).toFixed(0)}°C hotter than the centers. Try 0.2 psi more cold pressure and re-check.`,
    });
  } else {
    insights.push({
      id: 'tyre-pressure-ok',
      tone: 'good',
      title: 'Pressure balance looks close',
      detail: `Tire centers and shoulders sit within ±6°C (average ${centerBias >= 0 ? '+' : '−'}${Math.abs(centerBias).toFixed(0)}°C).`,
    });
  }

  // Camber guidance from inner vs outer temperature per axle.
  const axleCamber = (label: string, axle: 'front' | 'rear') => {
    const group = corners.filter((corner) =>
      axle === 'front' ? corner.corner === 'lf' || corner.corner === 'rf' : corner.corner === 'lr' || corner.corner === 'rr',
    );
    if (!group.length) return;
    const bias = mean(group.map((corner) => corner.innerMinusOuter));
    if (bias > 10) {
      insights.push({
        id: `tyre-camber-${axle}-high`,
        tone: 'warn',
        title: `${label} inner edges are working harder`,
        detail: `Inners average ${bias.toFixed(0)}°C hotter than outers. Consider 0.1° less negative camber and check toe.`,
      });
    } else if (bias < -10) {
      insights.push({
        id: `tyre-camber-${axle}-low`,
        tone: 'warn',
        title: `${label} outer edges are working harder`,
        detail: `Outers average ${Math.abs(bias).toFixed(0)}°C hotter than inners. Consider 0.1° more negative camber.`,
      });
    } else {
      insights.push({
        id: `tyre-camber-${axle}-ok`,
        tone: 'good',
        title: `${label} camber spread looks even`,
        detail: `Inner and outer temperatures sit within ±10°C (average ${bias >= 0 ? '+' : '−'}${Math.abs(bias).toFixed(0)}°C).`,
      });
    }
  };
  axleCamber('Front', 'front');
  axleCamber('Rear', 'rear');

  // Side-to-side average.
  const left = corners.filter((corner) => corner.corner === 'lf' || corner.corner === 'lr');
  const right = corners.filter((corner) => corner.corner === 'rf' || corner.corner === 'rr');
  if (left.length && right.length) {
    const sideBias = mean(left.map((corner) => corner.avg)) - mean(right.map((corner) => corner.avg));
    if (Math.abs(sideBias) > 12) {
      insights.push({
        id: 'tyre-side-bias',
        tone: 'warn',
        title: `${sideBias > 0 ? 'Left' : 'Right'} tires are running hotter`,
        detail: `${sideBias > 0 ? 'Left' : 'Right'} side averages ${Math.abs(sideBias).toFixed(0)}°C warmer. Check pressures and whether the layout loads that side more.`,
      });
    }
  }

  return { hasData: true, completeCorners: corners, insights };
}
