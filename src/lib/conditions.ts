import type { PhaseKey, RubberState, SessionConditions, TrackState } from '../types';

export interface ConditionFactor {
  id: string;
  label: string;
  detail: string;
  amount: number;
}

export interface ConditionEffect {
  applied: boolean;
  label: string;
  phaseDelta: Record<PhaseKey, number>;
  overallDelta: number;
  factors: ConditionFactor[];
  notes: string[];
}

export const DEFAULT_CONDITIONS: SessionConditions = {
  trackTempC: 28,
  trackState: 'dry',
  rubber: 'medium',
  tyreAgeLaps: null,
};

const PHASE_WEIGHTS: Record<PhaseKey, number> = { entry: 0.25, midLow: 0.22, midHigh: 0.22, exit: 0.31 };

export const TRACK_STATE_LABELS: Record<TrackState, string> = {
  dry: 'Dry',
  damp: 'Damp',
  wet: 'Wet',
};

export const RUBBER_LABELS: Record<RubberState, string> = {
  green: 'Green',
  medium: 'Medium rubber',
  rubbered: 'Rubbered',
};

export function cloneConditions(conditions: SessionConditions | undefined | null): SessionConditions {
  if (!conditions) return { ...DEFAULT_CONDITIONS };
  return {
    trackTempC: Number.isFinite(conditions.trackTempC) ? conditions.trackTempC : DEFAULT_CONDITIONS.trackTempC,
    trackState: conditions.trackState === 'damp' || conditions.trackState === 'wet' ? conditions.trackState : 'dry',
    rubber:
      conditions.rubber === 'green' || conditions.rubber === 'rubbered' ? conditions.rubber : 'medium',
    tyreAgeLaps:
      conditions.tyreAgeLaps !== null && Number.isFinite(conditions.tyreAgeLaps)
        ? Math.max(0, conditions.tyreAgeLaps)
        : null,
  };
}

