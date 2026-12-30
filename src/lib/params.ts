import { PARAM_KEYS, type ParamKey, type RawField, type SetupParams } from '../types';

export type ParamSection =
  | 'tyres'
  | 'mechanical'
  | 'dampers'
  | 'aero'
  | 'brakes';

export interface ParamMeta {
  key: ParamKey;
  label: string;
  short: string;
  section: ParamSection;
  unit: string;
  min: number;
  max: number;
  step: number;
  precision: number;
  help: string;
}

export const PARAM_META: Record<ParamKey, ParamMeta> = {
  tirePsiLF: {
    key: 'tirePsiLF',
    label: 'Left front cold pressure',
    short: 'LF pressure',
    section: 'tyres',
    unit: 'psi',
    min: 16,
    max: 36,
    step: 0.1,
    precision: 1,
    help: 'Cold starting pressure. Hot pressures usually rise 2–4 psi in a stint.',
  },
  tirePsiRF: {
    key: 'tirePsiRF',
    label: 'Right front cold pressure',
    short: 'RF pressure',
    section: 'tyres',
    unit: 'psi',
    min: 16,
    max: 36,
    step: 0.1,
    precision: 1,
    help: 'Cold starting pressure. Hot pressures usually rise 2–4 psi in a stint.',
  },
  tirePsiLR: {
    key: 'tirePsiLR',
    label: 'Left rear cold pressure',
    short: 'LR pressure',
    section: 'tyres',
    unit: 'psi',
    min: 16,
    max: 36,
    step: 0.1,
    precision: 1,
    help: 'Cold starting pressure. Hot pressures usually rise 2–4 psi in a stint.',
  },
  tirePsiRR: {
    key: 'tirePsiRR',
    label: 'Right rear cold pressure',
    short: 'RR pressure',
    section: 'tyres',
    unit: 'psi',
    min: 16,
    max: 36,
    step: 0.1,
    precision: 1,
    help: 'Cold starting pressure. Hot pressures usually rise 2–4 psi in a stint.',
  },
  camberLF: {
    key: 'camberLF',
    label: 'Left front camber',
    short: 'LF camber',
    section: 'tyres',
    unit: '°',
    min: -10,
    max: 0,
    step: 0.1,
    precision: 1,
    help: 'Negative camber leans the top of the tire inward. More negative adds cornering grip up to a point.',
  },
  camberRF: {
    key: 'camberRF',
    label: 'Right front camber',
    short: 'RF camber',
    section: 'tyres',
    unit: '°',
    min: -10,
    max: 0,
    step: 0.1,
    precision: 1,
    help: 'Negative camber leans the top of the tire inward. More negative adds cornering grip up to a point.',
  },
  camberLR: {
    key: 'camberLR',
    label: 'Left rear camber',
    short: 'LR camber',
    section: 'tyres',
    unit: '°',
    min: -10,
    max: 0,
    step: 0.1,
    precision: 1,
    help: 'More negative rear camber adds rear grip at the apex, but can hurt straight-line traction.',
  },
  camberRR: {
    key: 'camberRR',
    label: 'Right rear camber',
    short: 'RR camber',
    section: 'tyres',
    unit: '°',
    min: -10,
    max: 0,
    step: 0.1,
    precision: 1,
    help: 'More negative rear camber adds rear grip at the apex, but can hurt straight-line traction.',
  },
  toeFront: {
    key: 'toeFront',
    label: 'Front toe',
    short: 'Front toe',
    section: 'tyres',
    unit: '°',
    min: -0.8,
    max: 0.8,
    step: 0.04,
    precision: 2,
    help: 'Positive is toe-in, negative is toe-out. Toe-out sharpens turn-in; toe-in calms the front.',
  },
  toeRear: {
    key: 'toeRear',
    label: 'Rear toe',
    short: 'Rear toe',
    section: 'tyres',
    unit: '°',
    min: -0.4,
    max: 1,
    step: 0.04,
    precision: 2,
    help: 'Positive is toe-in, negative is toe-out. More rear toe-in settles the rear.',
  },
  arbFront: {
    key: 'arbFront',
    label: 'Front anti-roll bar',
    short: 'Front ARB',
    section: 'mechanical',
    unit: 'setting',
    min: 0,
    max: 12,
    step: 1,
    precision: 0,
    help: 'Higher is stiffer. A stiffer front bar adds understeer. Available settings vary by car.',
  },
  arbRear: {
    key: 'arbRear',
    label: 'Rear anti-roll bar',
    short: 'Rear ARB',
    section: 'mechanical',
    unit: 'setting',
    min: 0,
    max: 12,
    step: 1,
    precision: 0,
    help: 'Higher is stiffer. A stiffer rear bar adds oversteer. Available settings vary by car.',
  },
  springFront: {
    key: 'springFront',
    label: 'Front spring rate',
    short: 'Front springs',
    section: 'mechanical',
    unit: 'N/mm',
    min: 50,
    max: 900,
    step: 10,
    precision: 0,
    help: 'Higher is stiffer. Spring changes can move ride height, so re-check perches in the garage.',
  },
  springRear: {
    key: 'springRear',
    label: 'Rear spring rate',
    short: 'Rear springs',
    section: 'mechanical',
    unit: 'N/mm',
    min: 50,
    max: 900,
    step: 10,
    precision: 0,
    help: 'Higher is stiffer. Spring changes can move ride height, so re-check perches in the garage.',
  },
  bumpFront: {
    key: 'bumpFront',
    label: 'Front bump (compression)',
    short: 'Front bump',
    section: 'dampers',
    unit: 'clicks',
    min: 0,
    max: 10,
    step: 1,
    precision: 0,
    help: 'Low-speed compression damping. Higher is firmer. Softer absorbs kerbs better.',
  },
  bumpRear: {
    key: 'bumpRear',
    label: 'Rear bump (compression)',
    short: 'Rear bump',
    section: 'dampers',
    unit: 'clicks',
    min: 0,
    max: 10,
    step: 1,
    precision: 0,
    help: 'Low-speed compression damping. Higher is firmer. Softer helps rear traction over bumps.',
  },
  reboundFront: {
    key: 'reboundFront',
    label: 'Front rebound',
    short: 'Front rebound',
    section: 'dampers',
    unit: 'clicks',
    min: 0,
    max: 10,
    step: 1,
    precision: 0,
    help: 'Low-speed rebound damping. Higher is firmer and slows how fast the suspension extends.',
  },
  reboundRear: {
    key: 'reboundRear',
    label: 'Rear rebound',
    short: 'Rear rebound',
    section: 'dampers',
    unit: 'clicks',
    min: 0,
    max: 10,
    step: 1,
    precision: 0,
    help: 'Low-speed rebound damping. Higher is firmer and slows how fast the suspension extends.',
  },
  rearWing: {
    key: 'rearWing',
    label: 'Rear wing',
    short: 'Rear wing',
    section: 'aero',
    unit: 'setting',
    min: 0,
    max: 16,
    step: 0.2,
    precision: 1,
    help: 'Higher adds rear downforce: more stability at speed, less rotation, more drag.',
  },
  rideHeightFront: {
    key: 'rideHeightFront',
    label: 'Front ride height',
    short: 'Front ride height',
    section: 'aero',
    unit: 'mm',
    min: 20,
    max: 200,
    step: 0.5,
    precision: 1,
    help: 'Target ride height saved in the file. Confirm the real value in the iRacing garage after edits.',
  },
  rideHeightRear: {
    key: 'rideHeightRear',
    label: 'Rear ride height',
    short: 'Rear ride height',
    section: 'aero',
    unit: 'mm',
    min: 20,
    max: 200,
    step: 0.5,
    precision: 1,
    help: 'Target ride height saved in the file. Confirm the real value in the iRacing garage after edits.',
  },
  brakeBias: {
    key: 'brakeBias',
    label: 'Brake bias',
    short: 'Brake bias',
    section: 'brakes',
    unit: '%',
    min: 38,
    max: 70,
    step: 0.5,
    precision: 1,
    help: 'Higher sends more brake torque to the front. Moving bias rearward helps rotation on entry.',
  },
  fuelKg: {
    key: 'fuelKg',
    label: 'Fuel load',
    short: 'Fuel',
    section: 'brakes',
    unit: 'kg',
    min: 0,
    max: 200,
    step: 0.5,
    precision: 1,
    help: 'Fuel mass saved in the setup file. A big fuel change shifts weight and ride height.',
  },
  diffPreload: {
    key: 'diffPreload',
    label: 'Differential preload',
    short: 'Diff preload',
    section: 'brakes',
    unit: 'Nm',
    min: 0,
    max: 300,
    step: 5,
    precision: 0,
    help: 'More preload adds stability on entry and can add understeer in slow corners.',
  },
  driveRamp: {
    key: 'driveRamp',
    label: 'Diff drive ramp',
    short: 'Drive ramp',
    section: 'brakes',
    unit: '°',
    min: 0,
    max: 90,
    step: 5,
    precision: 0,
    help: 'How hard the diff locks under power. More locking can add exit understeer.',
  },
  coastRamp: {
    key: 'coastRamp',
    label: 'Diff coast ramp',
    short: 'Coast ramp',
    section: 'brakes',
    unit: '°',
    min: 0,
    max: 90,
    step: 5,
    precision: 0,
    help: 'How hard the diff locks off throttle. More locking adds stability on entry.',
  },
};

