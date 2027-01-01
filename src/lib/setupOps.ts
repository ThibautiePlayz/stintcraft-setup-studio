import { CAR_CATALOG, baseNameFromFile, resolveCar, setupSlug, trackFromFileName } from '../data/cars';
import { cloneTempReadings, createSampleSetups, emptyTempReadings, isRetiredSampleSetup } from '../data/samples';
import { createLmuTemplateSetups } from '../data/lmuSamples';
import { isLmu } from './game';
import { adaptSvmTemplate, buildSvm, parseSvm } from './svm';
import {
  PARAM_KEYS,
  type AdviceFeedbackEntry,
  type ParamKey,
  type RawField,
  type SavedSetup,
  type SessionBrief,
  type SetupParams,
  type SetupReference,
  type StoMeta,
  type SvmMeta,
  type SymptomId,
  type TeamComment,
  type TelemetrySummary,
} from '../types';
import { briefingCsvLines, getSetupLimits, normalizeBrief } from './brief';
import { cloneConditions, normalizeConditions } from './conditions';
import { normalizeForecastChecks, normalizeForecastTuning } from './forecastCheck';
import { normalizeRuns } from './runs';
import { cloneTelemetrySummary } from './telemetry';
import {
  PARAM_META,
  deriveParams,
  formatParamValue,
  paramKeyForRawName,
  writeParamsToRaw,
} from './params';
import { StoDecodeError, decodeSto, encodeSto } from './sto';

const STORAGE_KEY = 'stintcraft.studio.v1';
const LEGACY_STORAGE_KEY = 'pitwall.studio.v1';
const LMU_STORAGE_KEY = 'stintcraft.lmu.studio.v1';

export interface PersistedState {
  version: 1;
  activeId: string;
  setups: SavedSetup[];
  feedback: AdviceFeedbackEntry[];
}

export function normalizeFeedback(value: unknown): AdviceFeedbackEntry[] {
  if (!Array.isArray(value)) return [];
  const out: AdviceFeedbackEntry[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Partial<AdviceFeedbackEntry>;
    if (
      typeof item.id !== 'string' ||
      typeof item.ruleId !== 'string' ||
      typeof item.signature !== 'string' ||
      (item.rating !== 'better' && item.rating !== 'same' && item.rating !== 'worse')
    ) {
      continue;
    }
    out.push({
      id: item.id,
      setupId: typeof item.setupId === 'string' ? item.setupId : '',
      ruleId: item.ruleId,
      signature: item.signature,
      title: typeof item.title === 'string' ? item.title : 'Applied change',
      symptoms: Array.isArray(item.symptoms) ? (item.symptoms as SymptomId[]) : [],
      carKey: typeof item.carKey === 'string' ? item.carKey : '',
      carClass: typeof item.carClass === 'string' ? item.carClass : '',
      rating: item.rating,
      note: typeof item.note === 'string' ? item.note : '',
      createdAt: Number.isFinite(item.createdAt) ? Number(item.createdAt) : Date.now(),
    });
  }
  return out.slice(-400);
}

function normalizeComments(value: unknown): TeamComment[] {
  if (!Array.isArray(value)) return [];
  const out: TeamComment[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Partial<TeamComment>;
    if (typeof item.id !== 'string' || typeof item.text !== 'string' || !item.text.trim()) continue;
    out.push({
      id: item.id,
      author: typeof item.author === 'string' && item.author.trim() ? item.author.trim() : 'Teammate',
      text: item.text.trim().slice(0, 2000),
      createdAt: Number.isFinite(item.createdAt) ? Number(item.createdAt) : Date.now(),
    });
  }
  return out.slice(-100);
}

function normalizeStoredTelemetry(value: unknown): TelemetrySummary | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Partial<TelemetrySummary>;
  if (typeof item.fileName !== 'string' || !Array.isArray(item.laps)) return null;
  if (typeof item.hintSummary !== 'string') return null;
  return {
    ...(item as TelemetrySummary),
    laps: item.laps,
    notes: Array.isArray(item.notes) ? item.notes : [],
  };
}

