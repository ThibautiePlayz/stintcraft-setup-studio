import { cloneTempReadings } from '../data/samples';
import { PARAM_KEYS, type RunEntry, type SavedSetup, type SetupParams, type TelemetrySummary } from '../types';
import { computeBalance, getParamDiffs, type BalanceResult, type ParamDiff } from './analysis';
import { getEffectiveLimits } from './brief';
import { cloneConditions } from './conditions';
import { PARAM_META, deriveParams, writeParamsToRaw } from './params';
import { newId } from './setupOps';

export interface RunDraft {
  label: string;
  lapTimeMs: number | null;
  laps: number | null;
  notes: string;
  telemetry?: TelemetrySummary | null;
}

export function parseLapTime(input: string): number | null {
  const text = input.trim().replace(',', '.');
  if (!text) return null;
  const parts = text.split(':');
  if (parts.length > 2) return null;
  if (parts.length === 2) {
    const minutes = Number(parts[0]);
    const seconds = Number(parts[1]);
    if (!Number.isFinite(minutes) || !Number.isFinite(seconds) || minutes < 0 || seconds < 0 || seconds >= 60) {
      return null;
    }
    return Math.round((minutes * 60 + seconds) * 1000);
  }
  const seconds = Number(text);
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  return Math.round(seconds * 1000);
}

export function formatLapTime(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms <= 0) return '—';
  const totalSeconds = ms / 1000;
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds - minutes * 60;
  const secondsText = seconds.toFixed(3).padStart(6, '0');
  return `${minutes}:${secondsText}`;
}

export function formatSignedLap(ms: number): string {
  const sign = ms > 0 ? '+' : ms < 0 ? '−' : '±';
  return `${sign}${formatLapTime(Math.abs(ms))}`;
}

export function createRunEntry(setup: SavedSetup, draft: RunDraft): RunEntry {
  const now = Date.now();
  const cleanLabel = draft.label.trim();
  return {
    id: newId('run'),
    label: cleanLabel || `Run ${setup.runs.length + 1}`,
    createdAt: now,
    lapTimeMs: draft.lapTimeMs,
    laps: draft.laps,
    notes: draft.notes.trim(),
    params: { ...setup.params },
    rawFields: setup.rawFields.map((field) => ({ ...field })),
    debrief: [...setup.debrief],
    appliedRules: [...setup.appliedRules],
    tempReadings: cloneTempReadings(setup.tempReadings),
    conditions: cloneConditions(setup.conditions),
    telemetryFileName: draft.telemetry?.fileName ?? setup.telemetry?.fileName ?? null,
  };
}

export function restoreSetupFromRun(setup: SavedSetup, run: RunEntry): SavedSetup {
  let rawFields = run.rawFields.map((field) => ({ ...field }));
  let params = deriveParams(rawFields);
  for (const key of PARAM_KEYS) {
    const value = params[key];
    if (value === null || !Number.isFinite(value)) continue;
    const limits = getEffectiveLimits(key, setup.reference.params[key], setup.brief);
    if (value >= limits.min - 1e-9 && value <= limits.max + 1e-9) continue;
    const clamped = Number(
      Math.min(limits.max, Math.max(limits.min, value)).toFixed(PARAM_META[key].precision),
    );
    rawFields = writeParamsToRaw(rawFields, { [key]: clamped } as Partial<SetupParams>);
    params = deriveParams(rawFields);
  }
  return {
    ...setup,
    params,
    rawFields,
    debrief: [...run.debrief],
    appliedRules: [...run.appliedRules],
    tempReadings: cloneTempReadings(run.tempReadings),
    conditions: cloneConditions(run.conditions),
    updatedAt: Date.now(),
  };
}

export function runBalance(setup: SavedSetup, run: RunEntry): BalanceResult {
  return computeBalance(
    run.params,
    setup.reference.params,
    setup.reference.label,
    run.conditions,
    setup.forecastTuning,
  );
}

export interface RunComparison {
  balanceShift: BalanceResult;
  diffs: ParamDiff[];
  lapDeltaMs: number | null;
  balanceDelta: number;
}

export function compareRunEntries(setup: SavedSetup, runA: RunEntry, runB: RunEntry): RunComparison {
  const balanceShift = computeBalance(runB.params, runA.params, runA.label, runB.conditions);
  const diffs = getParamDiffs(runB.params, runA.params);
  const lapDeltaMs =
    runA.lapTimeMs !== null && runB.lapTimeMs !== null ? runB.lapTimeMs - runA.lapTimeMs : null;
  const balanceA = computeBalance(runA.params, setup.reference.params, 'baseline', runA.conditions, setup.forecastTuning).overall;
  const balanceB = computeBalance(runB.params, setup.reference.params, 'baseline', runB.conditions, setup.forecastTuning).overall;
  return { balanceShift, diffs, lapDeltaMs, balanceDelta: balanceB - balanceA };
}

export function normalizeRuns(value: unknown): RunEntry[] {
  if (!Array.isArray(value)) return [];
  const runs: RunEntry[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Partial<RunEntry>;
    if (typeof item.id !== 'string' || !Array.isArray(item.rawFields) || !item.params) continue;
    const rawFields = item.rawFields
      .filter((field) => field && typeof field.name === 'string' && Number.isFinite(field.value))
      .map((field) => ({ name: field.name, value: field.value }));
    if (!rawFields.length) continue;
    runs.push({
      id: item.id,
      label: typeof item.label === 'string' && item.label.trim() ? item.label : 'Saved run',
      createdAt: Number.isFinite(item.createdAt) ? Number(item.createdAt) : Date.now(),
      lapTimeMs: Number.isFinite(item.lapTimeMs) ? Number(item.lapTimeMs) : null,
      laps: Number.isFinite(item.laps) ? Number(item.laps) : null,
      notes: typeof item.notes === 'string' ? item.notes : '',
      params: { ...item.params },
      rawFields,
      debrief: Array.isArray(item.debrief) ? item.debrief : [],
      appliedRules: Array.isArray(item.appliedRules) ? item.appliedRules : [],
      tempReadings: item.tempReadings ?? setupEmptyTemps(),
      conditions: cloneConditions(item.conditions),
      telemetryFileName: typeof item.telemetryFileName === 'string' ? item.telemetryFileName : null,
    });
  }
  return runs.slice(0, 80);
}

function setupEmptyTemps(): RunEntry['tempReadings'] {
  return {
    unit: 'C',
    corners: {
      lf: { outer: null, middle: null, inner: null },
      rf: { outer: null, middle: null, inner: null },
      lr: { outer: null, middle: null, inner: null },
      rr: { outer: null, middle: null, inner: null },
    },
  };
}