export const SECTION_LABELS: Record<ParamSection, string> = {
  tyres: 'Tyres & alignment',
  mechanical: 'Mechanical balance',
  dampers: 'Dampers',
  aero: 'Aero & ride height',
  brakes: 'Brakes, fuel & driveline',
};

const RAW_PRESSURE: Record<string, string> = {
  tirePsiLF: 'lfTireColdPressPa',
  tirePsiRF: 'rfTireColdPressPa',
  tirePsiLR: 'lrTireColdPressPa',
  tirePsiRR: 'rrTireColdPressPa',
};

const RAW_CAMBER: Record<string, string> = {
  camberLF: 'lfhubDroll',
  camberRF: 'rfhubDroll',
  camberLR: 'lrhubDroll',
  camberRR: 'rrhubDroll',
};

const PA_PER_PSI = 6894.757293168;
const RAD_TO_DEG = 180 / Math.PI;
const DEG_TO_RAD = Math.PI / 180;

function round6(value: number): number {
  const r = Math.round(value * 1e6) / 1e6;
  return Object.is(r, -0) ? 0 : r;
}

function rawNumber(raw: RawField[], names: string | string[]): number | undefined {
  const list = Array.isArray(names) ? names : [names];
  for (const name of list) {
    const hit = raw.find((field) => field.name === name);
    if (hit) return hit.value;
  }
  return undefined;
}

