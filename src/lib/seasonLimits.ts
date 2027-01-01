import type { ParamKey, ParamLimit, RawField } from '../types';
import { isLmu } from './game';
import { LMU_BOP_SOURCE, LMU_BOP_SOURCE_LABEL, LMU_BOP_VERSION, lmuBopForTrack } from '../data/lmuBop';
import { resolveLmuCar, resolveLmuTrack } from '../data/lmuCatalog';

export interface SeasonCarBoPChange {
  car: string;
  note: string;
}

/**
 * Current iRacing season and the BoP changes listed in the official release
 * notes. Update this file when iRacing starts a new season.
 *
 * Sources (checked 2026-12-31):
 * - 2027 Season 1 Initial Release Notes (2026-12-08), BoP changes per car:
 *   https://support.iracing.com/support/solutions/articles/31000180089-2027-season-1-initial-release-notes-2026-12-08-01-
 * - GT3 minimum cold tyre pressure 24 psi and Touring Car camber range
 *   -2.50 to -4.00: 2022 Season 2 Release Notes (2022-03-08), no later change found:
 *   https://support.iracing.com/support/solutions/articles/31000164646-2022-season-2-release-notes-2022-03-08-01-
 * - Ferrari 296 Challenge front camber limit -3.5: 2025 Season 3 Patch 1
 *   (2025-06-12):
 *   https://support.iracing.com/support/solutions/articles/31000176611-2025-season-3-patch-1-release-notes-2025-06-12-02-
 * - BMW M4 G82 GT4 brake bias range 45-65%: 2027 Season 1 Initial Release Notes.
 */
const IRACING_SEASON = {
  id: '2027-s1',
  label: '2027 Season 1',
  checked: '2026-12-31',
  sourceLabel: 'iRacing 2027 Season 1 release notes',
  sourceUrl:
    'https://support.iracing.com/support/solutions/articles/31000180089-2027-season-1-initial-release-notes-2026-12-08-01-',
  bopChanges: [
    {
      car: 'Aston Martin Vantage GT4',
      note: 'Slightly increased aerodynamic downforce, tuned fuel economy, and reduced base mass by 10 kg.',
    },
    { car: 'BMW M4 G82 GT4', note: 'Tuned fuel economy.' },
    { car: 'Ford Mustang GT4', note: 'Tuned fuel economy.' },
    {
      car: 'McLaren 570S GT4',
      note: 'Slightly increased aerodynamic downforce, slightly reduced mass, tuned fuel economy.',
    },
    { car: 'Mercedes-AMG GT4', note: 'Tuned fuel economy.' },
    { car: 'Porsche 718 Cayman GT4 Clubsport MR', note: 'Tuned fuel economy.' },
    { car: 'Audi R8 LMS EVO II GT3', note: 'Fuel economy efficiency reduced by 2%.' },
    { car: 'Lamborghini Huracán GT3 EVO', note: 'Fuel economy efficiency reduced by 2%.' },
    { car: 'Porsche 911 GT3 R (992)', note: 'Vehicle mass reduced by 10 kg. High-speed drag reduced slightly.' },
  ] as SeasonCarBoPChange[],
};

/**
 * LMU Balance of Performance V1.5.0.2 (15 December 2026), checked 2027-01-01.
 * Source PDF: https://lemansultimate.com/wp-content/uploads/2026/12/LMU_BOP_1.5.0.2_Marked-up.pdf
 * Guide: https://guide.lemansultimate.com/hc/en-gb/articles/18781881601423-Balance-of-Performance-V1-5-0-2-December-2026
 */
const LMU_SEASON = {
  id: 'lmu-bop-1.5.0.2',
  label: `LMU BoP V${LMU_BOP_VERSION}`,
  checked: '2027-01-01',
  sourceLabel: LMU_BOP_SOURCE_LABEL,
  sourceUrl: LMU_BOP_SOURCE,
  bopChanges: [] as SeasonCarBoPChange[],
};

