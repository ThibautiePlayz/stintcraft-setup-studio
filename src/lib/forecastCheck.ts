import type { BalanceResult } from './analysis';
import type {
  ForecastCheckEntry,
  ForecastTuning,
  PhaseKey,
  TelemetryPhaseHint,
  TelemetrySummary,
} from '../types';

export const FORECAST_PHASE_KEYS: PhaseKey[] = ['entry', 'midLow', 'midHigh', 'exit'];

export const FORECAST_PHASE_LABELS: Record<PhaseKey, string> = {
  entry: 'Entry',
  midLow: 'Mid slow',
  midHigh: 'Mid fast',
  exit: 'Exit',
};

const MAX_PHASE_BIAS = 25;
const STRONG_FORECAST = 12;
const CLEAR_HINT = 0.4;

export type PhaseVerdict = 'match' | 'miss' | 'unclear';

export interface PhaseForecastCheck {
  key: PhaseKey;
  label: string;
  predicted: number;
  hint: number;
  verdict: PhaseVerdict;
  verdictLabel: string;
}

export interface ForecastComparison {
  phases: PhaseForecastCheck[];
  matched: PhaseKey[];
  missed: PhaseKey[];
  unclear: PhaseKey[];
  summary: string;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function cleanZero(value: number): number {
  return Object.is(value, -0) ? 0 : value;
}

function clampBias(value: number): number {
  const bounded = Math.min(MAX_PHASE_BIAS, Math.max(-MAX_PHASE_BIAS, round1(value)));
  return Math.abs(bounded) < 0.05 ? 0 : cleanZero(bounded);
}

export function phaseForecastVerdict(predicted: number, hint: number): { verdict: PhaseVerdict; label: string } {
  const forecastStrong = Math.abs(predicted) >= STRONG_FORECAST;
  const hintStrong = Math.abs(hint) >= CLEAR_HINT;
  if (forecastStrong && hintStrong) {
    if (predicted > 0 && hint > 0) return { verdict: 'match', label: 'Agrees · oversteer sign' };
    if (predicted < 0 && hint < 0) return { verdict: 'match', label: 'Agrees · understeer sign' };
    return { verdict: 'miss', label: 'Missed · signs conflict' };
  }
  if (!forecastStrong && hintStrong) {
    return {
      verdict: 'unclear',
      label: hint > 0 ? 'Rotation clue · forecast neutral' : 'Push clue · forecast neutral',
    };
  }
  if (forecastStrong && !hintStrong) return { verdict: 'unclear', label: 'No clear telemetry clue' };
  return { verdict: 'unclear', label: 'Unclear' };
}

export function compareForecastToTelemetry(
  prediction: BalanceResult,
  telemetry: TelemetrySummary | null,
): ForecastComparison | null {
  const hints = telemetry?.phaseHint;
  if (!hints) return null;
  const phases: PhaseForecastCheck[] = FORECAST_PHASE_KEYS.map((key) => {
    const phase = prediction.phases.find((item) => item.key === key);
    const predicted = phase?.value ?? 0;
    const hint = hints[key] ?? 0;
    const verdict = phaseForecastVerdict(predicted, hint);
    return {
      key,
      label: FORECAST_PHASE_LABELS[key],
      predicted,
      hint,
      verdict: verdict.verdict,
      verdictLabel: verdict.label,
    };
  });
  const matched = phases.filter((item) => item.verdict === 'match').map((item) => item.key);
  const missed = phases.filter((item) => item.verdict === 'miss').map((item) => item.key);
  const unclear = phases.filter((item) => item.verdict === 'unclear').map((item) => item.key);
  const labels = (keys: PhaseKey[]) => keys.map((key) => FORECAST_PHASE_LABELS[key]).join(', ');
  let summary: string;
  if (missed.length && matched.length) {
    summary = `Forecast missed at ${labels(missed)}. It matched at ${labels(matched)}.`;
  } else if (missed.length) {
    summary = `Forecast missed at ${labels(missed)}.`;
  } else if (matched.length) {
    summary = `Forecast matched the telemetry clue at ${labels(matched)}.`;
  } else {
    summary = 'No strong forecast and telemetry clue to compare yet.';
  }
  return { phases, matched, missed, unclear, summary };
}

function makeCheckId(now: number): string {
  return `check-${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createForecastCheckRecord(
  prediction: BalanceResult,
  telemetry: TelemetrySummary,
  run: { id: string; label: string } | null,
): ForecastCheckEntry {
  const comparison = compareForecastToTelemetry(prediction, telemetry);
  const now = Date.now();
  const phasePredictions: Record<PhaseKey, number> = { entry: 0, midLow: 0, midHigh: 0, exit: 0 };
  for (const key of FORECAST_PHASE_KEYS) {
    phasePredictions[key] = prediction.phases.find((phase) => phase.key === key)?.value ?? 0;
  }
  const hints = telemetry.phaseHint;
  const phaseHints: TelemetryPhaseHint | null = hints ? { ...hints } : null;
  return {
    id: makeCheckId(now),
    runId: run?.id ?? null,
    runLabel: run?.label ?? 'Current setup',
    telemetryFileName: telemetry.fileName,
    createdAt: now,
    phasePredictions,
    phaseHints,
    missedPhases: comparison?.missed ?? [],
    summary: comparison?.summary ?? 'No telemetry clue to compare.',
  };
}

/**
 * Tune the per-phase bias from one telemetry check.
 * A conflict between a strong forecast and a clear telemetry clue moves the
 * phase bias toward the measured direction by 35% of the gap, capped at ±25.
 * A match slowly relaxes an old bias. Checks without a clear clue leave bias alone.
 */
export function tuneForecastFromCheck(
  current: ForecastTuning | undefined,
  prediction: BalanceResult,
  telemetry: TelemetrySummary,
): ForecastTuning {
  const hints = telemetry.phaseHint;
  const bias: Record<PhaseKey, number> = {
    entry: current?.phaseBias.entry ?? 0,
    midLow: current?.phaseBias.midLow ?? 0,
    midHigh: current?.phaseBias.midHigh ?? 0,
    exit: current?.phaseBias.exit ?? 0,
  };
  for (const key of FORECAST_PHASE_KEYS) {
    const predicted = prediction.phases.find((phase) => phase.key === key)?.value ?? 0;
    const hint = hints?.[key] ?? 0;
    const currentBias = bias[key] ?? 0;
    const forecastStrong = Math.abs(predicted) >= STRONG_FORECAST;
    const hintClear = Math.abs(hint) >= CLEAR_HINT;
    if (!forecastStrong || !hintClear) continue;
    if (Math.sign(predicted) === Math.sign(hint)) {
      bias[key] = clampBias(currentBias * 0.9);
      continue;
    }
    const target = Math.sign(hint) * Math.min(35, 14 + Math.abs(hint) * 7);
    bias[key] = clampBias(currentBias + (target - predicted) * 0.35);
  }
  return {
    phaseBias: bias,
    checks: (current?.checks ?? 0) + 1,
    updatedAt: Date.now(),
  };
}

function finiteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function normalizeForecastTuning(value: unknown): ForecastTuning | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const raw = value as { phaseBias?: unknown; checks?: unknown; updatedAt?: unknown };
  const source = raw.phaseBias && typeof raw.phaseBias === 'object' ? (raw.phaseBias as Record<string, unknown>) : {};
  const phaseBias: Record<PhaseKey, number> = { entry: 0, midLow: 0, midHigh: 0, exit: 0 };
  for (const key of FORECAST_PHASE_KEYS) {
    const parsed = finiteNumber(source[key]);
    if (parsed !== null) phaseBias[key] = clampBias(parsed);
  }
  const checks = finiteNumber(raw.checks);
  if (checks === null || checks <= 0) return undefined;
  return {
    phaseBias,
    checks: Math.round(checks),
    updatedAt: finiteNumber(raw.updatedAt) ?? Date.now(),
  };
}

const VALID_PHASES = new Set<string>(FORECAST_PHASE_KEYS);

function phaseRecord(value: unknown): Record<PhaseKey, number> | null {
  if (!value || typeof value !== 'object') return null;
  const source = value as Record<string, unknown>;
  const out: Record<PhaseKey, number> = { entry: 0, midLow: 0, midHigh: 0, exit: 0 };
  for (const key of FORECAST_PHASE_KEYS) {
    const parsed = finiteNumber(source[key]);
    if (parsed === null) return null;
    out[key] = parsed;
  }
  return out;
}

function hintRecord(value: unknown): TelemetryPhaseHint | null {
  if (!value || typeof value !== 'object') return null;
  const source = value as Record<string, unknown>;
  const out: TelemetryPhaseHint = { entry: 0, midLow: 0, midHigh: 0, exit: 0 };
  for (const key of FORECAST_PHASE_KEYS) {
    const parsed = finiteNumber(source[key]);
    if (parsed === null) return null;
    out[key] = parsed;
  }
  return out;
}

export function normalizeForecastChecks(value: unknown): ForecastCheckEntry[] {
  if (!Array.isArray(value)) return [];
  const out: ForecastCheckEntry[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Partial<ForecastCheckEntry>;
    const phasePredictions = phaseRecord(item.phasePredictions);
    if (typeof item.id !== 'string' || !phasePredictions || typeof item.summary !== 'string') continue;
    const createdAt = finiteNumber(item.createdAt);
    if (createdAt === null) continue;
    out.push({
      id: item.id,
      runId: typeof item.runId === 'string' ? item.runId : null,
      runLabel: typeof item.runLabel === 'string' && item.runLabel.trim() ? item.runLabel : 'Current setup',
      telemetryFileName: typeof item.telemetryFileName === 'string' ? item.telemetryFileName : '',
      createdAt,
      phasePredictions,
      phaseHints: hintRecord(item.phaseHints),
      missedPhases: Array.isArray(item.missedPhases)
        ? item.missedPhases.filter((key): key is PhaseKey => typeof key === 'string' && VALID_PHASES.has(key))
        : [],
      summary: item.summary.slice(0, 400),
    });
  }
  return out.sort((a, b) => b.createdAt - a.createdAt).slice(0, 20);
}