function avgRaw(raw: RawField[], names: string[]): number | null {
  const hits = raw.filter((field) => names.includes(field.name));
  if (!hits.length) return null;
  return hits.reduce((sum, field) => sum + field.value, 0) / hits.length;
}

function toRad(value: number): number {
  return round6(value * DEG_TO_RAD);
}

export function deriveParams(raw: RawField[]): SetupParams {
  const params = {} as SetupParams;

  for (const key of PARAM_KEYS) {
    params[key] = null;
  }

  for (const key of Object.keys(RAW_PRESSURE) as ParamKey[]) {
    const value = rawNumber(raw, RAW_PRESSURE[key]);
    params[key] = value === undefined ? null : value / PA_PER_PSI;
  }

  for (const key of Object.keys(RAW_CAMBER) as ParamKey[]) {
    const value = rawNumber(raw, RAW_CAMBER[key]);
    params[key] = value === undefined ? null : -Math.abs(value);
  }

  const frontToe = rawNumber(raw, 'fToeIn');
  params.toeFront = frontToe === undefined ? null : frontToe * RAD_TO_DEG;

  const rearToeValues = ['lrToeIn', 'rrToeIn']
    .map((name) => rawNumber(raw, name))
    .filter((value): value is number => value !== undefined);
  params.toeRear = rearToeValues.length
    ? (rearToeValues.reduce((sum, value) => sum + value, 0) / rearToeValues.length) * RAD_TO_DEG
    : null;

  const springFront = avgRaw(raw, ['lfSpringRateNpm', 'rfSpringRateNpm']);
  const springRear = avgRaw(raw, ['lrSpringRateNpm', 'rrSpringRateNpm']);
  params.springFront = springFront === null ? null : springFront / 1000;
  params.springRear = springRear === null ? null : springRear / 1000;

  const arbFront = rawNumber(raw, ['fBarSetting', 'fArbSetting']);
  const arbRear = rawNumber(raw, ['rBarSetting', 'rArbSetting']);
  params.arbFront = arbFront ?? null;
  params.arbRear = arbRear ?? null;

  params.bumpFront = avgRaw(raw, ['lfLowSpeedCompDampSetting', 'rfLowSpeedCompDampSetting']);
  params.bumpRear = avgRaw(raw, ['lrLowSpeedCompDampSetting', 'rrLowSpeedCompDampSetting']);
  params.reboundFront = avgRaw(raw, ['lfLowSpeedRbdDampSetting', 'rfLowSpeedRbdDampSetting']);
  params.reboundRear = avgRaw(raw, ['lrLowSpeedRbdDampSetting', 'rrLowSpeedRbdDampSetting']);

  const rideFront = rawNumber(raw, ['targetFRHm', 'frontTargetRideHeight']);
  const rideRear = rawNumber(raw, ['targetRRHm', 'rearTargetRideHeight']);
  params.rideHeightFront = rideFront === undefined ? null : rideFront * 1000;
  params.rideHeightRear = rideRear === undefined ? null : rideRear * 1000;

  params.rearWing = rawNumber(raw, 'rWingSetting') ?? null;
  params.brakeBias = rawNumber(raw, 'fBrakeBarBias') ?? null;
  params.fuelKg = rawNumber(raw, 'fuelFillToKg') ?? null;
  params.diffPreload = rawNumber(raw, ['preLoadDiff', 'diffPreload', 'rDiffPreload']) ?? null;
  params.driveRamp = rawNumber(raw, 'driveRampAngle') ?? null;
  params.coastRamp = rawNumber(raw, 'coastRampAngle') ?? null;

  return params;
}

