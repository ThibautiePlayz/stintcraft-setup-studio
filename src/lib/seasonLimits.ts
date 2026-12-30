import type { ParamKey, ParamLimit } from '../types';

export interface SeasonCarBoPChange {
  car: string;
  note: string;
}

/**
 * Current iRacing season and the BoP changes listed in the official release
 * notes. Update this file when iRacing starts a new season.
 *
 * Sources (checked 2026-12-30):
 * - 2027 Season 1 Initial Release Notes (2026-12-08), BoP changes per car:
 *   https://support.iracing.com/support/solutions/articles/31000180089-2027-season-1-initial-release-notes-2026-12-08-01-
 * - iRacing 2027 Season 1 is live: https://www.iracing.com/seasons/2027-s1/
 * - GT3 minimum cold tyre pressure: iRacing raised the GT3 class minimum to
 *   21.5 psi in 2021 Season 4 and it is 23.0 psi now.
 */
export const CURRENT_SEASON = {
  id: '2027-s1',
  label: '2027 Season 1',
  checked: '2026-12-30',
  sourceLabel: 'iRacing 2027 Season 1 release notes',
  sourceUrl:
    'https://support.iracing.com/support/solutions/articles/31000180089-2027-season-1-initial-release-notes-2026-12-08-01-',
  bopChanges: [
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
 * iRacing GT3 minimum cold tyre pressure for the current season.
 * The built-in limits apply to every GT3 setup, with or without a session brief.
 */
const GT3_LIMITS: Partial<Record<ParamKey, ParamLimit>> = {
  tirePsiLF: { min: 23, max: null },
  tirePsiRF: { min: 23, max: null },
  tirePsiLR: { min: 23, max: null },
  tirePsiRR: { min: 23, max: null },
};

export interface SeasonCar {
  carClass?: string | null;
  carName?: string | null;
  carId?: string | null;
}

export function isGt3Car(car?: SeasonCar | null): boolean {
  if (!car) return false;
  const carClass = (car.carClass ?? '').trim().toUpperCase();
  if (carClass) {
    if (carClass === 'GT3' || carClass.startsWith('GT3 ')) return true;
    if (carClass !== 'CUSTOM') return false;
  }
  const text = `${car.carName ?? ''} ${car.carId ?? ''}`;
  return /\bGT3\b/i.test(text) && !/\b(GT2|GTE|GT4|GTP|LMP2)\b/i.test(text);
}

/** Built-in season limits for a car, or null when this car has none. */
export function seasonLimitsFor(car?: SeasonCar | null): SeasonLimits | null {
  if (!isGt3Car(car)) return null;
  return {
    season: CURRENT_SEASON.label,
    carClass: 'GT3',
    note: `Built-in GT3 limits are on: cold tyre pressures min 23.0 psi. ${CURRENT_SEASON.label} BoP changes: ${CURRENT_SEASON.bopChanges
      .map((change) => `${change.car}: ${change.note}`)
      .join(' ')}`,
    limits: GT3_LIMITS,
  };
}