export function newId(prefix = 'setup'): string {
  const uuid =
    typeof globalThis.crypto?.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${uuid}`;
}

export function cloneParams(params: SetupParams): SetupParams {
  return { ...params };
}

export function cloneRaw(fields: RawField[]): RawField[] {
  return fields.map((field) => ({ ...field }));
}

export function cloneStoMeta(meta: StoMeta | undefined): StoMeta | undefined {
  return meta ? { ...meta } : undefined;
}

export function cloneSvmMeta(meta: SvmMeta | undefined): SvmMeta | undefined {
  return meta ? { ...meta } : undefined;
}

export function uniqueName(desired: string, existing: SavedSetup[], ignoreId?: string): string {
  const base = desired.trim() || 'Untitled setup';
  const names = new Set(
    existing.filter((setup) => setup.id !== ignoreId).map((setup) => setup.name.toLowerCase()),
  );
  if (!names.has(base.toLowerCase())) return base;
  let counter = 2;
  while (names.has(`${base} ${counter}`.toLowerCase())) counter += 1;
  return `${base} ${counter}`;
}

function isOutsideLimits(setup: SavedSetup, key: ParamKey, value: number): boolean {
  const limits = getSetupLimits(setup, key);
  return value < limits.min - 1e-9 || value > limits.max + 1e-9;
}

function clampToLimits(setup: SavedSetup, key: ParamKey, value: number): number {
  const limits = getSetupLimits(setup, key);
  const clamped = Math.min(limits.max, Math.max(limits.min, value));
  return Number(clamped.toFixed(PARAM_META[key].precision));
}

/**
 * Move mapped values inside the built-in season limits and the brief limits.
 * Used when a setup is loaded or imported so no value starts below a minimum.
 */
export function clampSetupToLimits(setup: SavedSetup): SavedSetup {
  let rawFields = setup.rawFields;
  let changed = false;
  for (const key of PARAM_KEYS) {
    const value = setup.params[key];
    if (value === null || !Number.isFinite(value) || !isOutsideLimits(setup, key, value)) continue;
    const clamped = clampToLimits(setup, key, value);
    rawFields = writeParamsToRaw(rawFields, { [key]: clamped } as Partial<SetupParams>);
    changed = true;
  }
  if (!changed) return setup;
  const params = deriveParams(rawFields);
  for (const key of PARAM_KEYS) {
    const value = params[key];
    if (value !== null && Number.isFinite(value)) {
      params[key] = Number(value.toFixed(PARAM_META[key].precision));
    } else if (setup.params[key] !== null) {
      params[key] = setup.params[key];
    }
  }
  return { ...setup, rawFields, params };
}

export function setParam(setup: SavedSetup, key: ParamKey, value: number): SavedSetup {
  if (!Number.isFinite(value)) return setup;
  const clamped = clampToLimits(setup, key, value);
  const params = { ...setup.params, [key]: clamped };
  const rawFields = writeParamsToRaw(setup.rawFields, { [key]: clamped } as Partial<SetupParams>);
  return { ...setup, params, rawFields, updatedAt: Date.now() };
}

export function updateBrief(setup: SavedSetup, brief: SessionBrief): SavedSetup {
  const clean = normalizeBrief(brief);
  const nextSetup: SavedSetup = { ...setup, brief: clean };
  const params = { ...setup.params };
  let rawFields = setup.rawFields;
  for (const key of PARAM_KEYS) {
    const limit = clean.limits[key];
    const value = setup.params[key];
    if (!limit || value === null || !Number.isFinite(value)) continue;
    const below = limit.min !== null && value < limit.min - 1e-9;
    const above = limit.max !== null && value > limit.max + 1e-9;
    if (!below && !above) continue;
    const clamped = clampToLimits(nextSetup, key, value);
    params[key] = clamped;
    rawFields = writeParamsToRaw(rawFields, { [key]: clamped } as Partial<SetupParams>);
  }
  return { ...nextSetup, params, rawFields, updatedAt: Date.now() };
}

export function resetParam(setup: SavedSetup, key: ParamKey): SavedSetup {
  const referenceValue = setup.reference.params[key];
  if (referenceValue === null) return setup;
  const value = isOutsideLimits(setup, key, referenceValue)
    ? clampToLimits(setup, key, referenceValue)
    : referenceValue;
  const params = { ...setup.params, [key]: value };
  const rawFields = writeParamsToRaw(setup.rawFields, {
    [key]: clampedSafe(setup, key, value),
  } as Partial<SetupParams>);
  return { ...setup, params, rawFields, updatedAt: Date.now() };
}

function clampedSafe(setup: SavedSetup, key: ParamKey, value: number): number {
  return clampToLimits(setup, key, value);
}

export function resetSetupToBaseline(setup: SavedSetup): SavedSetup {
  let rawFields = cloneRaw(setup.reference.rawFields);
  let params = deriveParams(rawFields);
  for (const key of PARAM_KEYS) {
    const value = params[key];
    if (value === null || !Number.isFinite(value) || !isOutsideLimits(setup, key, value)) continue;
    const clamped = clampToLimits(setup, key, value);
    rawFields = writeParamsToRaw(rawFields, { [key]: clamped } as Partial<SetupParams>);
    params = deriveParams(rawFields);
  }
  return {
    ...setup,
    rawFields,
    params,
    appliedRules: [],
    updatedAt: Date.now(),
  };
}

export function applyRawChanges(
  setup: SavedSetup,
  changes: { key: ParamKey; value: number }[],
): SavedSetup {
  let params = { ...setup.params };
  let rawFields = setup.rawFields;
  for (const change of changes) {
    if (!Number.isFinite(change.value)) continue;
    // Never apply a change outside the garage, season or brief limits.
    const value = clampToLimits(setup, change.key, change.value);
    params = { ...params, [change.key]: value };
    rawFields = writeParamsToRaw(rawFields, {
      [change.key]: value,
    } as Partial<SetupParams>);
  }
  return { ...setup, params, rawFields, updatedAt: Date.now() };
}

export function updateRawField(setup: SavedSetup, index: number, value: number): SavedSetup {
  if (!Number.isFinite(value) || index < 0 || index >= setup.rawFields.length) return setup;
  let rawFields = setup.rawFields.map((field, i) =>
    i === index ? { ...field, value: Math.round(value * 1e6) / 1e6 } : field,
  );
  const key = paramKeyForRawName(setup.rawFields[index].name);
  if (key) {
    const parsed = deriveParams(rawFields)[key];
    if (parsed !== null && isOutsideLimits(setup, key, parsed)) {
      const clamped = clampToLimits(setup, key, parsed);
      rawFields = writeParamsToRaw(rawFields, { [key]: clamped } as Partial<SetupParams>);
    }
  }
  return {
    ...setup,
    rawFields,
    params: deriveParams(rawFields),
    updatedAt: Date.now(),
  };
}

export function setDebrief(setup: SavedSetup, debrief: SymptomId[]): SavedSetup {
  return { ...setup, debrief, updatedAt: Date.now() };
}

export function updateMeta(
  setup: SavedSetup,
  patch: {
    name: string;
    carName: string;
    carClass: string;
    track: string;
    notes: string;
    tags?: string[];
  },
): SavedSetup {
  const track = patch.track.trim() || setup.track;
  const trackChanged = track !== setup.track;
  const brief = normalizeBrief(setup.brief);
  const stoMeta = setup.stoMeta
    ? { ...setup.stoMeta, notes: patch.notes }
    : undefined;
  const svmMeta = setup.svmMeta
    ? {
        ...setup.svmMeta,
        rawText: setup.svmMeta.rawText.replace(/^Notes=".*"$/m, `Notes="${patch.notes.replace(/"/g, "'")}"`),
      }
    : undefined;
  return {
    ...setup,
    name: patch.name.trim() || setup.name,
    carName: patch.carName.trim() || setup.carName,
    carClass: patch.carClass.trim() || setup.carClass,
    track,
    // A new track re-detects the needed general settings (downforce need).
    brief: trackChanged && brief.downforce !== 'auto' ? { ...brief, downforce: 'auto' } : setup.brief,
    notes: patch.notes,
    tags: patch.tags ? cleanTags(patch.tags) : setup.tags,
    stoMeta,
    svmMeta,
    updatedAt: Date.now(),
  };
}