function setFields(raw: RawField[], names: string[], value: number): boolean {
  let changed = false;
  const rounded = round6(value);
  for (const field of raw) {
    if (names.includes(field.name)) {
      field.value = rounded;
      changed = true;
    }
  }
  return changed;
}

/**
 * Write every mapped canonical value back to the raw STO fields.
 * Fields that do not exist in the file are left alone.
 */
export function writeParamsToRaw(
  rawFields: RawField[],
  params: Partial<SetupParams>,
): RawField[] {
  const raw = rawFields.map((field) => ({ ...field }));

  for (const key of PARAM_KEYS) {
    const value = params[key];
    if (value === null || value === undefined || !Number.isFinite(value)) continue;

    if (key in RAW_PRESSURE) {
      setFields(raw, [RAW_PRESSURE[key]], value * PA_PER_PSI);
      continue;
    }

    if (key in RAW_CAMBER) {
      const rawValue = key.endsWith('LF') || key.endsWith('LR') ? Math.abs(value) : -Math.abs(value);
      setFields(raw, [RAW_CAMBER[key]], rawValue);
      continue;
    }

    switch (key) {
      case 'toeFront':
        setFields(raw, ['fToeIn'], toRad(value));
        break;
      case 'toeRear':
        setFields(raw, ['lrToeIn', 'rrToeIn'], toRad(value));
        break;
      case 'springFront':
        setFields(raw, ['lfSpringRateNpm', 'rfSpringRateNpm'], value * 1000);
        break;
      case 'springRear':
        setFields(raw, ['lrSpringRateNpm', 'rrSpringRateNpm'], value * 1000);
        break;
      case 'arbFront':
        setFields(raw, ['fBarSetting', 'fArbSetting'], value);
        break;
      case 'arbRear':
        setFields(raw, ['rBarSetting', 'rArbSetting'], value);
        break;
      case 'bumpFront':
        setFields(raw, ['lfLowSpeedCompDampSetting', 'rfLowSpeedCompDampSetting'], value);
        break;
      case 'bumpRear':
        setFields(raw, ['lrLowSpeedCompDampSetting', 'rrLowSpeedCompDampSetting'], value);
        break;
      case 'reboundFront':
        setFields(raw, ['lfLowSpeedRbdDampSetting', 'rfLowSpeedRbdDampSetting'], value);
        break;
      case 'reboundRear':
        setFields(raw, ['lrLowSpeedRbdDampSetting', 'rrLowSpeedRbdDampSetting'], value);
        break;
      case 'rearWing':
        setFields(raw, ['rWingSetting'], value);
        break;
      case 'rideHeightFront':
        setFields(raw, ['targetFRHm', 'frontTargetRideHeight'], value / 1000);
        break;
      case 'rideHeightRear':
        setFields(raw, ['targetRRHm', 'rearTargetRideHeight'], value / 1000);
        break;
      case 'brakeBias':
        setFields(raw, ['fBrakeBarBias'], value);
        break;
      case 'fuelKg':
        setFields(raw, ['fuelFillToKg'], value);
        break;
      case 'diffPreload':
        setFields(raw, ['preLoadDiff', 'diffPreload', 'rDiffPreload'], value);
        break;
      case 'driveRamp':
        setFields(raw, ['driveRampAngle'], value);
        break;
      case 'coastRamp':
        setFields(raw, ['coastRampAngle'], value);
        break;
      default:
        break;
    }
  }

  return raw;
}