export const CURRENT_SEASON = new Proxy(IRACING_SEASON, {
  get(target, prop, receiver) {
    return Reflect.get(isLmu() ? LMU_SEASON : target, prop, receiver);
  },
  ownKeys(target) {
    return Reflect.ownKeys(isLmu() ? LMU_SEASON : target);
  },
  getOwnPropertyDescriptor(target, prop) {
    return Reflect.getOwnPropertyDescriptor(isLmu() ? LMU_SEASON : target, prop);
  },
});

export interface SeasonLimits {
  season: string;
  carClass: string;
  note: string;
  limits: Partial<Record<ParamKey, ParamLimit>>;
}

/**
 * iRacing GT3 minimum cold tyre pressure. Raised to 24 psi in 2022 Season 2
 * and unchanged in the 2023-2027 release notes.
 */
const GT3_LIMITS: Partial<Record<ParamKey, ParamLimit>> = {
  tirePsiLF: { min: 24, max: null },
  tirePsiRF: { min: 24, max: null },
  tirePsiLR: { min: 24, max: null },
  tirePsiRR: { min: 24, max: null },
};

/** iRacing Touring Car class camber window, -2.50 to -4.00 degrees. */
const TCR_LIMITS: Partial<Record<ParamKey, ParamLimit>> = {
  camberLF: { min: -4, max: -2.5 },
  camberRF: { min: -4, max: -2.5 },
  camberLR: { min: -4, max: -2.5 },
  camberRR: { min: -4, max: -2.5 },
};

/** Ferrari 296 Challenge front camber limit, increased to -3.5 degrees in 2025 S3 Patch 1. */
const FERRARI_296_CHALLENGE_LIMITS: Partial<Record<ParamKey, ParamLimit>> = {
  camberLF: { min: -3.5, max: null },
  camberRF: { min: -3.5, max: null },
};

/** BMW M4 G82 GT4 brake bias range, 45-65%, set in 2027 Season 1. */
const BMW_M4_G82_GT4_LIMITS: Partial<Record<ParamKey, ParamLimit>> = {
  brakeBias: { min: 45, max: 65 },
};

export interface SeasonCar {
  carClass?: string | null;
  carName?: string | null;
  carId?: string | null;
  track?: string | null;
  rawFields?: RawField[];
  reference?: { rawFields?: RawField[] } | null;
}

function carClassOf(car?: SeasonCar | null): string {
  return (car?.carClass ?? '').trim().toUpperCase();
}

function carTextOf(car?: SeasonCar | null): string {
  return `${car?.carName ?? ''} ${car?.carId ?? ''}`;
}

export function isGt3Car(car?: SeasonCar | null): boolean {
  if (!car) return false;
  const carClass = carClassOf(car);
  if (carClass) {
    if (carClass === 'GT3' || carClass.startsWith('GT3 ')) return true;
    if (carClass !== 'CUSTOM') return false;
  }
  const text = carTextOf(car);
  return /\bGT3\b/i.test(text) && !/\b(GT2|GTE|GT4|GT3|GTP|LMP2|LMP3)\b/i.test(text);
}

export function isTcrCar(car?: SeasonCar | null): boolean {
  if (!car) return false;
  const carClass = carClassOf(car);
  if (carClass) {
    if (carClass === 'TCR' || carClass.startsWith('TCR ') || carClass === 'TOURING') return true;
    if (carClass !== 'CUSTOM') return false;
  }
  return /\b(TCR|Touring)\b/i.test(carTextOf(car));
}

export function isBmwM4G82Gt4(car?: SeasonCar | null): boolean {
  if (!car) return false;
  return /bmwm4evogt4/i.test(car.carId ?? '') || /M4\s*G82\s*GT4/i.test(car.carName ?? '');
}

