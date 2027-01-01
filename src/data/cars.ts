import { isLmu } from '../lib/game';
import {
  LMU_CAR_CATALOG,
  LMU_TRACK_NAMES,
  resolveLmuCar,
  resolveLmuTrack,
} from './lmuCatalog';

export interface CarInfo {
  name: string;
  carClass: string;
  /** Legacy iRacing content. Kept so old setups still resolve, hidden from the create dropdown. */
  legacy?: boolean;
  /** LMU VehicleClassSetting value for blank setups. */
  vehicleClass?: string;
  /** LMU BoP row id. */
  bopId?: string;
}

/**
 * Car paths follow the iRacing "Filepath for active iRacing cars" article
 * (checked 2026-12-31) and the 2027 Season 1 release notes for the newest cars.
 */
const CAR_CATALOG_IRACING: Record<string, CarInfo> = {
  // GT3 (active 2027 Season 1)
  ferrarievogt3: { name: 'Ferrari 488 GT3 Evo', carClass: 'GT3' },
  mercedesamgevogt3: { name: 'Mercedes-AMG GT3 Evo', carClass: 'GT3' },
  porsche992rgt3: { name: 'Porsche 911 GT3 R (992)', carClass: 'GT3' },
  chevyvettez06rgt3: { name: 'Chevrolet Corvette Z06 GT3.R', carClass: 'GT3' },
  amvantageevogt3: { name: 'Aston Martin Vantage GT3 EVO', carClass: 'GT3' },
  acuransxevo22gt3: { name: 'Acura NSX GT3 EVO 22', carClass: 'GT3' },
  audir8lmsevo2gt3: { name: 'Audi R8 LMS EVO II GT3', carClass: 'GT3' },
  ferrari296gt3: { name: 'Ferrari 296 GT3', carClass: 'GT3' },
  fordmustanggt3: { name: 'Ford Mustang GT3', carClass: 'GT3' },
  lamborghinievogt3: { name: 'Lamborghini Huracán GT3 EVO', carClass: 'GT3' },
  lamborghinitemerariogt3: { name: 'Lamborghini Temerario GT3', carClass: 'GT3' },
  mclaren720sgt3: { name: 'McLaren 720S GT3', carClass: 'GT3' },
  bmwm4gt3: { name: 'BMW M4 GT3', carClass: 'GT3' },
  // TCR
  hondacivictyper: { name: 'Honda Civic Type R TCR', carClass: 'TCR' },
  audirs3lms: { name: 'Audi RS 3 LMS TCR', carClass: 'TCR' },
  hyundaielantracn7: { name: 'Hyundai Elantra N TCR', carClass: 'TCR' },
  hyundaivelostern: { name: 'Hyundai Veloster N TCR', carClass: 'TCR' },
  // GT4
  amvantagegt4: { name: 'Aston Martin Vantage GT4', carClass: 'GT4' },
  bmwm4evogt4: { name: 'BMW M4 G82 GT4 Evo', carClass: 'GT4' },
  fordmustanggt4: { name: 'Ford Mustang GT4', carClass: 'GT4' },
  mclaren570sgt4: { name: 'McLaren 570S GT4', carClass: 'GT4' },
  mercedesamggt4: { name: 'Mercedes-AMG GT4', carClass: 'GT4' },
  porsche718gt4: { name: 'Porsche 718 Cayman GT4 Clubsport', carClass: 'GT4' },
  bmwm4gt4: { name: 'BMW M4 F82 GT4 (2018)', carClass: 'GT4' },
  // Cup / one-make
  ferrari296challenge: { name: 'Ferrari 296 Challenge', carClass: 'Cup' },
  bmwm2g87: { name: 'BMW M2 Racing (G87)', carClass: 'Cup' },
  bmwrn2csr: { name: 'BMW M2 CS Racing', carClass: 'Cup' },
  'caterham\\caterhamacademy': { name: 'Caterham Academy', carClass: 'Cup' },
  'caterham\\caterham420r': { name: 'Caterham 420R', carClass: 'Cup' },
  toyotagr86: { name: 'Toyota GR86', carClass: 'Cup' },
  renaultcliocup: { name: 'Renault Clio R.S. V', carClass: 'Cup' },
  porsche9922cup: { name: 'Porsche 911 Cup (992.2)', carClass: 'Cup' },
  // GTE
  fordgt2017: { name: 'Ford GT', carClass: 'GTE' },
  bmwm8gte: { name: 'BMW M8 GTE', carClass: 'GTE' },
  ferrari488gte: { name: 'Ferrari 488 GTE', carClass: 'GTE' },
  porsche991rsr: { name: 'Porsche 911 RSR', carClass: 'GTE' },
  c8rvettegte: { name: 'Chevrolet Corvette C8.R GTE', carClass: 'GTE' },
  // Prototypes
  dallarap217: { name: 'Dallara P217', carClass: 'LMP2' },
  bmwlmdh: { name: 'BMW M Hybrid V8', carClass: 'GTP' },
  porsche963gtp: { name: 'Porsche 963', carClass: 'GTP' },
  cadillacvseriesgtp: { name: 'Cadillac V-Series.R', carClass: 'GTP' },
  acuraarx06gtp: { name: 'Acura ARX-06', carClass: 'GTP' },
  amvalkyriegtp: { name: 'Aston Martin Valkyrie AMR-LMH', carClass: 'GTP' },
  ligierjsp320: { name: 'Ligier JS P320', carClass: 'LMP3' },
  ferrari499p: { name: 'Ferrari 499P', carClass: 'GTP' },
  // Open wheel (active content in official series)
  dallarair18: { name: 'Dallara IR18', carClass: 'IndyCar' },
  dallarair01: { name: 'Dallara iR-01', carClass: 'IndyCar' },
  'superformulasf23\\honda': { name: 'Super Formula SF23 Honda', carClass: 'Formula' },
  'superformulasf23\\toyota': { name: 'Super Formula SF23 Toyota', carClass: 'Formula' },
  formularenault35: { name: 'Formula Renault 3.5', carClass: 'Formula' },
  formularenault20: { name: 'Formula Renault 2.0', carClass: 'Formula' },
  dallaraf3: { name: 'Dallara F3', carClass: 'Formula' },
  rt2000: { name: 'Skip Barber Formula 2000', carClass: 'Formula' },
  lotus49: { name: 'Lotus 49', carClass: 'Formula' },
  lotus79: { name: 'Lotus 79', carClass: 'Formula' },
  // Road cars
  'mx5\\mx52016': { name: 'Global Mazda MX-5 Cup', carClass: 'MX-5' },
  // NASCAR Cup next gen (road-course capable)
  'stockcars\\camarozl12022': { name: 'NASCAR Cup Series Next Gen Chevrolet Camaro ZL1', carClass: 'NASCAR' },
  'stockcars\\fordmustang2022': { name: 'NASCAR Cup Series Next Gen Ford Mustang', carClass: 'NASCAR' },
  'stockcars\\toyotacamry2022': { name: 'NASCAR Cup Series Next Gen Toyota Camry', carClass: 'NASCAR' },
  // Legacy content (hidden from the create dropdown)
  mclarenmp4: { name: 'McLaren MP4-12C GT3', carClass: 'GT3', legacy: true },
  bmwz4gt3: { name: 'BMW Z4 GT3', carClass: 'GT3', legacy: true },
  audir8gt3: { name: 'Audi R8 LMS GT3', carClass: 'GT3', legacy: true },
  mercedesamggt3: { name: 'Mercedes-AMG GT3', carClass: 'GT3', legacy: true },
  ferrari488gt3: { name: 'Ferrari 488 GT3', carClass: 'GT3', legacy: true },
  porsche911rgt3: { name: 'Porsche 911 GT3 R', carClass: 'GT3', legacy: true },
  'mx5\\cup': { name: 'Mazda MX-5 Cup (2010)', carClass: 'Cup', legacy: true },
  porsche911cup: { name: 'Porsche 911 GT3 Cup (991)', carClass: 'Cup', legacy: true },
  porsche992cup: { name: 'Porsche 911 Cup (992.1)', carClass: 'Cup', legacy: true },
  dallaradw12: { name: 'Dallara DW12', carClass: 'IndyCar', legacy: true },
};