function roundTo(value: number, precision: number): number {
  const factor = 10 ** precision;
  const r = Math.round((value + Number.EPSILON) * factor) / factor;
  return Object.is(r, -0) ? 0 : r;
}

export interface ParamLimits {
  min: number;
  max: number;
}

/**
 * Garage limits differ by car. These limits keep edits sensible and stretch
 * around the baseline for settings whose true range differs by model.
 */
export function getParamLimits(key: ParamKey, baseline?: number | null): ParamLimits {
  const base = baseline ?? PARAM_META[key].min;
  switch (key) {
    case 'arbFront':
    case 'arbRear':
      // Most GT3 cars top out around 10. Do not suggest going beyond a baseline that is already higher.
      return { min: 0, max: Math.max(10, Math.ceil(base)) };
    case 'bumpFront':
    case 'bumpRear':
    case 'reboundFront':
    case 'reboundRear':
      return { min: Math.min(0, Math.floor(base) - 4), max: Math.max(10, Math.ceil(base) + 4) };
    case 'rearWing':
      return { min: 0, max: Math.max(10, Math.ceil(base)) };
    case 'camberLF':
    case 'camberRF':
    case 'camberLR':
    case 'camberRR':
      return { min: -10, max: base > 0 ? 2 : 0 };
    case 'springFront':
    case 'springRear':
      return { min: 30, max: Math.max(900, Math.ceil(base) + 200) };
    default:
      return { min: PARAM_META[key].min, max: PARAM_META[key].max };
  }
}

export function clampParam(
  key: ParamKey,
  value: number,
  baseline?: number | null,
): number {
  if (!Number.isFinite(value)) return baseline ?? 0;
  const limits = getParamLimits(key, baseline);
  const clamped = Math.min(limits.max, Math.max(limits.min, value));
  return roundTo(clamped, PARAM_META[key].precision);
}

export function roundParam(key: ParamKey, value: number): number {
  return roundTo(value, PARAM_META[key].precision);
}

export function formatParamValue(key: ParamKey, value: number): string {
  const meta = PARAM_META[key];
  const fixed = value.toFixed(meta.precision);
  return Object.is(Number(fixed), -0) ? (0).toFixed(meta.precision) : fixed;
}

export function formatParamWithUnit(key: ParamKey, value: number, withUnit = true): string {
  const meta = PARAM_META[key];
  const text = formatParamValue(key, value);
  if (!withUnit) return text;
  return meta.unit === '%' ? `${text}%` : `${text} ${meta.unit}`;
}

export function formatSignedParam(key: ParamKey, delta: number, withUnit = true): string {
  const meta = PARAM_META[key];
  const sign = delta > 0 ? '+' : delta < 0 ? '−' : '±';
  const text = Math.abs(delta).toFixed(meta.precision);
  if (!withUnit) return `${sign}${text}`;
  return meta.unit === '%' ? `${sign}${text}%` : `${sign}${text} ${meta.unit}`;
}