export function isFerrari296Challenge(car?: SeasonCar | null): boolean {
  if (!car) return false;
  return /ferrari296challenge/i.test(car.carId ?? '') || /296\s*Challenge/i.test(car.carName ?? '');
}

function bopChangesFor(test: (change: SeasonCarBoPChange) => boolean): string {
  const changes = CURRENT_SEASON.bopChanges.filter(test);
  if (!changes.length) return '';
  return ` ${CURRENT_SEASON.label} BoP changes: ${changes
    .map((change) => `${change.car}: ${change.note}`)
    .join(' ')}`;
}

function parseWingDegrees(field: RawField | undefined): number | null {
  if (!field?.display) return null;
  const hit = field.display.match(/(-?\d+(?:\.\d+)?)\s*deg/i);
  if (!hit) return null;
  const value = Number(hit[1]);
  return Number.isFinite(value) ? value : null;
}

/**
 * Convert the BoP rear wing degree range to the .svm setting index range.
 * The current .svm field gives one raw/degree pair; raw 0 equals the BoP
 * minimum wing angle.
 */
export function lmuWingSettingMax(
  car: SeasonCar | null | undefined,
  minWingDeg: number,
  maxWingDeg: number,
): number {
  const fields =
    car?.reference?.rawFields && car.reference.rawFields.length
      ? car.reference.rawFields
      : car?.rawFields ?? [];
  const wing = fields.find((field) => field.section === 'REARWING' && field.name === 'RWSetting');
  if (!wing) return 20;
  const deg = parseWingDegrees(wing);
  if (deg === null) return 20;
  const span = maxWingDeg - minWingDeg;
  if (span <= 0) return 0;
  if (wing.value <= 0) return 20;
  const slope = Math.abs(deg - minWingDeg) / wing.value;
  if (!Number.isFinite(slope) || slope <= 0.02) return 20;
  return Math.max(1, Math.min(60, Math.round(span / slope)));
}

function lmuSeasonLimits(car?: SeasonCar | null): SeasonLimits | null {
  if (!car) return null;
  const track = resolveLmuTrack(car.track ?? '') ?? (car.track ?? '');
  const bop = lmuBopForTrack(track);
  if (!bop) return null;
  const info = resolveLmuCar(car.carId ?? car.carName ?? '');
  const carId = info ? Object.keys(LMU_CAR_CATALOG_IDS).find((id) => LMU_CAR_CATALOG_IDS[id] === info.bopId) : undefined;
  // carId in a saved setup is the catalog id, so prefer it first.
  const directId = car.carId && (bop.gt3[car.carId] || bop.hypercar[car.carId]) ? car.carId : carId;
  const season = LMU_SEASON.label;

  if (directId && bop.gt3[directId]) {
    const row = bop.gt3[directId];
    const wingMax = lmuWingSettingMax(car, row.minWingDeg, row.maxWingDeg);
    const limits: Partial<Record<ParamKey, ParamLimit>> = {
      rearWing: { min: 0, max: wingMax },
      rideHeightFront: { min: row.minRideHeightMm, max: null },
      rideHeightRear: { min: row.minRideHeightMm, max: null },
    };
    return {
      season,
      carClass: 'LMGT3',
      note: `Built-in LMU BoP limits for ${bop.track}: rear wing ${row.minWingDeg}–${row.maxWingDeg}° (settings 0–${wingMax}), minimum ride height ${row.minRideHeightMm} mm. BoP: mass ${row.massKg} kg, power ${row.powerPct}%, energy ${row.energyMj} MJ per stint.`,
      limits,
    };
  }
  if (directId && bop.hypercar[directId]) {
    const row = bop.hypercar[directId];
    return {
      season,
      carClass: 'Hypercar',
      note: `LMU BoP for ${bop.track}: minimum mass ${row.massKg} kg, max power ${row.powerKw} kW (stage 2 ${row.power2Kw} kW), max stint energy ${row.energyMj} MJ, docking ${row.dockingS.toFixed(1)} s. LMU BoP sets car performance, not setup sliders.`,
      limits: {},
    };
  }
  return null;
}