/** Cars that can be picked in the create-setup dropdown. Legacy content is filtered out. */
const ACTIVE_CAR_CATALOG_IRACING: Record<string, CarInfo> = Object.fromEntries(
  Object.entries(CAR_CATALOG_IRACING).filter(([, car]) => !car.legacy),
);

const IRACING_TRACKS: string[] = [
  'Autodromo Jose Carlos Pace (Interlagos)',
  'Autodromo Nazionale Monza',
  'Barber Motorsports Park',
  'Brands Hatch Circuit',
  'Circuit de Barcelona-Catalunya',
  'Circuit de Nevers Magny-Cours',
  'Circuit de Spa-Francorchamps',
  'Circuit des 24 Heures du Mans',
  'Daytona International Speedway',
  'Detroit Grand Prix at Belle Isle',
  'Fuji International Speedway',
  'Hungaroring',
  'Indianapolis Motor Speedway',
  'Lime Rock Park',
  'Long Beach Street Circuit',
  'Motorsports Arena Oschersleben',
  'Mount Panorama Circuit (Bathurst)',
  'Nurburgring Grand-Prix-Strecke',
  'Nurburgring Nordschleife',
  'Okayama International Circuit',
  'Road America',
  'Road Atlanta',
  'Rudskogen Motorsenter',
  'Sebring International Raceway',
  'Silverstone Circuit',
  'Sonoma Raceway',
  'Summit Point Raceway',
  'Virginia International Raceway',
  'Watkins Glen International',
  'WeatherTech Raceway Laguna Seca',
  'Circuit of the Americas',
  'Imola',
  'Misano World Circuit',
  'Suzuka International Racing Course',
  'Zandvoort',
  'Kyalami Grand Prix Circuit',
  'Mosport',
  'Mid-Ohio Sports Car Course',
  'Portland International Raceway',
  'Donington Park',
  'Oulton Park',
  'Snetterton Circuit',
  'Cadwell Park',
  'Fuji Speedway',
];