export function cleanTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const tag = raw.trim().replace(/\s+/g, ' ').slice(0, 24);
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
    if (out.length >= 8) break;
  }
  return out;
}

export function duplicateSetup(setup: SavedSetup, existing: SavedSetup[]): SavedSetup {
  const now = Date.now();
  return {
    ...setup,
    id: newId('setup'),
    name: uniqueName(`${setup.name} copy`, existing),
    notes: setup.notes,
    stoMeta: cloneStoMeta(setup.stoMeta),
    svmMeta: cloneSvmMeta(setup.svmMeta),
    rawFields: cloneRaw(setup.rawFields),
    params: cloneParams(setup.params),
    reference: {
      ...setup.reference,
      params: cloneParams(setup.reference.params),
      rawFields: cloneRaw(setup.reference.rawFields),
      stoMeta: cloneStoMeta(setup.reference.stoMeta),
      svmMeta: cloneSvmMeta(setup.reference.svmMeta),
    },
    tempReadings: cloneTempReadings(setup.tempReadings),
    debrief: [],
    appliedRules: [],
    favorite: false,
    tags: [...(setup.tags ?? [])],
    conditions: cloneConditions(setup.conditions),
    brief: normalizeBrief(setup.brief),
    runs: [],
    telemetry: cloneTelemetrySummary(setup.telemetry),
    forecastTuning: setup.forecastTuning
      ? {
          phaseBias: { ...setup.forecastTuning.phaseBias },
          checks: setup.forecastTuning.checks,
          updatedAt: setup.forecastTuning.updatedAt,
        }
      : undefined,
    forecastChecks: [],
    teamComments: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function createBlankSetup(
  carId: string,
  track: string,
  existing: SavedSetup[] = [],
): SavedSetup {
  const car = CAR_CATALOG[carId] ?? resolveCar(carId);
  const carName = car.name;
  const carClass = car.carClass;
  const now = Date.now();
  // Build a full baseline from the bundled sample setup so every mapped control
  // starts with a real value and the Setup Lab sliders are enabled.
  const templates = isLmu() ? createLmuTemplateSetups() : createSampleSetups();
  const template = isLmu()
    ? templates.find((sample) => sample.carClass === carClass) ?? templates[0]
    : templates[0];
  const rawFields = template ? cloneRaw(template.rawFields) : [];
  const referenceRawFields = template ? cloneRaw(template.rawFields) : [];
  const stoMeta = {
    carPath: carId,
    contentVersion: template?.stoMeta?.contentVersion ?? '1',
    notes: '',
  };
  const lmuTemplateMeta = template?.svmMeta;
  const svmMeta = lmuTemplateMeta
    ? adaptSvmTemplate(
        adaptSvmTemplate(lmuTemplateMeta.rawText, car.vehicleClass ?? lmuTemplateMeta.vehicleClass).rawText,
        car.vehicleClass ?? lmuTemplateMeta.vehicleClass,
      )
    : undefined;
  const params = deriveParams(rawFields);
  const referenceParams = deriveParams(referenceRawFields);
  const setup: SavedSetup = {
    schema: 1,
    id: newId('setup'),
    name: uniqueName(`${carName} - ${track}`, existing),
    carId,
    carName,
    carClass,
    track: track.trim() || 'Imported setup',
    notes: '',
    source: { kind: 'manual' },
    rawFields,
    ...(isLmu() ? { svmMeta } : { stoMeta: { ...stoMeta } }),
    params: { ...params },
    reference: {
      label: 'Created baseline',
      params: { ...referenceParams },
      rawFields: referenceRawFields,
      ...(isLmu() ? { svmMeta: cloneSvmMeta(svmMeta) } : { stoMeta: { ...stoMeta } }),
      sourceName: 'Created baseline',
    },
    tempReadings: emptyTempReadings(),
    debrief: [],
    appliedRules: [],
    favorite: false,
    tags: [],
    conditions: normalizeConditions(undefined),
    brief: normalizeBrief(undefined),
    runs: [],
    telemetry: null,
    teamComments: [],
    createdAt: now,
    updatedAt: now,
  };
  return clampSetupToLimits(setup);
}

// Aliases for different naming in callers and tests.
export const createSetup = createBlankSetup;
export const createManualSetup = createBlankSetup;
export const newSetup = createBlankSetup;
export const createEmptySetup = createBlankSetup;

export function deleteSetupFromList(setups: SavedSetup[], id: string): SavedSetup[] {
  return setups.filter((setup) => setup.id !== id);
}

export function buildReferenceFromSelf(setup: SavedSetup, label: string): SetupReference {
  return {
    label,
    params: cloneParams(setup.params),
    rawFields: cloneRaw(setup.rawFields),
    stoMeta: cloneStoMeta(setup.stoMeta),
    svmMeta: cloneSvmMeta(setup.svmMeta),
    sourceName: label,
  };
}

function normalizeLoadedSetup(candidate: SavedSetup): SavedSetup | null {
  if (!candidate || typeof candidate !== 'object') return null;
  if (typeof candidate.id !== 'string' || typeof candidate.name !== 'string') return null;
  if (!Array.isArray(candidate.rawFields)) return null;
  if (!Array.isArray(candidate.reference?.rawFields)) return null;
  const cleanField = (field: RawField): RawField => ({
    name: field.name,
    value: field.value,
    ...(typeof field.section === 'string' ? { section: field.section } : {}),
    ...(typeof field.display === 'string' ? { display: field.display } : {}),
  });
  const rawFields = candidate.rawFields
    .filter((field) => typeof field?.name === 'string' && Number.isFinite(field?.value))
    .map(cleanField);
  const referenceRaw = candidate.reference.rawFields
    .filter((field) => typeof field?.name === 'string' && Number.isFinite(field?.value))
    .map(cleanField);

  const params = deriveParams(rawFields);
  const refParams = deriveParams(referenceRaw);
  const normalized: SavedSetup = {
    ...candidate,
    schema: 1,
    carId: candidate.carId || candidate.stoMeta?.carPath || 'custom',
    carName: candidate.carName || 'Imported car',
    carClass: candidate.carClass || 'Custom',
    track: candidate.track || 'Imported setup',
    notes: candidate.notes ?? candidate.stoMeta?.notes ?? '',
    rawFields,
    svmMeta: candidate.svmMeta ? { ...candidate.svmMeta } : undefined,
    params,
    source: candidate.source ?? { kind: 'json' },
    reference: {
      label: candidate.reference.label || 'Baseline',
      params: refParams,
      rawFields: referenceRaw,
      stoMeta: candidate.reference.stoMeta,
      svmMeta: candidate.reference.svmMeta ? { ...candidate.reference.svmMeta } : undefined,
      sourceName: candidate.reference.sourceName,
    },
    tempReadings: candidate.tempReadings ?? emptyTempReadings(),
    debrief: Array.isArray(candidate.debrief) ? candidate.debrief : [],
    appliedRules: Array.isArray(candidate.appliedRules) ? candidate.appliedRules : [],
    favorite: Boolean(candidate.favorite),
    tags: Array.isArray(candidate.tags) ? cleanTags(candidate.tags.filter((tag) => typeof tag === 'string')) : [],
    conditions: normalizeConditions(candidate.conditions),
    brief: normalizeBrief(candidate.brief),
    runs: normalizeRuns(candidate.runs),
    telemetry: normalizeStoredTelemetry(candidate.telemetry),
    forecastTuning: normalizeForecastTuning(candidate.forecastTuning),
    forecastChecks: normalizeForecastChecks(candidate.forecastChecks),
    teamComments: normalizeComments(candidate.teamComments),
    createdAt: candidate.createdAt || Date.now(),
    updatedAt: candidate.updatedAt || Date.now(),
  };
  return clampSetupToLimits(normalized);
}

export function normalizeSetupRecord(candidate: unknown): SavedSetup | null {
  return normalizeLoadedSetup(candidate as SavedSetup);
}

export function loadPersistedState(): PersistedState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = isLmu()
      ? window.localStorage.getItem(LMU_STORAGE_KEY)
      : window.localStorage.getItem(STORAGE_KEY) ?? window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.setups)) return null;
    const setups = parsed.setups
      .map((setup) => normalizeLoadedSetup(setup))
      .filter((setup): setup is SavedSetup => setup !== null)
      .filter((setup) => !isRetiredSampleSetup(setup));
    if (!setups.length) return null;
    const activeId = setups.some((setup) => setup.id === parsed.activeId)
      ? (parsed.activeId as string)
      : setups[0].id;
    return { version: 1, activeId, setups, feedback: normalizeFeedback(parsed.feedback) };
  } catch {
    return null;
  }
}