/** Map a catalog id to its BoP row name for reverse lookup. */
const LMU_CAR_CATALOG_IDS: Record<string, string | undefined> = {
  lmu_aston_vantage_lmgt3: 'Aston Martin Vantage AMR LMGT3',
  lmu_bmw_m4_lmgt3: 'BMW M4 LMGT3',
  lmu_corvette_z06_lmgt3: 'Corvette Z06 LMGT3.R',
  lmu_ferrari_296_lmgt3: 'Ferrari 296 LMGT3',
  lmu_ford_mustang_lmgt3: 'Ford Mustang LMGT3',
  lmu_lamborghini_huracan_lmgt3: 'Lamborghini Huracan LMGT3 Evo2',
  lmu_lexus_rcf_lmgt3: 'Lexus RC F LMGT3',
  lmu_mclaren_720s_lmgt3: 'McLaren 720S LMGT3 Evo',
  lmu_mercedes_amg_lmgt3: 'Mercedes-AMG LMGT3',
  lmu_porsche_911_gt3_r: 'Porsche 911 GT3 R LMGT3',
  lmu_alpine_a424: 'Alpine A424',
  lmu_aston_valkyrie: 'Aston Martin Valkyrie',
  lmu_bmw_m_hybrid_v8: 'BMW M Hybrid V8',
  lmu_cadillac_vseries_r: 'Cadillac V-Series.R',
  lmu_ferrari_499p: 'Ferrari 499P',
  lmu_genesis_gmr001: 'Genesis GMR-001',
  lmu_glickenhaus_scg007: 'Glickenhaus SCG 007',
  lmu_isotta_tipo6: 'Isotta Tipo 6',
  lmu_lamborghini_sc63: 'Lamborghini SC63',
  lmu_peugeot_9x8: 'Peugeot 9X8',
  lmu_peugeot_9x8_evo: 'Peugeot 9X8 Evo',
  lmu_porsche_963: 'Porsche 963',
  lmu_toyota_gr010: 'Toyota GR010',
  lmu_vanwall_vandervell_680: 'Vanwall Vandervell 680',
};

/** Built-in season limits for a car, or null when this car has none. */
export function seasonLimitsFor(car?: SeasonCar | null): SeasonLimits | null {
  if (isLmu()) return lmuSeasonLimits(car);
  if (isGt3Car(car)) {
    return {
      season: CURRENT_SEASON.label,
      carClass: 'GT3',
      note: `Built-in GT3 limits are on: cold tyre pressures min 24.0 psi.${bopChangesFor(
        (change) => /GT3/.test(change.car) && !/GT4|GTE/.test(change.car),
      )}`,
      limits: GT3_LIMITS,
    };
  }
  if (isBmwM4G82Gt4(car)) {
    return {
      season: CURRENT_SEASON.label,
      carClass: 'GT4',
      note: `Built-in BMW M4 G82 GT4 limits are on: brake bias 45.0–65.0%.${bopChangesFor(
        (change) => /BMW M4 G82 GT4/.test(change.car),
      )}`,
      limits: BMW_M4_G82_GT4_LIMITS,
    };
  }
  if (isFerrari296Challenge(car)) {
    return {
      season: CURRENT_SEASON.label,
      carClass: 'Cup',
      note: 'Built-in Ferrari 296 Challenge limits are on: front camber max -3.50°.',
      limits: FERRARI_296_CHALLENGE_LIMITS,
    };
  }
  if (isTcrCar(car)) {
    return {
      season: CURRENT_SEASON.label,
      carClass: 'TCR',
      note: `Built-in TCR limits are on: camber -4.00° to -2.50°.${bopChangesFor(
        (change) => /TCR|Touring/i.test(change.car),
      )}`,
      limits: TCR_LIMITS,
    };
  }
  return null;
}