function dynamicArray(source: string[], lmuSource: string[]): string[] {
  return new Proxy(source, {
    get(target, prop) {
      const arr = isLmu() ? lmuSource : target;
      const value = Reflect.get(arr, prop, arr);
      return typeof value === 'function' ? value.bind(arr) : value;
    },
    has(target, prop) {
      return Reflect.has(isLmu() ? lmuSource : target, prop);
    },
    ownKeys(target) {
      return Reflect.ownKeys(isLmu() ? lmuSource : target);
    },
    getOwnPropertyDescriptor(target, prop) {
      return Reflect.getOwnPropertyDescriptor(isLmu() ? lmuSource : target, prop);
    },
  });
}

function dynamicCatalog<T>(source: Record<string, T>, lmuSource: Record<string, T>): Record<string, T> {
  return new Proxy(source, {
    get(target, prop) {
      const obj = isLmu() ? lmuSource : target;
      return Reflect.get(obj, prop, obj);
    },
    has(target, prop) {
      return Reflect.has(isLmu() ? lmuSource : target, prop);
    },
    ownKeys(target) {
      return Reflect.ownKeys(isLmu() ? lmuSource : target);
    },
    getOwnPropertyDescriptor(target, prop) {
      return Reflect.getOwnPropertyDescriptor(isLmu() ? lmuSource : target, prop);
    },
  });
}

const LMU_CAR_INFO: Record<string, CarInfo> = Object.fromEntries(
  Object.entries(LMU_CAR_CATALOG).map(([id, car]) => [
    id,
    { name: car.name, carClass: car.carClass, vehicleClass: car.vehicleClass, bopId: car.bopId },
  ]),
);

const LMU_ACTIVE_CAR_INFO: Record<string, CarInfo> = LMU_CAR_INFO;