export function isAxleParam(key: ParamKey): boolean {
  return !key.endsWith('LF') && !key.endsWith('RF') && !key.endsWith('LR') && !key.endsWith('RR');
}

export const CORNER_KEYS = {
  pressure: ['tirePsiLF', 'tirePsiRF', 'tirePsiLR', 'tirePsiRR'] as ParamKey[],
  camber: ['camberLF', 'camberRF', 'camberLR', 'camberRR'] as ParamKey[],
};

/** Raw STO field names that have a direct control in the Setup Lab. */
export const MAPPED_RAW_NAMES = new Set<string>([
  ...Object.values(RAW_PRESSURE),
  ...Object.values(RAW_CAMBER),
  'fToeIn',
  'lrToeIn',
  'rrToeIn',
  'lfSpringRateNpm',
  'rfSpringRateNpm',
  'lrSpringRateNpm',
  'rrSpringRateNpm',
  'fBarSetting',
  'rBarSetting',
  'fArbSetting',
  'rArbSetting',
  'lfLowSpeedCompDampSetting',
  'rfLowSpeedCompDampSetting',
  'lrLowSpeedCompDampSetting',
  'rrLowSpeedCompDampSetting',
  'lfLowSpeedRbdDampSetting',
  'rfLowSpeedRbdDampSetting',
  'lrLowSpeedRbdDampSetting',
  'rrLowSpeedRbdDampSetting',
  'targetFRHm',
  'targetRRHm',
  'frontTargetRideHeight',
  'rearTargetRideHeight',
  'rWingSetting',
  'fBrakeBarBias',
  'fuelFillToKg',
  'preLoadDiff',
  'diffPreload',
  'rDiffPreload',
  'driveRampAngle',
  'coastRampAngle',
]);

const RAW_FIELD_TO_PARAM: Record<string, ParamKey> = {
  lfTireColdPressPa: 'tirePsiLF',
  rfTireColdPressPa: 'tirePsiRF',
  lrTireColdPressPa: 'tirePsiLR',
  rrTireColdPressPa: 'tirePsiRR',
  lfhubDroll: 'camberLF',
  rfhubDroll: 'camberRF',
  lrhubDroll: 'camberLR',
  rrhubDroll: 'camberRR',
  fToeIn: 'toeFront',
  lrToeIn: 'toeRear',
  rrToeIn: 'toeRear',
  lfSpringRateNpm: 'springFront',
  rfSpringRateNpm: 'springFront',
  lrSpringRateNpm: 'springRear',
  rrSpringRateNpm: 'springRear',
  fBarSetting: 'arbFront',
  fArbSetting: 'arbFront',
  rBarSetting: 'arbRear',
  rArbSetting: 'arbRear',
  lfLowSpeedCompDampSetting: 'bumpFront',
  rfLowSpeedCompDampSetting: 'bumpFront',
  lrLowSpeedCompDampSetting: 'bumpRear',
  rrLowSpeedCompDampSetting: 'bumpRear',
  lfLowSpeedRbdDampSetting: 'reboundFront',
  rfLowSpeedRbdDampSetting: 'reboundFront',
  lrLowSpeedRbdDampSetting: 'reboundRear',
  rrLowSpeedRbdDampSetting: 'reboundRear',
  targetFRHm: 'rideHeightFront',
  frontTargetRideHeight: 'rideHeightFront',
  targetRRHm: 'rideHeightRear',
  rearTargetRideHeight: 'rideHeightRear',
  rWingSetting: 'rearWing',
  fBrakeBarBias: 'brakeBias',
  fuelFillToKg: 'fuelKg',
  preLoadDiff: 'diffPreload',
  diffPreload: 'diffPreload',
  rDiffPreload: 'diffPreload',
  driveRampAngle: 'driveRamp',
  coastRampAngle: 'coastRamp',
};

export function paramKeyForRawName(name: string): ParamKey | null {
  return RAW_FIELD_TO_PARAM[name] ?? null;
}

export function mappedLabelForRawName(name: string): string | null {
  const key = paramKeyForRawName(name);
  return key ? PARAM_META[key].short : null;
}
