import type { ParamKey, ParamLimit } from '../types';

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
export const CURRENT_SEASON = {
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
  return /\bGT3\b/i.test(text) && !/\b(GT2|GTE|GT4|GTP|LMP2|LMP3)\b/i.test(text);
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

/** Built-in season limits for a car, or null when this car has none. */
export function seasonLimitsFor(car?: SeasonCar | null): SeasonLimits | null {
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
