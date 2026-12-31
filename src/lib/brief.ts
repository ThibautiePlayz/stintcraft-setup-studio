import {
  PARAM_KEYS,
  type DownforceNeed,
  type ParamKey,
  type ParamLimit,
  type SavedSetup,
  type SessionBrief,
} from '../types';
import {
  PARAM_META,
  formatParamValue,
  formatParamWithUnit,
  getParamLimits,
  roundParam,
  type ParamLimits,
} from './params';
import { CURRENT_SEASON, seasonLimitsFor, type SeasonCar } from './seasonLimits';

export const DEFAULT_BRIEF: SessionBrief = {
  purpose: '',
  season: '',
  bopNote: '',
  weatherNote: '',
  downforce: 'auto',
  limits: {},
};

export const DOWNFORCE_LABELS: Record<DownforceNeed, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

function cleanText(value: unknown, max: number): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function cleanLimit(key: ParamKey, value: unknown): ParamLimit | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as { min?: unknown; max?: unknown };
  const read = (input: unknown): number | null => {
    if (input === null || input === undefined || input === '') return null;
    const parsed = typeof input === 'number' ? input : Number(input);
    if (!Number.isFinite(parsed)) return null;
    return roundParam(key, parsed);
  };
  const min = read(raw.min);
  const max = read(raw.max);
  if (min === null && max === null) return null;
  if (min !== null && max !== null && min > max) return { min: max, max: min };
  return { min, max };
}

export function normalizeBrief(value: unknown): SessionBrief {
  if (!value || typeof value !== 'object') return { ...DEFAULT_BRIEF, limits: {} };
  const raw = value as Partial<SessionBrief> & { limits?: Record<string, unknown> };
  const limits: Partial<Record<ParamKey, ParamLimit>> = {};
  if (raw.limits && typeof raw.limits === 'object') {
    for (const key of PARAM_KEYS) {
      const limit = cleanLimit(key, (raw.limits as Record<string, unknown>)[key]);
      if (limit) limits[key] = limit;
    }
  }
  return {
    purpose: cleanText(raw.purpose, 80),
    season: cleanText(raw.season, 60),
    bopNote: cleanText(raw.bopNote, 240),
    weatherNote: cleanText(raw.weatherNote, 240),
    downforce:
      raw.downforce === 'low' || raw.downforce === 'medium' || raw.downforce === 'high'
        ? raw.downforce
        : 'auto',
    limits,
  };
}

