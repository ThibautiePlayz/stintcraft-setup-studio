export type ThemeMode = 'light' | 'dark';
export type AccentId = 'aqua' | 'lime' | 'violet' | 'rose' | 'ember' | 'coral' | 'mint' | 'sky';
export type Density = 'comfortable' | 'compact';
export type DisplayFont = 'paddock' | 'clean';
export type MotionPref = 'full' | 'reduced';
export type UnitsMode = 'metric' | 'imperial';

export interface OverviewSections {
  showQuickFix: boolean;
  showStats: boolean;
  showTools: boolean;
  showGarage: boolean;
  showNotes: boolean;
}

export interface AppPrefs {
  theme: ThemeMode;
  accent: AccentId;
  density: Density;
  display: DisplayFont;
  motion: MotionPref;
  units: UnitsMode;
  metric: boolean;
  driverName: string;
  teamName: string;
  overview: OverviewSections;
}

export interface AccentDef {
  id: AccentId;
  label: string;
  color: string;
  deep: string;
  rgb: string;
}

export const ACCENTS: AccentDef[] = [
  { id: 'aqua', label: 'Aqua', color: '#6fe7e0', deep: '#3fcfc7', rgb: '111, 231, 224' },
  { id: 'lime', label: 'Lime', color: '#d8ff3e', deep: '#b4d929', rgb: '216, 255, 62' },
  { id: 'violet', label: 'Violet', color: '#b8a1ff', deep: '#9a7ef2', rgb: '184, 161, 255' },
  { id: 'rose', label: 'Rose', color: '#ff9bb5', deep: '#ee7a98', rgb: '255, 155, 181' },
  { id: 'ember', label: 'Ember', color: '#ffb84d', deep: '#e59d2e', rgb: '255, 184, 77' },
  { id: 'coral', label: 'Coral', color: '#ff9a7a', deep: '#e97b5b', rgb: '255, 154, 122' },
  { id: 'mint', label: 'Mint', color: '#8fe0aa', deep: '#69c388', rgb: '143, 224, 170' },
  { id: 'sky', label: 'Sky', color: '#93c9ff', deep: '#6ca9e6', rgb: '147, 201, 255' },
];

export const DEFAULT_PREFS: AppPrefs = {
  theme: 'light',
  accent: 'aqua',
  density: 'comfortable',
  display: 'paddock',
  motion: 'full',
  units: 'metric',
  metric: true,
  driverName: '',
  teamName: '',
  overview: {
    showQuickFix: true,
    showStats: true,
    showTools: true,
    showGarage: true,
    showNotes: true,
  },
};

export const OVERVIEW_SECTION_DEFS: {
  key: keyof OverviewSections;
  label: string;
  desc: string;
}[] = [
  { key: 'showQuickFix', label: 'Quick Fix box', desc: 'Type a problem and get a setup change straight from Overview.' },
  { key: 'showStats', label: 'Garage stats', desc: 'Setups, tuned cars, open plans and tyre sheets.' },
  { key: 'showTools', label: 'Workbench cards', desc: 'The main tools and what each one does.' },
  { key: 'showGarage', label: 'Saved setups', desc: 'Your setup library with import and quick actions.' },
  { key: 'showNotes', label: 'Active setup notes', desc: 'The notes file for the setup in the pit.' },
];

const PREFS_KEY = 'stintcraft.prefs.v1';
const LEGACY_PREFS_KEY = 'pitwall.prefs.v1';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function cleanName(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, 24) : '';
}

export function isDefaultPrefs(prefs: AppPrefs): boolean {
  return (
    prefs.theme === DEFAULT_PREFS.theme &&
    prefs.accent === DEFAULT_PREFS.accent &&
    prefs.density === DEFAULT_PREFS.density &&
    prefs.display === DEFAULT_PREFS.display &&
    prefs.motion === DEFAULT_PREFS.motion &&
    prefs.units === DEFAULT_PREFS.units &&
    prefs.metric === DEFAULT_PREFS.metric &&
    prefs.driverName === DEFAULT_PREFS.driverName &&
    prefs.teamName === DEFAULT_PREFS.teamName &&
    (Object.keys(DEFAULT_PREFS.overview) as (keyof OverviewSections)[]).every(
      (key) => prefs.overview[key] === DEFAULT_PREFS.overview[key],
    )
  );
}

export function loadPrefs(): AppPrefs {
  if (typeof window === 'undefined') return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_KEY) ?? window.localStorage.getItem(LEGACY_PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return DEFAULT_PREFS;
    const theme: ThemeMode = parsed.theme === 'dark' ? 'dark' : 'light';
    const accent: AccentId = ACCENTS.some((item) => item.id === parsed.accent)
      ? (parsed.accent as AccentId)
      : DEFAULT_PREFS.accent;
    const density: Density = parsed.density === 'compact' ? 'compact' : 'comfortable';
    const display: DisplayFont = parsed.display === 'clean' ? 'clean' : 'paddock';
    const motion: MotionPref = parsed.motion === 'reduced' ? 'reduced' : 'full';
    const imperial =
      parsed.units === 'imperial' ||
      parsed.units === 'non-metric' ||
      parsed.units === 'nonmetric' ||
      parsed.unitSystem === 'imperial' ||
      parsed.metric === false ||
      parsed.useMetric === false;
    const units: UnitsMode = imperial ? 'imperial' : 'metric';
    const metric = !imperial;
    const rawOverview = isRecord(parsed.overview) ? parsed.overview : {};
    const overview: OverviewSections = {
      showQuickFix: rawOverview.showQuickFix !== false,
      showStats: rawOverview.showStats !== false,
      showTools: rawOverview.showTools !== false,
      showGarage: rawOverview.showGarage !== false,
      showNotes: rawOverview.showNotes !== false,
    };
    return {
      theme,
      accent,
      density,
      display,
      motion,
      units,
      metric,
      driverName: cleanName(parsed.driverName),
      teamName: cleanName(parsed.teamName),
      overview,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePrefs(prefs: AppPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Preferences stay in memory when storage is blocked.
  }
}

export function applyPrefsToDocument(prefs: AppPrefs): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = prefs.theme;
  root.dataset.accent = prefs.accent;
  root.dataset.density = prefs.density;
  root.dataset.display = prefs.display;
  root.dataset.motion = prefs.motion;
  root.dataset.units = prefs.units;
  root.dataset.metric = String(prefs.metric);
  root.style.colorScheme = prefs.theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', prefs.theme === 'dark' ? '#0f120f' : '#111411');
}

export function isMetricPrefs(prefs: AppPrefs): boolean {
  return prefs.metric && prefs.units === 'metric';
}

export function unitsLabel(prefs: AppPrefs): string {
  return prefs.units === 'metric' ? 'Metric' : 'Imperial (non-metric)';
}