export function persistState(state: PersistedState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(isLmu() ? LMU_STORAGE_KEY : STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage can fail in private mode or when full. The app keeps working in memory.
  }
}

export type ImportResult = { ok: true; setup: SavedSetup } | { ok: false; error: string };

function setupFromJsonBackup(text: string, fileName: string): SavedSetup {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('This JSON file is not valid JSON.');
  }
  const rawSetup = (parsed as { setup?: unknown })?.setup ?? parsed;
  const normalized = normalizeLoadedSetup(rawSetup as SavedSetup);
  if (!normalized) {
    throw new Error('This JSON file does not contain a Stintcraft setup backup.');
  }
  const now = Date.now();
  return {
    ...normalized,
    id: newId('setup'),
    source: { kind: 'json', fileName },
    debrief: [],
    appliedRules: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function setupFromSvmText(text: string, fileName: string): SavedSetup {
  const parsed = parseSvm(text);
  const now = Date.now();
  const car = resolveCar(parsed.vehicleClass || fileName.replace(/^.*?__/, ''));
  const rawFields = parsed.fields.map((field) => ({ ...field }));
  return {
    schema: 1,
    id: newId('setup'),
    name: baseNameFromFile(fileName),
    carId: car.vehicleClass ? resolveLmuCarId(parsed.vehicleClass) ?? parsed.vehicleClass : parsed.vehicleClass,
    carName: car.name,
    carClass: car.carClass,
    track: trackFromFileName(fileName),
    notes: '',
    source: { kind: 'svm', fileName },
    rawFields,
    svmMeta: { ...parsed.meta },
    params: deriveParams(rawFields),
    reference: {
      label: 'Imported file',
      params: deriveParams(rawFields),
      rawFields: cloneRaw(rawFields),
      svmMeta: { ...parsed.meta },
      sourceName: fileName,
    },
    tempReadings: emptyTempReadings(),
    debrief: [],
    appliedRules: [],
    favorite: false,
    tags: [],
    conditions: normalizeConditions(undefined),
    brief: normalizeBrief(undefined),
    runs: [],
    telemetry: null,
    teamComments: [],
    createdAt: now,
    updatedAt: now,
  };
}

function resolveLmuCarId(vehicleClass: string): string | null {
  const info = resolveCar(vehicleClass);
  if (!info.vehicleClass) return null;
  for (const [id, car] of Object.entries(CAR_CATALOG)) {
    if (car.vehicleClass === info.vehicleClass || car.name === info.name) return id;
  }
  return null;
}

function setupFromStoBytes(bytes: Uint8Array, fileName: string): Promise<SavedSetup> {
  return decodeSto(bytes).then((decoded) => {
    const now = Date.now();
    const car = resolveCar(decoded.carPath);
    const rawFields = decoded.fields.map((field) => ({ ...field }));
    const stoMeta: StoMeta = {
      carPath: decoded.carPath,
      contentVersion: decoded.contentVersion,
      notes: decoded.notes,
    };
    const setup: SavedSetup = {
      schema: 1,
      id: newId('setup'),
      name: baseNameFromFile(fileName),
      carId: decoded.carPath,
      carName: car.name,
      carClass: car.carClass,
      track: trackFromFileName(fileName),
      notes: decoded.notes,
      source: { kind: 'sto', fileName },
      rawFields,
      stoMeta,
      params: deriveParams(rawFields),
      reference: {
        label: 'Imported file',
        params: deriveParams(rawFields),
        rawFields: cloneRaw(rawFields),
        stoMeta: { ...stoMeta },
        sourceName: fileName,
      },
      tempReadings: emptyTempReadings(),
      debrief: [],
      appliedRules: [],
      favorite: false,
      tags: [],
      conditions: normalizeConditions(undefined),
      brief: normalizeBrief(undefined),
      runs: [],
      telemetry: null,
      teamComments: [],
      createdAt: now,
      updatedAt: now,
    };
    // Keep imported values inside the built-in current-season limits.
    return clampSetupToLimits(setup);
  });
}

function looksLikeJson(bytes: Uint8Array): boolean {
  let i = 0;
  while (i < bytes.length && (bytes[i] === 32 || bytes[i] === 9 || bytes[i] === 10 || bytes[i] === 13)) {
    i += 1;
  }
  return bytes[i] === 0x7b;
}

export async function importSetupFile(file: File): Promise<ImportResult> {
  try {
    const lower = file.name.toLowerCase();
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);

    if (lower.endsWith('.json') || (looksLikeJson(bytes) && !lower.endsWith('.sto') && !lower.endsWith('.svm'))) {
      const setup = setupFromJsonBackup(new TextDecoder('utf-8').decode(bytes), file.name);
      return { ok: true, setup };
    }

    if (isLmu()) {
      if (lower.endsWith('.svm')) {
        const text = new TextDecoder('utf-8').decode(bytes);
        const setup = setupFromSvmText(text, file.name);
        return { ok: true, setup };
      }
      if (lower.endsWith('.csv')) {
        return {
          ok: false,
          error:
            'CSV setup sheets are for reading and sharing. Import a Le Mans Ultimate .svm setup file or a Stintcraft .json backup instead.',
        };
      }
      return {
        ok: false,
        error: 'Unsupported file. Choose a Le Mans Ultimate .svm setup or a Stintcraft .json backup.',
      };
    }

    if (lower.endsWith('.sto') || (bytes.length >= 4 && readMagic(bytes) === 3)) {
      const setup = await setupFromStoBytes(bytes, file.name);
      return { ok: true, setup };
    }

    if (lower.endsWith('.csv')) {
      return {
        ok: false,
        error: `CSV setup sheets are for reading and sharing. Import a ${isLmu() ? '.svm' : '.sto'} setup file or a Stintcraft .json backup instead.`,
      };
    }

    if (bytes.length >= 4 && readMagic(bytes) > 0 && readMagic(bytes) < 100) {
      const setup = await setupFromStoBytes(bytes, `${file.name}.sto`);
      return { ok: true, setup };
    }

    return {
      ok: false,
      error: isLmu()
        ? 'Unsupported file. Choose a Le Mans Ultimate .svm setup or a Stintcraft .json backup.'
        : 'Unsupported file. Choose an iRacing .sto (v3) setup or a Stintcraft .json backup.',
    };
  } catch (error) {
    if (error instanceof StoDecodeError) return { ok: false, error: error.message };
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'The file could not be imported.',
    };
  }
}