function normalizeTrackName(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

interface TrackDownforce {
  level: DownforceNeed;
  label: string;
  keys: string[];
}

/**
 * Downforce guidance per track, from the notes in the sample GT3 setups and common
 * iRacing series practice. A track not listed starts at high downforce.
 */
const TRACK_DOWNFORCE: TrackDownforce[] = [
  {
    level: 'low',
    label: 'Low/Medium',
    keys: ['daytona'],
  },
  {
    level: 'high',
    label: 'High/Medium',
    keys: [
      'interlagos',
      'josecarlospace',
      'magnycours',
      'fuji',
      'mountpanorama',
      'bathurst',
      'roadamerica',
      'silverstone',
      'vir',
      'virginiainternational',
      'watkinsglen',
      'cota',
      'circuitoftheamericas',
      'imola',
    ],
  },
  {
    level: 'high',
    label: 'High',
    keys: [
      'barber',
      'brandshatch',
      'catalunya',
      'barcelona',
      'detroit',
      'belleglise',
      'hungaroring',
      'limerock',
      'longbeach',
      'oschersleben',
      'nurburgring',
      'nordschleife',
      'okayama',
      'rudskogen',
      'sebring',
      'sonoma',
      'infineon',
      'summitpoint',
      'lagunaseca',
      'roadatlanta',
      'suzuka',
      'zandvoort',
      'misano',
      'kyalami',
      'mosport',
      'canadiantire',
      'midohio',
      'portland',
      'donington',
      'oultonpark',
      'snetterton',
      'cadwell',
    ],
  },
  {
    level: 'medium',
    label: 'Medium',
    keys: ['spa', 'monza', 'lemans', 'sarthe', 'indianapolis', 'brickyard'],
  },
];

export interface DownforceInfo {
  level: DownforceNeed;
  label: string;
  source: 'auto' | 'set';
}

/** Suggest a downforce need from the track name. */
export function inferDownforce(track: string): { level: DownforceNeed; label: string } {
  const name = normalizeTrackName(track);
  if (name) {
    for (const entry of TRACK_DOWNFORCE) {
      if (entry.keys.some((key) => name.includes(key))) return { level: entry.level, label: entry.label };
    }
  }
  return { level: 'high', label: name ? 'High (start point)' : 'High' };
}

export function resolveDownforce(brief: SessionBrief | undefined | null, track: string): DownforceInfo {
  const clean = normalizeBrief(brief);
  if (clean.downforce !== 'auto') {
    return { level: clean.downforce, label: DOWNFORCE_LABELS[clean.downforce], source: 'set' };
  }
  const inferred = inferDownforce(track);
  return { level: inferred.level, label: inferred.label, source: 'auto' };
}

export function getBriefLimit(brief: SessionBrief | undefined | null, key: ParamKey): ParamLimit | null {
  return brief?.limits?.[key] ?? null;
}

function narrowLimits(base: ParamLimits, extra: ParamLimit | undefined | null): ParamLimits {
  if (!extra) return base;
  const min = extra.min !== null && extra.min !== undefined ? Math.max(base.min, extra.min) : base.min;
  const max = extra.max !== null && extra.max !== undefined ? Math.min(base.max, extra.max) : base.max;
  if (min > max) return base;
  return { min, max };
}

/**
 * Garage limits narrowed by the built-in current-season limits for the car and
 * by the season/BOP limits saved in the brief. A blank brief limit means no
 * extra limit for that control. Pass the setup (or its car details) so the
 * built-in limits apply.
 */
export function getEffectiveLimits(
  key: ParamKey,
  baseline?: number | null,
  brief?: SessionBrief | null,
  car?: SeasonCar | null,
): ParamLimits {
  let limits = getParamLimits(key, baseline);
  limits = narrowLimits(limits, seasonLimitsFor(car)?.limits[key]);
  limits = narrowLimits(limits, brief?.limits?.[key]);
  return limits;
}

/** Effective limits for a setup: garage range, current-season limits and brief limits. */
export function getSetupLimits(setup: SavedSetup, key: ParamKey): ParamLimits {
  return getEffectiveLimits(key, setup.reference?.params?.[key] ?? null, setup.brief, setup);
}

export function activeSeasonLimits(car?: SeasonCar | null): ActiveBriefLimit[] {
  const season = seasonLimitsFor(car);
  if (!season) return [];
  const out: ActiveBriefLimit[] = [];
  for (const key of PARAM_KEYS) {
    const limit = season.limits[key];
    if (!limit) continue;
    out.push({ key, short: PARAM_META[key].short, text: formatBriefLimitText(key, limit) });
  }
  return out;
}

export function seasonSummaryText(car?: SeasonCar | null): string {
  const season = seasonLimitsFor(car);
  if (!season) return '';
  const limits = activeSeasonLimits(car);
  return `${season.season} · ${season.carClass} built-in limits: ${limits
    .map((item) => briefLimitChipText(item))
    .join('; ')}.`;
}

export function currentSeasonLabel(): string {
  return CURRENT_SEASON.label;
}

export function formatBriefLimitText(key: ParamKey, limit: ParamLimit): string {
  const hasMin = limit.min !== null && limit.min !== undefined;
  const hasMax = limit.max !== null && limit.max !== undefined;
  if (hasMin && hasMax) {
    return `${formatParamValue(key, limit.min as number)}–${formatParamWithUnit(key, limit.max as number)}`;
  }
  if (hasMin) return `min ${formatParamWithUnit(key, limit.min as number)}`;
  return `max ${formatParamWithUnit(key, limit.max as number)}`;
}

export interface ActiveBriefLimit {
  key: ParamKey;
  short: string;
  text: string;
}

export function activeBriefLimits(brief: SessionBrief | undefined | null): ActiveBriefLimit[] {
  const clean = normalizeBrief(brief);
  const out: ActiveBriefLimit[] = [];
  for (const key of PARAM_KEYS) {
    const limit = clean.limits[key];
    if (!limit) continue;
    out.push({ key, short: PARAM_META[key].short, text: formatBriefLimitText(key, limit) });
  }
  return out;
}

export function briefLimitChipText(item: ActiveBriefLimit): string {
  return `${item.short} ${item.text}`;
}

/** Extra CSV header lines for the session brief. */
export function briefingCsvLines(setup: SavedSetup): string[] {
  const brief = normalizeBrief(setup.brief);
  const downforce = resolveDownforce(brief, setup.track);
  const lines = [
    `Purpose,${csvSafe(brief.purpose || '—')}`,
    `Downforce need,${csvSafe(`${downforce.label} (${downforce.source === 'auto' ? 'auto from track' : 'set in brief'})`)}`,
    `Season,${csvSafe(brief.season || '—')}`,
    `BOP,${csvSafe(brief.bopNote || '—')}`,
    `Weather note,${csvSafe(brief.weatherNote || '—')}`,
  ];
  const limits = activeBriefLimits(brief);
  lines.push(`Season/BOP limits,${csvSafe(limits.length ? limits.map((item) => briefLimitChipText(item)).join('; ') : 'none set')}`);
  const seasonLimits = activeSeasonLimits(setup);
  if (seasonLimits.length) {
    lines.push(`Built-in season limits,${csvSafe(seasonLimits.map((item) => briefLimitChipText(item)).join('; '))}`);
  }
  return lines;
}

function csvSafe(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

