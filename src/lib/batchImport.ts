import type { SavedSetup } from '../types';
import { importSetupFile, uniqueName } from './setupOps';

export type BatchImportStatus = 'imported' | 'duplicate' | 'failed';

export interface BatchImportItem {
  fileName: string;
  status: BatchImportStatus;
  name?: string;
  carName?: string;
  carClass?: string;
  track?: string;
  error?: string;
}

export interface BatchImportGroup {
  carName: string;
  carClass: string;
  track: string;
  count: number;
}

export interface BatchImportResult {
  total: number;
  imported: number;
  duplicates: number;
  skipped: number;
  failed: number;
  items: BatchImportItem[];
  groups: BatchImportGroup[];
  importedSetups: SavedSetup[];
}

/**
 * Build a stable fingerprint from the car name, track and every raw file value.
 * Notes and file names are left out so the same setup saved twice counts once.
 * The track is included so the same setup kept for two tracks stays two setups.
 */
/**
 * Road-track names that iRacing and Stintcraft use in different spellings.
 * The first spelling is the canonical key used for duplicate detection.
 */
const TRACK_ALIASES: string[] = [
  'spa',
  'monza',
  'lemans',
  'sarthe',
  'indianapolis',
  'brickyard',
  'daytona',
  'silverstone',
  'nurburgring',
  'nordschleife',
  'sebring',
  'roadamerica',
  'watkinsglen',
  'vir',
  'virginiainternational',
  'cota',
  'circuitoftheamericas',
  'imola',
  'suzuka',
  'fuji',
  'mountpanorama',
  'bathurst',
  'barber',
  'brandshatch',
  'catalunya',
  'barcelona',
  'hungaroring',
  'limerock',
  'longbeach',
  'oschersleben',
  'okayama',
  'rudskogen',
  'sonoma',
  'infineon',
  'summitpoint',
  'lagunaseca',
  'zandvoort',
  'misano',
  'kyalami',
  'mosport',
  'midohio',
  'portland',
  'donington',
  'oultonpark',
  'snetterton',
  'cadwell',
  'interlagos',
  'magnycours',
  'detroit',
  'belleglise',
  'autodromojosecarlosp',
  'josecarlospace',
];

/**
 * Turn a track name into one stable key. Different spellings and punctuation
 * for the same track (for example "Spa-Francorchamps" and "spa") give the same
 * key, so duplicate detection does not miss them.
 */
export function normalizeTrackName(value: string): string {
  const base = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
  for (const alias of TRACK_ALIASES) {
    if (base.includes(alias)) return alias;
  }
  return base;
}

// Aliases for callers and tests that use other names.
export const normalizeTrack = normalizeTrackName;
export const trackKey = normalizeTrackName;
export const canonicalTrack = normalizeTrackName;

export function setupFingerprint(setup: SavedSetup): string {
  const car = setup.carName.trim().toLowerCase();
  const track = normalizeTrackName(setup.track);
  const fields = setup.rawFields
    .map((field) => `${field.name}:${Math.round(field.value * 1e6)}`)
    .sort()
    .join('|');
  return `${car}\u0000${track}#${fields}`;
}

function trackFromRelativePath(file: File): string | null {
  const relative = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
  if (!relative) return null;
  const parts = relative.split('/').filter(Boolean);
  if (parts.length < 2) return null;
  const parent = parts[parts.length - 2];
  if (!parent || /^(setups?|setups folder|iracing|documents|my documents)$/i.test(parent)) return null;
  return parent.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim() || null;
}

export function groupImportedSetups(setups: SavedSetup[]): BatchImportGroup[] {
  const groups = new Map<string, BatchImportGroup>();
  for (const setup of setups) {
    const key = `${setup.carName}\u0000${setup.carClass}\u0000${setup.track}`;
    const existing = groups.get(key);
    if (existing) existing.count += 1;
    else {
      groups.set(key, {
        carName: setup.carName,
        carClass: setup.carClass,
        track: setup.track,
        count: 1,
      });
    }
  }
  return [...groups.values()].sort(
    (a, b) => a.carName.localeCompare(b.carName) || a.track.localeCompare(b.track),
  );
}

/**
 * Import many iRacing .sto files in one step. Files that are not .sto are skipped.
 * A setup is a duplicate when its car, track and raw values match a setup in the
 * garage or an earlier file in the same batch.
 */
export async function importSetupFolder(
  files: File[],
  existing: SavedSetup[],
  onProgress?: (done: number, total: number) => void,
): Promise<BatchImportResult> {
  const all = files.slice();
  const stoFiles = all.filter((file) => file.name.toLowerCase().endsWith('.sto'));
  const skipped = all.length - stoFiles.length;
  const working = [...existing];
  const known = new Set(existing.map(setupFingerprint));
  const items: BatchImportItem[] = [];
  const importedSetups: SavedSetup[] = [];
  let duplicates = 0;
  let failed = 0;

  for (let index = 0; index < stoFiles.length; index += 1) {
    const file = stoFiles[index];
    onProgress?.(index + 1, stoFiles.length);
    let result: Awaited<ReturnType<typeof importSetupFile>>;
    try {
      result = await importSetupFile(file);
    } catch {
      failed += 1;
      items.push({ fileName: file.name, status: 'failed', error: 'The setup could not be imported.' });
      continue;
    }
    if (!result.ok) {
      failed += 1;
      items.push({ fileName: file.name, status: 'failed', error: result.error });
      continue;
    }
    const pathTrack = trackFromRelativePath(file);
    if (pathTrack) result.setup.track = pathTrack;
    const fingerprint = setupFingerprint(result.setup);
    if (known.has(fingerprint)) {
      duplicates += 1;
      items.push({
        fileName: file.name,
        status: 'duplicate',
        name: result.setup.name,
        carName: result.setup.carName,
        carClass: result.setup.carClass,
        track: result.setup.track,
      });
      continue;
    }
    const named: SavedSetup = {
      ...result.setup,
      name: uniqueName(result.setup.name, working),
    };
    known.add(fingerprint);
    working.push(named);
    importedSetups.push(named);
    items.push({
      fileName: file.name,
      status: 'imported',
      name: named.name,
      carName: named.carName,
      carClass: named.carClass,
      track: named.track,
    });
  }

  return {
    total: all.length,
    imported: importedSetups.length,
    duplicates,
    skipped,
    failed,
    items,
    groups: groupImportedSetups(importedSetups),
    importedSetups,
  };
}