function readMagic(bytes: Uint8Array): number {
  return (bytes[0] | (bytes[1] << 8) | (bytes[2] << 16) | (bytes[3] << 24)) >>> 0;
}

export function buildSvmExportText(setup: SavedSetup): string {
  if (!setup.svmMeta || !setup.rawFields.length) {
    throw new Error('This setup has no .svm fields to export.');
  }
  return buildSvm(setup.svmMeta, setup.rawFields);
}

export function buildSvmExport(setup: SavedSetup): Uint8Array {
  return new TextEncoder().encode(buildSvmExportText(setup));
}

export async function buildStoExport(setup: SavedSetup): Promise<Uint8Array> {
  if (isLmu()) return buildSvmExport(setup);
  if (!setup.stoMeta || !setup.rawFields.length) {
    throw new Error('This setup has no raw STO fields to export.');
  }
  return encodeSto({
    carPath: setup.stoMeta.carPath,
    contentVersion: setup.stoMeta.contentVersion,
    fields: setup.rawFields,
    notes: setup.notes || setup.stoMeta.notes || '',
  });
}

export function buildJsonExport(setup: SavedSetup): string {
  return JSON.stringify(
    {
      stintcraft: 1,
      exportedAt: new Date().toISOString(),
      setup,
    },
    null,
    2,
  );
}