/** Dynamic views: iRacing by default, LMU on the LMU pages. */
export const CAR_CATALOG: Record<string, CarInfo> = dynamicCatalog(CAR_CATALOG_IRACING, LMU_CAR_INFO);
export const ACTIVE_CAR_CATALOG: Record<string, CarInfo> = dynamicCatalog(
  ACTIVE_CAR_CATALOG_IRACING,
  LMU_ACTIVE_CAR_INFO,
);
export const TRACKS: string[] = dynamicArray(IRACING_TRACKS, LMU_TRACK_NAMES);
export const TRACK_LIST = TRACKS;
export const ROAD_TRACKS = TRACKS;
export const ALL_TRACKS = TRACKS;
export const CARS = CAR_CATALOG;
export const ROAD_CARS = CAR_CATALOG;
export const ALL_CARS = CAR_CATALOG;

function prettyName(value: string): string {
  return value
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function resolveCar(carPath: string): CarInfo {
  const normalized = carPath.toLowerCase().replace(/^cars[\\/]/, '').replace(/\.sto$/, '');
  if (isLmu()) {
    const direct = LMU_CAR_CATALOG[carPath.trim()] ?? LMU_CAR_CATALOG[normalized];
    if (direct) {
      return {
        name: direct.name,
        carClass: direct.carClass,
        vehicleClass: direct.vehicleClass,
        bopId: direct.bopId,
      };
    }
    const fromClass = resolveLmuCar(carPath);
    if (fromClass) {
      return {
        name: fromClass.name,
        carClass: fromClass.carClass,
        vehicleClass: fromClass.vehicleClass,
        bopId: fromClass.bopId,
      };
    }
    const leaf = normalized.split(/[\\/]/).pop() || normalized;
    return { name: prettyName(leaf), carClass: 'Custom' };
  }
  const variants = [normalized, normalized.replace(/\\/g, '/'), normalized.replace(/\//g, '\\')];
  for (const variant of variants) {
    const exact = CAR_CATALOG_IRACING[variant];
    if (exact) return exact;
  }

  if (/formula|lotus|indy|f1|gp/i.test(normalized) && !/gt3|gte/i.test(normalized)) {
    return { name: prettyName(normalized.split(/[\\/]/).pop() || 'Formula car'), carClass: 'Open wheel' };
  }
  const leaf = normalized.split(/[\\/]/).pop() || normalized;
  return { name: prettyName(leaf), carClass: 'Custom' };
}

function compactTrackName(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

/** Common track names, short names and folder spellings mapped to the track list. */
const TRACK_ALIASES: Array<{ track: string; keys: string[] }> = [
  { track: 'Autodromo Jose Carlos Pace (Interlagos)', keys: ['autodromojosecarlos', 'josecarlos', 'carlospace', 'interlagos'] },
  { track: 'Autodromo Nazionale Monza', keys: ['monza'] },
  { track: 'Barber Motorsports Park', keys: ['barber'] },
  { track: 'Brands Hatch Circuit', keys: ['brandshatch'] },
  { track: 'Circuit de Barcelona-Catalunya', keys: ['catalunya', 'barcelona'] },
  { track: 'Circuit de Nevers Magny-Cours', keys: ['magnycours', 'nevers'] },
  { track: 'Circuit de Spa-Francorchamps', keys: ['spafrancorchamps', 'francorchamps', 'spa'] },
  { track: 'Circuit des 24 Heures du Mans', keys: ['24heuresdumans', '24hoursoflemans', 'lemans', 'sarthe'] },
  { track: 'Circuit of the Americas', keys: ['circuitoftheamericas', 'cota'] },
  { track: 'Daytona International Speedway', keys: ['daytona'] },
  { track: 'Detroit Grand Prix at Belle Isle', keys: ['detroit', 'belleisle'] },
  { track: 'Donington Park', keys: ['donington'] },
  { track: 'Fuji International Speedway', keys: ['fuji'] },
  { track: 'Fuji Speedway', keys: ['fujispeedway'] },
  { track: 'Hungaroring', keys: ['hungaroring'] },
  { track: 'Imola', keys: ['imola'] },
  { track: 'Indianapolis Motor Speedway', keys: ['indianapolis', 'brickyard'] },
  { track: 'Kyalami Grand Prix Circuit', keys: ['kyalami'] },
  { track: 'Lime Rock Park', keys: ['limerock'] },
  { track: 'Long Beach Street Circuit', keys: ['longbeach'] },
  { track: 'Mid-Ohio Sports Car Course', keys: ['midohio'] },
  { track: 'Misano World Circuit', keys: ['misano'] },
  { track: 'Mosport', keys: ['mosport', 'canadiantiremotorsportpark'] },
  { track: 'Motorsports Arena Oschersleben', keys: ['oschersleben'] },
  { track: 'Mount Panorama Circuit (Bathurst)', keys: ['mountpanorama', 'panorama', 'bathurst'] },
  { track: 'Nurburgring Grand-Prix-Strecke', keys: ['nurburgringgrandprix', 'grandprixstrecke', 'gpstrecke'] },
  { track: 'Nurburgring Nordschleife', keys: ['nordschleife', 'nurburgring'] },
  { track: 'Okayama International Circuit', keys: ['okayama'] },
  { track: 'Oulton Park', keys: ['oulton'] },
  { track: 'Portland International Raceway', keys: ['portland'] },
  { track: 'Road America', keys: ['roadamerica', 'elkhartlake'] },
  { track: 'Road Atlanta', keys: ['roadatlanta'] },
  { track: 'Rudskogen Motorsenter', keys: ['rudskogen'] },
  { track: 'Sebring International Raceway', keys: ['sebring'] },
  { track: 'Silverstone Circuit', keys: ['silverstone'] },
  { track: 'Snetterton Circuit', keys: ['snetterton'] },
  { track: 'Sonoma Raceway', keys: ['sonoma', 'infineon'] },
  { track: 'Summit Point Raceway', keys: ['summitpoint'] },
  { track: 'Suzuka International Racing Course', keys: ['suzuka'] },
  { track: 'Virginia International Raceway', keys: ['virginiainternational', 'vir'] },
  { track: 'Watkins Glen International', keys: ['watkinsglen'] },
  { track: 'WeatherTech Raceway Laguna Seca', keys: ['weathertechraceway', 'lagunaseca'] },
  { track: 'Zandvoort', keys: ['zandvoort'] },
];

const TRACK_ALIAS_KEYS = TRACK_ALIASES.flatMap((entry) =>
  entry.keys.map((key) => ({ key: compactTrackName(key), track: entry.track })),
).sort((a, b) => b.key.length - a.key.length);

/** Return the matching track from TRACKS for a file or folder name, or null. */
export function resolveTrack(value: string): string | null {
  const compact = compactTrackName(value);
  if (!compact) return null;
  if (isLmu()) return resolveLmuTrack(value);
  for (const track of IRACING_TRACKS) {
    if (compactTrackName(track) === compact) return track;
  }
  for (const alias of TRACK_ALIAS_KEYS) {
    if (alias.key.length >= 3 && compact.includes(alias.key)) return alias.track;
  }
  return null;
}

/** True when the value matches a track in the track list or one of its common names. */
export function isKnownTrack(value: string): boolean {
  return resolveTrack(value) !== null;
}

export function trackFromFileName(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, '').trim();
  if (!base || /^default$/i.test(base)) return 'Imported setup';
  if (isLmu()) {
    // LMU community file names often start with the track: Spa__Setup name.svm
    const prefix = base.split(/__|\s+-\s+|\s+\|\s+/)[0]?.trim() ?? '';
    const fromPrefix = resolveLmuTrack(prefix);
    if (fromPrefix) return fromPrefix;
    const fromName = resolveLmuTrack(base.replace(/[_]+/g, ' '));
    if (fromName) return fromName;
    return base.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  const clean = base.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return resolveTrack(clean) ?? clean;
}

export function baseNameFromFile(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '').trim() || 'Imported setup';
}

export function setupSlug(name: string): string {
  const slug = name
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s-]+/g, '-')
    .toLowerCase();
  return slug || 'setup';
}