export function normalizeConditions(value: unknown): SessionConditions {
  if (!value || typeof value !== 'object') return { ...DEFAULT_CONDITIONS };
  return cloneConditions(value as SessionConditions);
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round1(value: number): number {
  const rounded = Math.round(value * 10) / 10;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function overallOf(phase: Record<PhaseKey, number>): number {
  return (
    phase.entry * PHASE_WEIGHTS.entry +
    phase.midLow * PHASE_WEIGHTS.midLow +
    phase.midHigh * PHASE_WEIGHTS.midHigh +
    phase.exit * PHASE_WEIGHTS.exit
  );
}

function signed(value: number, digits = 1): string {
  const rounded = Number(value.toFixed(digits));
  if (rounded > 0) return `+${rounded.toFixed(digits)}`;
  if (rounded < 0) return `−${Math.abs(rounded).toFixed(digits)}`;
  return (0).toFixed(digits);
}

export function describeConditions(conditions: SessionConditions): string {
  const clean = cloneConditions(conditions);
  const parts = [
    TRACK_STATE_LABELS[clean.trackState],
    RUBBER_LABELS[clean.rubber].toLowerCase(),
    `${Math.round(clean.trackTempC)}°C track`,
  ];
  parts.push(clean.tyreAgeLaps === null ? 'fresh tyres' : `tyres ${Math.round(clean.tyreAgeLaps)} laps old`);
  return parts.join(' · ');
}

export function conditionsAreNeutral(conditions: SessionConditions): boolean {
  const clean = cloneConditions(conditions);
  return (
    clean.trackState === 'dry' &&
    clean.rubber === 'medium' &&
    Math.abs(clean.trackTempC - DEFAULT_CONDITIONS.trackTempC) < 0.5 &&
    (clean.tyreAgeLaps === null || clean.tyreAgeLaps <= 4)
  );
}

/**
 * Estimate how session conditions shift the balance away from a dry, medium-rubber baseline.
 * Positive values point toward oversteer / more rotation.
 */
export function computeConditionEffect(conditions: SessionConditions | undefined | null): ConditionEffect {
  const clean = cloneConditions(conditions);
  const phase: Record<PhaseKey, number> = { entry: 0, midLow: 0, midHigh: 0, exit: 0 };
  const factors: ConditionFactor[] = [];
  const notes: string[] = [];

  const addFactor = (id: string, label: string, detail: string, delta: Partial<Record<PhaseKey, number>>) => {
    const full: Record<PhaseKey, number> = {
      entry: delta.entry ?? 0,
      midLow: delta.midLow ?? 0,
      midHigh: delta.midHigh ?? 0,
      exit: delta.exit ?? 0,
    };
    phase.entry += full.entry;
    phase.midLow += full.midLow;
    phase.midHigh += full.midHigh;
    phase.exit += full.exit;
    const amount = round1(overallOf(full));
    if (Math.abs(amount) >= 0.1 || Object.values(full).some((value) => Math.abs(value) >= 0.2)) {
      factors.push({ id, label, detail, amount });
    }
  };

  // Track temperature.
  if (clean.trackTempC > 34) {
    const heat = clamp((clean.trackTempC - 34) / 10, 0, 2.5);
    const detail = `${Math.round(clean.trackTempC)}°C track · hot surface adds rear tyre heat on exit`;
    addFactor('cond-temp', 'Track temperature', detail, {
      midLow: 0.6 * heat,
      midHigh: 0.4 * heat,
      exit: 1.0 * heat,
    });
    notes.push(`Hot track (${Math.round(clean.trackTempC)}°C): rear tyres heat faster. Expect the rear to move toward oversteer late in a run.`);
  } else if (clean.trackTempC < 18) {
    const cold = clamp((18 - clean.trackTempC) / 10, 0, 2);
    const detail = `${Math.round(clean.trackTempC)}°C track · fronts slow to reach temperature`;
    addFactor('cond-temp', 'Track temperature', detail, {
      entry: -1.0 * cold,
      midLow: -0.8 * cold,
      midHigh: -0.3 * cold,
    });
    notes.push(`Cold track (${Math.round(clean.trackTempC)}°C): front tyres warm slowly. Expect more entry and slow-corner push until they are up to temperature.`);
  }

  // Track surface.
  if (clean.trackState === 'damp') {
    addFactor('cond-surface', 'Damp track', 'less grip on entry, easy to spin the rear on throttle', {
      entry: -2.0,
      midLow: -2.0,
      midHigh: -0.5,
      exit: 2.5,
    });
    notes.push('Damp track: expect entry push and a more sensitive rear under throttle.');
  } else if (clean.trackState === 'wet') {
    addFactor('cond-surface', 'Wet track', 'low grip, more understeer on turn-in and a loose rear on power', {
      entry: -4.0,
      midLow: -3.5,
      midHigh: -1.5,
      exit: 4.5,
    });
    notes.push('Wet track: the forecast adds entry and mid-corner understeer, plus a much looser exit on throttle.');
  }

  // Rubber on the track.
  if (clean.rubber === 'green') {
    addFactor('cond-rubber', 'Green track', 'low rubber, less front grip on turn-in', {
      entry: -1.5,
      midLow: -1.5,
      midHigh: -1.0,
      exit: 0.5,
    });
    notes.push('Green track: less rubber means less front grip. Expect more push before the tyres come in.');
  } else if (clean.rubber === 'rubbered') {
    addFactor('cond-rubber', 'Rubbered track', 'high grip, more rear rotation on throttle', {
      entry: 0.8,
      midHigh: 0.5,
      exit: 1.2,
    });
    notes.push('Rubbered track: more grip lets the rear rotate on throttle. Watch exit oversteer.');
  }

  // Tyre age.
  if (clean.tyreAgeLaps !== null && clean.tyreAgeLaps > 4) {
    const wear = clamp((clean.tyreAgeLaps - 4) / 12, 0, 2.5);
    const detail = `tyres ${Math.round(clean.tyreAgeLaps)} laps old · rear grip fades late in a stint`;
    addFactor('cond-tyres', 'Tyre age', detail, {
      entry: 0.3 * wear,
      midLow: 0.5 * wear,
      exit: 1.4 * wear,
    });
    notes.push(`Tyres at ${Math.round(clean.tyreAgeLaps)} laps: rear grip drops off. Expect a looser exit later in the stint.`);
  }

  const phaseDelta: Record<PhaseKey, number> = {
    entry: round1(phase.entry),
    midLow: round1(phase.midLow),
    midHigh: round1(phase.midHigh),
    exit: round1(phase.exit),
  };
  const overallDelta = round1(overallOf(phase));

  return {
    applied: factors.length > 0,
    label: describeConditions(clean),
    phaseDelta,
    overallDelta,
    factors,
    notes,
  };
}

export function summarizeConditionDelta(effect: ConditionEffect): string {
  if (!effect.applied) return 'Conditions sit at the dry, medium-rubber baseline.';
  const direction =
    effect.overallDelta > 0.2
      ? 'toward oversteer'
      : effect.overallDelta < -0.2
        ? 'toward understeer'
        : 'close to neutral overall';
  return `Conditions shift the forecast ${signed(effect.overallDelta)} (${direction}).`;
}