function csvCell(value: string | number): string {
  const text = String(value);
  if (/[",\r\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function buildCsvExport(setup: SavedSetup): string {
  const lines = [
    '# Stintcraft Setup Studio — setup sheet',
    `# Setup,${csvCell(setup.name)}`,
    `# Car,${csvCell(setup.carName)}`,
    `# Track,${csvCell(setup.track)}`,
    `# Baseline,${csvCell(setup.reference.label)}`,
    ...briefingCsvLines(setup).map((line) => `# ${line}`),
    `# Exported,${new Date().toISOString()}`,
    'Parameter,Label,Value,Unit,Baseline,Changed',
  ];
  for (const key of PARAM_KEYS) {
    const value = setup.params[key];
    if (value === null) continue;
    const meta = PARAM_META[key];
    const base = setup.reference.params[key];
    const changed =
      base !== null && Math.abs(value - base) > 10 ** -meta.precision / 2 ? 'yes' : '';
    lines.push(
      [
        key,
        csvCell(meta.label),
        formatParamValue(key, value),
        csvCell(meta.unit),
        base === null ? '' : formatParamValue(key, base),
        changed,
      ].join(','),
    );
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

export function downloadBlob(fileName: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function exportBaseName(setup: SavedSetup): string {
  return `${setupSlug(setup.name)}-${setupSlug(setup.carName)}`;
}
