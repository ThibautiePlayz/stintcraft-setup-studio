export interface CarInfo {
  name: string;
  carClass: string;
}

export const CAR_CATALOG: Record<string, CarInfo> = {
  // GT3
  ferrarievogt3: { name: 'Ferrari 488 GT3 Evo', carClass: 'GT3' },
  mercedesamgevogt3: { name: 'Mercedes-AMG GT3 Evo', carClass: 'GT3' },
  porsche911rgt3: { name: 'Porsche 911 GT3 R', carClass: 'GT3' },
  c8rvettegte: { name: 'Chevrolet Corvette Z06 GT3.R', carClass: 'GT3' },
  mclarenmp4_12c: { name: 'McLaren MP4-12C GT3', carClass: 'GT3' },
  audir8lms2016: { name: 'Audi R8 LMS', carClass: 'GT3' },
  lamborghinihuracangt3: { name: 'Lamborghini Huracán GT3', carClass: 'GT3' },
  bmwm4gt3: { name: 'BMW M4 GT3', carClass: 'GT3' },
  astonmartinvantagegt3: { name: 'Aston Martin Vantage GT3', carClass: 'GT3' },
  amvantageevogt3: { name: 'Aston Martin Vantage GT3 EVO', carClass: 'GT3' },
  acuransxevo22gt3: { name: 'Acura NSX GT3 EVO 22', carClass: 'GT3' },
  audir8lmsevo2gt3: { name: 'Audi R8 LMS EVO II GT3', carClass: 'GT3' },
  ferrari296gt3: { name: 'Ferrari 296 GT3', carClass: 'GT3' },
  fordmustanggt3: { name: 'Ford Mustang GT3', carClass: 'GT3' },
  lamborghinitemerariogt3: { name: 'Lamborghini Temerario GT3', carClass: 'GT3' },
  mclaren720sgt3: { name: 'McLaren 720S GT3', carClass: 'GT3' },
  porsche992rgt3: { name: 'Porsche 911 GT3 R (992)', carClass: 'GT3' },
  bmwz4gt3: { name: 'BMW Z4 GT3', carClass: 'GT3' },
  audir8gt3: { name: 'Audi R8 LMS GT3', carClass: 'GT3' },
  mercedesamggt3: { name: 'Mercedes-AMG GT3', carClass: 'GT3' },
  ferrari488gt3: { name: 'Ferrari 488 GT3', carClass: 'GT3' },
  hondacivicracing: { name: 'Honda Civic Type R', carClass: 'TCR' },
  audirs3lmsgen2: { name: 'Audi RS3 LMS Gen2 TCR', carClass: 'TCR' },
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
  'mx5\\cup': { name: 'Mazda MX-5 Cup (2010)', carClass: 'Cup' },
  'caterham\\caterhamacademy': { name: 'Caterham Academy', carClass: 'Cup' },
  'caterham\\caterham420r': { name: 'Caterham 420R', carClass: 'Cup' },
  toyotagr86: { name: 'Toyota GR86', carClass: 'Cup' },
  renaultcliocup: { name: 'Renault Clio R.S. V', carClass: 'Cup' },
  porsche911cup: { name: 'Porsche 911 GT3 Cup (991)', carClass: 'Cup' },
  porsche992cup: { name: 'Porsche 911 Cup (992.1)', carClass: 'Cup' },
  porsche9922cup: { name: 'Porsche 911 Cup (992.2)', carClass: 'Cup' },
  // GTE / GT4
  fordgt2017: { name: 'Ford GT', carClass: 'GTE' },
  bmwm8gte: { name: 'BMW M8 GTE', carClass: 'GTE' },
  ferrari488gte: { name: 'Ferrari 488 GTE', carClass: 'GTE' },
  porsche911rsr: { name: 'Porsche 911 RSR', carClass: 'GTE' },
  corvettec8r: { name: 'Chevrolet Corvette C8.R', carClass: 'GTE' },
  // Prototypes
  dallarap217: { name: 'Dallara P217', carClass: 'LMP2' },
  bmwlmdh: { name: 'BMW M Hybrid V8', carClass: 'GTP' },
  porsche963gtp: { name: 'Porsche 963', carClass: 'GTP' },
  cadillacvseriesrgtp: { name: 'Cadillac V-Series.R', carClass: 'GTP' },
  acuragtp: { name: 'Acura ARX-06', carClass: 'GTP' },
  amvalkyriegtp: { name: 'Aston Martin Valkyrie AMR-LMH', carClass: 'GTP' },
  ligierjsp320: { name: 'Ligier JS P320', carClass: 'LMP3' },
  ferrari499p: { name: 'Ferrari 499P', carClass: 'GTP' },
  // Open wheel
  indycar2012: { name: 'Dallara IR18', carClass: 'IndyCar' },
  dallarair18: { name: 'Dallara IR18', carClass: 'IndyCar' },
  dallaradw12: { name: 'Dallara DW12', carClass: 'IndyCar' },
  dallarair01: { name: 'Dallara iR-01', carClass: 'IndyCar' },
  'superformulasf23\\honda': { name: 'Super Formula SF23 Honda', carClass: 'Formula' },
  'superformulasf23\\toyota': { name: 'Super Formula SF23 Toyota', carClass: 'Formula' },
  formularenault35: { name: 'Formula Renault 3.5', carClass: 'Formula' },
  formularenault20: { name: 'Formula Renault 2.0', carClass: 'Formula' },
  dallaraf3: { name: 'Dallara F3', carClass: 'Formula' },
  rt2000: { name: 'Skip Barber Formula 2000', carClass: 'Formula' },
  lotus49: { name: 'Lotus 49', carClass: 'Formula' },
  lotus79: { name: 'Lotus 79', carClass: 'Formula' },
  // Road cars / Mazda / Skip Barber
  mazdamx5: { name: 'Mazda MX-5 Cup', carClass: 'MX-5' },
  skipbarber: { name: 'Skip Barber Formula 2000', carClass: 'Formula' },
  // Stock / oval road (still road course capable)
  nascarcup: { name: 'NASCAR Cup Series Next Gen', carClass: 'NASCAR' },
};

export const TRACKS: string[] = [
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
  const variants = [normalized, normalized.replace(/\\/g, '/'), normalized.replace(/\//g, '\\')];
  for (const variant of variants) {
    const exact = CAR_CATALOG[variant];
    if (exact) return exact;
  }

  if (/formula|lotus|indy|f1|gp/i.test(normalized) && !/gt3|gte/i.test(normalized)) {
    return { name: prettyName(normalized.split(/[\\/]/).pop() || 'Formula car'), carClass: 'Open wheel' };
  }
  const leaf = normalized.split(/[\\/]/).pop() || normalized;
  return { name: prettyName(leaf), carClass: 'Custom' };
}

export function trackFromFileName(fileName: string): string {
  const base = fileName.replace(/\.[^.]+$/, '').trim();
  if (!base || /^default$/i.test(base)) return 'Imported setup';
  return base.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();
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
