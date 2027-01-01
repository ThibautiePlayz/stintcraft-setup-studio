import { isLmu } from './game';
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

const IRACING_META: Record<ParamKey, ParamMeta> = {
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

const LMU_META_OVERRIDES: Partial<Record<ParamKey, Partial<ParamMeta>>> = {
  tirePsiLF: { unit: 'kPa', min: 80, max: 250, step: 1, precision: 0, help: 'Cold pressure in kPa from the .svm file. Check hot pressures in the LMU garage.' },
  tirePsiRF: { unit: 'kPa', min: 80, max: 250, step: 1, precision: 0, help: 'Cold pressure in kPa from the .svm file. Check hot pressures in the LMU garage.' },
  tirePsiLR: { unit: 'kPa', min: 80, max: 250, step: 1, precision: 0, help: 'Cold pressure in kPa from the .svm file. Check hot pressures in the LMU garage.' },
  tirePsiRR: { unit: 'kPa', min: 80, max: 250, step: 1, precision: 0, help: 'Cold pressure in kPa from the .svm file. Check hot pressures in the LMU garage.' },
  camberLF: { unit: 'setting', min: 0, max: 80, step: 1, precision: 0, help: 'Camber setting index in the .svm file. Lower is more negative camber. Check degrees in the LMU garage.' },
  camberRF: { unit: 'setting', min: 0, max: 80, step: 1, precision: 0, help: 'Camber setting index in the .svm file. Lower is more negative camber. Check degrees in the LMU garage.' },
  camberLR: { unit: 'setting', min: 0, max: 80, step: 1, precision: 0, help: 'Rear camber setting index in the .svm file. Check degrees in the LMU garage.' },
  camberRR: { unit: 'setting', min: 0, max: 80, step: 1, precision: 0, help: 'Rear camber setting index in the .svm file. Check degrees in the LMU garage.' },
  toeFront: { unit: 'setting', min: 0, max: 40, step: 1, precision: 0, help: 'Front toe setting index in the .svm file. Check degrees in the LMU garage.' },
  toeRear: { unit: 'setting', min: 0, max: 40, step: 1, precision: 0, help: 'Rear toe setting index in the .svm file. Check degrees in the LMU garage.' },
  arbFront: { min: 0, max: 40, step: 1, precision: 0 },
  arbRear: { min: 0, max: 40, step: 1, precision: 0 },
  springFront: { unit: 'setting', min: 0, max: 40, step: 1, precision: 0, help: 'Spring setting index in the .svm file. Check the rate in the LMU garage.' },
  springRear: { unit: 'setting', min: 0, max: 40, step: 1, precision: 0, help: 'Spring setting index in the .svm file. Check the rate in the LMU garage.' },
  bumpFront: { min: 0, max: 60, step: 1, precision: 0 },
  bumpRear: { min: 0, max: 60, step: 1, precision: 0 },
  reboundFront: { min: 0, max: 60, step: 1, precision: 0 },
  reboundRear: { min: 0, max: 60, step: 1, precision: 0 },
  rearWing: { unit: 'setting', min: 0, max: 60, step: 1, precision: 0, help: 'Rear wing setting index in the .svm file. GT3 BoP limits show the allowed range here. Check degrees in the LMU garage.' },
  rideHeightFront: { min: 20, max: 150, step: 1, precision: 1, help: 'Target ride height in mm from the .svm file. Confirm the real value in the LMU garage after edits.' },
  rideHeightRear: { min: 20, max: 150, step: 1, precision: 1, help: 'Target ride height in mm from the .svm file. Confirm the real value in the LMU garage after edits.' },
  brakeBias: { min: 30, max: 70, step: 0.5, precision: 1 },
  fuelKg: { label: 'Fuel setting', short: 'Fuel', unit: 'setting', min: 0, max: 100, step: 1, precision: 0, help: 'Fuel load setting index in the .svm file. Check the liters shown in the LMU garage.' },
  diffPreload: { unit: 'setting', min: 0, max: 30, step: 1, precision: 0, help: 'Differential preload setting index in the .svm file.' },
  driveRamp: { unit: 'setting', min: 0, max: 30, step: 1, precision: 0, help: 'Differential drive (power) ramp setting index in the .svm file.' },
  coastRamp: { unit: 'setting', min: 0, max: 30, step: 1, precision: 0, help: 'Differential coast ramp setting index in the .svm file.' },
};

function buildLmuMeta(): Record<ParamKey, ParamMeta> {
  const out = {} as Record<ParamKey, ParamMeta>;
  for (const key of PARAM_KEYS) {
    out[key] = { ...IRACING_META[key], ...(LMU_META_OVERRIDES[key] ?? {}) };
  }
  return out;
}

const LMU_META = buildLmuMeta();

/** Param meta for the active game. Existing named imports keep working. */
export const PARAM_META: Record<ParamKey, ParamMeta> = new Proxy(IRACING_META, {
  get(target, prop, receiver) {
    const source = isLmu() ? LMU_META : target;
    return Reflect.get(source, prop, receiver);
  },
  ownKeys(target) {
    return Reflect.ownKeys(isLmu() ? LMU_META : target);
  },
  getOwnPropertyDescriptor(target, prop) {
    return Reflect.getOwnPropertyDescriptor(isLmu() ? LMU_META : target, prop);
  },
});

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

// ---- LMU .svm helpers ----

function findLmuField(raw: RawField[], section: string, name: string): RawField | undefined {
  return raw.find((field) => field.section === section && field.name === name);
}

function parsePressureKpa(field: RawField | undefined): number | null {
  if (!field?.display) return null;
  const hit = field.display.match(/(-?\d+(?:\.\d+)?)\s*kPa/i);
  if (!hit) return null;
  const value = Number(hit[1]);
  return Number.isFinite(value) ? value : null;
}

function parseBiasFront(field: RawField | undefined): number | null {
  if (!field?.display) return null;
  const hit = field.display.match(/(-?\d+(?:\.\d+)?)\s*:\s*(-?\d+(?:\.\d+)?)/);
  if (!hit) return null;
  const value = Number(hit[1]);
  return Number.isFinite(value) ? value : null;
}

function parseRideHeightMm(field: RawField | undefined): number | null {
  if (!field?.display) return null;
  const hit = field.display.match(/(-?\d+(?:\.\d+)?)\s*(mm|cm)\b/i);
  if (!hit) return null;
  const value = Number(hit[1]);
  if (!Number.isFinite(value)) return null;
  return /^cm$/i.test(hit[2]) ? value * 10 : value;
}

const LMU_FIELD_TO_PARAM: Record<string, ParamKey> = {
  'FRONTLEFT.PressureSetting': 'tirePsiLF',
  'FRONTRIGHT.PressureSetting': 'tirePsiRF',
  'REARLEFT.PressureSetting': 'tirePsiLR',
  'REARRIGHT.PressureSetting': 'tirePsiRR',
  'FRONTLEFT.CamberSetting': 'camberLF',
  'FRONTRIGHT.CamberSetting': 'camberRF',
  'REARLEFT.CamberSetting': 'camberLR',
  'REARRIGHT.CamberSetting': 'camberRR',
  'SUSPENSION.FrontToeInSetting': 'toeFront',
  'SUSPENSION.RearToeInSetting': 'toeRear',
  'SUSPENSION.FrontAntiSwaySetting': 'arbFront',
  'SUSPENSION.RearAntiSwaySetting': 'arbRear',
  'FRONTLEFT.SpringSetting': 'springFront',
  'FRONTRIGHT.SpringSetting': 'springFront',
  'REARLEFT.SpringSetting': 'springRear',
  'REARRIGHT.SpringSetting': 'springRear',
  'FRONTLEFT.SlowBumpSetting': 'bumpFront',
  'FRONTRIGHT.SlowBumpSetting': 'bumpFront',
  'REARLEFT.SlowBumpSetting': 'bumpRear',
  'REARRIGHT.SlowBumpSetting': 'bumpRear',
  'FRONTLEFT.SlowReboundSetting': 'reboundFront',
  'FRONTRIGHT.SlowReboundSetting': 'reboundFront',
  'REARLEFT.SlowReboundSetting': 'reboundRear',
  'REARRIGHT.SlowReboundSetting': 'reboundRear',
  'REARWING.RWSetting': 'rearWing',
  'FRONTLEFT.RideHeightSetting': 'rideHeightFront',
  'FRONTRIGHT.RideHeightSetting': 'rideHeightFront',
  'REARLEFT.RideHeightSetting': 'rideHeightRear',
  'REARRIGHT.RideHeightSetting': 'rideHeightRear',
  'CONTROLS.RearBrakeSetting': 'brakeBias',
  'GENERAL.FuelSetting': 'fuelKg',
  'DRIVELINE.DiffPreloadSetting': 'diffPreload',
  'DRIVELINE.DiffPowerSetting': 'driveRamp',
  'DRIVELINE.DiffCoastSetting': 'coastRamp',
};

export function lmuParamKey(name: string, section?: string): ParamKey | null {
  if (!section) return null;
  return LMU_FIELD_TO_PARAM[`${section}.${name}`] ?? null;
}

function lmuRawTargets(key: ParamKey): Array<{ section: string; name: string }> {
  const out: Array<{ section: string; name: string }> = [];
  for (const [path, mapped] of Object.entries(LMU_FIELD_TO_PARAM)) {
    if (mapped !== key) continue;
    const [section, name] = path.split('.');
    out.push({ section, name });
  }
  return out;
}

function deriveLmuParams(raw: RawField[]): SetupParams {
  const params = {} as SetupParams;
  for (const key of PARAM_KEYS) params[key] = null;
  const rounded = (key: ParamKey, value: number | null): number | null => {
    if (value === null || !Number.isFinite(value)) return null;
    const precision = LMU_META[key].precision;
    const factor = 10 ** precision;
    const r = Math.round((value + Number.EPSILON) * factor) / factor;
    return Object.is(r, -0) ? 0 : r;
  };

  for (const key of ['tirePsiLF', 'tirePsiRF', 'tirePsiLR', 'tirePsiRR'] as ParamKey[]) {
    const target = lmuRawTargets(key)[0];
    const field = findLmuField(raw, target.section, target.name);
    if (!field) continue;
    const fromDisplay = parsePressureKpa(field);
    params[key] = rounded(key, fromDisplay ?? 136 + field.value);
  }

  const camberSections: Record<string, string> = {
    camberLF: 'FRONTLEFT',
    camberRF: 'FRONTRIGHT',
    camberLR: 'REARLEFT',
    camberRR: 'REARRIGHT',
  };
  for (const [key, section] of Object.entries(camberSections)) {
    const field = findLmuField(raw, section, 'CamberSetting');
    params[key as ParamKey] = field ? rounded(key as ParamKey, field.value) : null;
  }

  const toeFront = findLmuField(raw, 'SUSPENSION', 'FrontToeInSetting');
  const toeRear = findLmuField(raw, 'SUSPENSION', 'RearToeInSetting');
  params.toeFront = toeFront ? rounded('toeFront', toeFront.value) : null;
  params.toeRear = toeRear ? rounded('toeRear', toeRear.value) : null;

  const arbFront = findLmuField(raw, 'SUSPENSION', 'FrontAntiSwaySetting');
  const arbRear = findLmuField(raw, 'SUSPENSION', 'RearAntiSwaySetting');
  params.arbFront = arbFront ? rounded('arbFront', arbFront.value) : null;
  params.arbRear = arbRear ? rounded('arbRear', arbRear.value) : null;

  for (const axle of ['Front', 'Rear'] as const) {
    const springs = ['LEFT', 'RIGHT'].map((side) =>
      findLmuField(raw, `${axle.toUpperCase()}${side}`, 'SpringSetting'),
    );
    const present = springs.filter((f): f is RawField => !!f);
    params[axle === 'Front' ? 'springFront' : 'springRear'] = present.length
      ? rounded(axle === 'Front' ? 'springFront' : 'springRear', present[0].value)
      : null;

    for (const [setting, frontKey, rearKey] of [
      ['SlowBumpSetting', 'bumpFront', 'bumpRear'],
      ['SlowReboundSetting', 'reboundFront', 'reboundRear'],
    ] as const) {
      const fields = ['LEFT', 'RIGHT'].map((side) =>
        findLmuField(raw, `${axle.toUpperCase()}${side}`, setting),
      );
      const list = fields.filter((f): f is RawField => !!f);
      const key = axle === 'Front' ? frontKey : rearKey;
      params[key] = list.length
        ? rounded(key, list.reduce((sum, f) => sum + f.value, 0) / list.length)
        : null;
    }
  }

  for (const [key, axle] of [
    ['rideHeightFront', 'FRONT'],
    ['rideHeightRear', 'REAR'],
  ] as const) {
    const fields = ['LEFT', 'RIGHT'].map((side) =>
      findLmuField(raw, `${axle}${side}`, 'RideHeightSetting'),
    );
    const list = fields.filter((f): f is RawField => !!f);
    const values = list
      .map((field) => {
        const mm = parseRideHeightMm(field);
        return mm ?? 50 + field.value;
      })
      .filter((value) => Number.isFinite(value));
    params[key] = values.length ? rounded(key, values[0]) : null;
  }

  const wing = findLmuField(raw, 'REARWING', 'RWSetting');
  params.rearWing = wing ? rounded('rearWing', wing.value) : null;

  const brake = findLmuField(raw, 'CONTROLS', 'RearBrakeSetting');
  if (brake) {
    const front = parseBiasFront(brake) ?? 50 - (brake.value - 28) * 0.25;
    params.brakeBias = rounded('brakeBias', front);
  }

  const fuel = findLmuField(raw, 'GENERAL', 'FuelSetting');
  params.fuelKg = fuel ? rounded('fuelKg', fuel.value) : null;

  const diffPreload = findLmuField(raw, 'DRIVELINE', 'DiffPreloadSetting');
  const driveRamp = findLmuField(raw, 'DRIVELINE', 'DiffPowerSetting');
  const coastRamp = findLmuField(raw, 'DRIVELINE', 'DiffCoastSetting');
  params.diffPreload = diffPreload ? rounded('diffPreload', diffPreload.value) : null;
  params.driveRamp = driveRamp ? rounded('driveRamp', driveRamp.value) : null;
  params.coastRamp = coastRamp ? rounded('coastRamp', coastRamp.value) : null;

  return params;
}

function writeLmuParamsToRaw(rawFields: RawField[], params: Partial<SetupParams>): RawField[] {
  const raw = rawFields.map((field) => ({ ...field }));

  for (const key of PARAM_KEYS) {
    const value = params[key];
    if (value === null || value === undefined || !Number.isFinite(value)) continue;

    if (key === 'brakeBias') {
      const field = findLmuField(raw, 'CONTROLS', 'RearBrakeSetting');
      if (!field) continue;
      const oldFront = parseBiasFront(field) ?? 50 - (field.value - 28) * 0.25;
      const oldRaw = field.value;
      const newRaw = Math.max(0, Math.round(oldRaw - (value - oldFront) / 0.25));
      field.value = newRaw;
      field.display = `${value.toFixed(1)}:${(100 - value).toFixed(1)}`;
      continue;
    }

    if (key === 'tirePsiLF' || key === 'tirePsiRF' || key === 'tirePsiLR' || key === 'tirePsiRR') {
      const target = lmuRawTargets(key)[0];
      const field = findLmuField(raw, target.section, target.name);
      if (!field) continue;
      const oldDisplay = parsePressureKpa(field);
      const base = oldDisplay === null ? 136 : oldDisplay - field.value;
      field.value = Math.round(value - base);
      field.display = `${Math.round(value)} kPa`;
      continue;
    }

    if (key === 'rideHeightFront' || key === 'rideHeightRear') {
      for (const target of lmuRawTargets(key)) {
        const field = findLmuField(raw, target.section, target.name);
        if (!field) continue;
        const oldMm = parseRideHeightMm(field);
        const base = oldMm === null ? 50 : oldMm - field.value;
        field.value = Math.round(value - base);
        const unitCm = !field.display || /cm\b/i.test(field.display);
        field.display = unitCm ? `${(value / 10).toFixed(1)} cm` : `${value.toFixed(1)} mm`;
      }
      continue;
    }

    for (const target of lmuRawTargets(key)) {
      const field = findLmuField(raw, target.section, target.name);
      if (field) field.value = round6(value);
    }
  }

  return raw;
}

export function deriveParams(raw: RawField[]): SetupParams {
  if (isLmu()) return deriveLmuParams(raw);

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
  if (isLmu()) return writeLmuParamsToRaw(rawFields, params);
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
  if (isLmu()) {
    switch (key) {
      case 'arbFront':
      case 'arbRear':
      case 'springFront':
      case 'springRear':
      case 'bumpFront':
      case 'bumpRear':
      case 'reboundFront':
      case 'reboundRear':
      case 'camberLF':
      case 'camberRF':
      case 'camberLR':
      case 'camberRR':
      case 'toeFront':
      case 'toeRear':
      case 'rearWing':
      case 'diffPreload':
      case 'driveRamp':
      case 'coastRamp':
      case 'fuelKg':
        return { min: 0, max: Math.max(30, Math.ceil(base) + 10) };
      case 'rideHeightFront':
      case 'rideHeightRear':
        return { min: 20, max: Math.max(120, Math.ceil(base) + 20) };
      default:
        return { min: PARAM_META[key].min, max: PARAM_META[key].max };
    }
  }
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

export function paramKeyForRawName(name: string, section?: string): ParamKey | null {
  if (section && (isLmu() || section !== '')) {
    if (isLmu()) return lmuParamKey(name, section);
  }
  if (isLmu()) return lmuParamKey(name, section);
  return RAW_FIELD_TO_PARAM[name] ?? null;
}

export function mappedLabelForRawName(name: string, section?: string): string | null {
  const key = paramKeyForRawName(name, section);
  return key ? PARAM_META[key].short : null;
}
