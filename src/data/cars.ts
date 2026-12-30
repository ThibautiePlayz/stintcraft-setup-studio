export interface CarInfo {
  name: string;
  carClass: string;
}

export const CAR_CATALOG: Record<string, CarInfo> = {
  ferrarievogt3: { name: 'Ferrari 488 GT3 Evo', carClass: 'GT3' },
  mercedesamgevogt3: { name: 'Mercedes-AMG GT3 Evo', carClass: 'GT3' },
  porsche911rgt3: { name: 'Porsche 911 GT3 R', carClass: 'GT3' },
  c8rvettegte: { name: 'Chevrolet Corvette Z06 GT3.R', carClass: 'GT3' },
  dallarap217: { name: 'Dallara P217', carClass: 'LMP2' },
  bmwlmdh: { name: 'BMW M Hybrid V8', carClass: 'GTP' },
  porsche963gtp: { name: 'Porsche 963', carClass: 'GTP' },
  cadillacvseriesrgtp: { name: 'Cadillac V-Series.R', carClass: 'GTP' },
  mclarenmp4_12c: { name: 'McLaren MP4-12C GT3', carClass: 'GT3' },
  audir8lms2016: { name: 'Audi R8 LMS', carClass: 'GT3' },
  lamborghinihuracangt3: { name: 'Lamborghini Huracán GT3', carClass: 'GT3' },
  fordgt2017: { name: 'Ford GT', carClass: 'GTE' },
  ferrari488gte: { name: 'Ferrari 488 GTE', carClass: 'GTE' },
  indycar2012: { name: 'Dallara IR18', carClass: 'IndyCar' },
};

function prettyName(value: string): string {
  return value
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function resolveCar(carPath: string): CarInfo {
  const normalized = carPath.toLowerCase().replace(/^cars[\\/]/, '').replace(/\.sto$/, '');
  const exact = CAR_CATALOG[normalized];
  if (exact) return exact;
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
