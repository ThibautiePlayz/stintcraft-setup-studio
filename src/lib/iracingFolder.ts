import type { SavedSetup } from '../types';
import { buildStoExport, exportBaseName } from './setupOps';

/**
 * Save a setup directly into the iRacing setups folder.
 *
 * iRacing stores setups as Documents/iRacing/setups/<car folder>/<track folder>/<name>.sto.
 * The user picks the setups folder once. The browser keeps that folder handle in
 * IndexedDB and the app matches the car and track folder by name on later saves.
 * Uses the File System Access API (Chrome and Edge on desktop).
 */

export interface DirHandle {
  kind: 'directory';
  name: string;
  queryPermission?(descriptor: { mode: 'read' | 'readwrite' }): Promise<PermissionState>;
  requestPermission?(descriptor: { mode: 'read' | 'readwrite' }): Promise<PermissionState>;
  getDirectoryHandle(name: string, options?: { create?: boolean }): Promise<DirHandle>;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FileHandle>;
  values(): AsyncIterableIterator<DirHandle | FileHandle>;
}

export interface FileHandle {
  kind: 'file';
  name: string;
  createWritable(): Promise<WritableFile>;
}

export interface WritableFile {
  write(data: Uint8Array | ArrayBuffer | Blob | string): Promise<void>;
  close(): Promise<void>;
}

type DirectoryPicker = (options?: {
  id?: string;
  mode?: 'read' | 'readwrite';
  startIn?: 'desktop' | 'documents' | 'downloads' | 'music' | 'pictures' | 'videos';
}) => Promise<DirHandle>;

export type IracingFolderErrorCode =
  | 'unsupported'
  | 'cancelled'
  | 'permission'
  | 'empty'
  | 'write';

export class IracingFolderError extends Error {
  code: IracingFolderErrorCode;
  constructor(code: IracingFolderErrorCode, message: string) {
    super(message);
    this.name = 'IracingFolderError';
    this.code = code;
  }
}

function getPicker(): DirectoryPicker | null {
  if (typeof window === 'undefined') return null;
  const picker = (window as unknown as { showDirectoryPicker?: DirectoryPicker }).showDirectoryPicker;
  return typeof picker === 'function' ? picker.bind(window) : null;
}

export function supportsIracingFolder(): boolean {
  return getPicker() !== null;
}

// ---- Folder name matching (pure helpers, covered by tests) ----

const STOP_WORDS = new Set([
  'the',
  'of',
  'de',
  'du',
  'des',
  'la',
  'le',
  'les',
  'circuit',
  'raceway',
  'speedway',
  'international',
  'autodromo',
  'nazionale',
  'park',
  'road',
  'course',
  'full',
  'gp',
  'grand',
  'prix',
  'motorsport',
  'raceway',
]);

export function normalizeFolderName(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function nameTokens(name: string): string[] {
  return name
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

/** Score how well an existing folder name matches the setup's names. */
export function scoreFolderName(folderName: string, candidates: string[]): number {
  const folder = normalizeFolderName(folderName);
  if (!folder) return 0;
  const folderTokens = nameTokens(folderName);
  let best = 0;
  for (const candidate of candidates) {
    const clean = normalizeFolderName(candidate);
    if (!clean) continue;
    if (clean === folder) {
      best = Math.max(best, 100);
      continue;
    }
    if (folder.length >= 3 && clean.includes(folder)) {
      best = Math.max(best, 60 + Math.min(10, folder.length));
      continue;
    }
    if (clean.length >= 5 && folder.includes(clean)) {
      best = Math.max(best, 60 + Math.min(10, clean.length));
      continue;
    }
    const candidateTokens = nameTokens(candidate);
    let matches = 0;
    for (const token of candidateTokens) {
      if (folderTokens.includes(token) || (token.length >= 4 && folder.includes(token))) matches += 1;
    }
    if (matches > 0) best = Math.max(best, 20 * matches);
  }
  return best;
}

/**
 * Pick the best existing folder for the candidates. A remembered folder wins
 * when it still exists. Returns null when nothing matches well enough.
 */
export function bestFolderMatch(
  folders: string[],
  candidates: string[],
  remembered?: string | null,
): string | null {
  if (remembered) {
    const hit = folders.find((folder) => folder.toLowerCase() === remembered.toLowerCase());
    if (hit) return hit;
  }
  let best: string | null = null;
  let bestScore = 0;
  for (const folder of folders) {
    const score = scoreFolderName(folder, candidates);
    if (score > bestScore || (score === bestScore && score > 0 && best && folder.length < best.length)) {
      best = folder;
      bestScore = score;
    }
  }
  return bestScore > 0 ? best : null;
}

export function folderNameFromName(name: string, fallback: string): string {
  const clean = normalizeFolderName(name);
  return clean || fallback;
}

function trackCandidates(setup: SavedSetup): string[] {
  const list = [setup.track];
  if (setup.source?.fileName) list.push(setup.source.fileName.replace(/\.[^.]+$/, ''));
  if (setup.name) list.push(setup.name);
  return list.filter((value): value is string => typeof value === 'string' && value.trim().length > 0);
}

function carCandidates(setup: SavedSetup): string[] {
  return [setup.carName, setup.stoMeta?.carPath, setup.carId].filter(
    (value): value is string => typeof value === 'string' && value.trim().length > 0,
  );
}

// ---- Folder handle storage ----

const DB_NAME = 'stintcraft-fs';
const DB_STORE = 'handles';
const ROOT_KEY = 'iracing-setups-root';
const FOLDER_MAP_KEY = 'stintcraft.iracingFolders.v1';

let memoryRoot: DirHandle | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(DB_STORE)) {
          request.result.createObjectStore(DB_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function storeRoot(handle: DirHandle): Promise<void> {
  memoryRoot = handle;
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(DB_STORE, 'readwrite');
      tx.objectStore(DB_STORE).put(handle, ROOT_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
  db.close();
}

async function readStoredRoot(): Promise<DirHandle | null> {
  if (memoryRoot) return memoryRoot;
  const db = await openDb();
  if (!db) return null;
  const handle = await new Promise<DirHandle | null>((resolve) => {
    try {
      const tx = db.transaction(DB_STORE, 'readonly');
      const request = tx.objectStore(DB_STORE).get(ROOT_KEY);
      request.onsuccess = () => resolve((request.result as DirHandle | undefined) ?? null);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  db.close();
  memoryRoot = handle;
  return handle;
}

async function forgetStoredRoot(): Promise<void> {
  memoryRoot = null;
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(DB_STORE, 'readwrite');
      tx.objectStore(DB_STORE).delete(ROOT_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
  db.close();
}

interface FolderMap {
  car: Record<string, string>;
  track: Record<string, string>;
}

function readFolderMap(): FolderMap {
  try {
    const raw = window.localStorage.getItem(FOLDER_MAP_KEY);
    if (!raw) return { car: {}, track: {} };
    const parsed = JSON.parse(raw) as Partial<FolderMap>;
    return {
      car: parsed.car && typeof parsed.car === 'object' ? parsed.car : {},
      track: parsed.track && typeof parsed.track === 'object' ? parsed.track : {},
    };
  } catch {
    return { car: {}, track: {} };
  }
}

function writeFolderMap(map: FolderMap): void {
  try {
    window.localStorage.setItem(FOLDER_MAP_KEY, JSON.stringify(map));
  } catch {
    // Remembering folder names is a convenience only.
  }
}

function carMapKey(setup: SavedSetup): string {
  return normalizeFolderName(setup.stoMeta?.carPath || setup.carId || setup.carName) || 'car';
}

function trackMapKey(setup: SavedSetup): string {
  return normalizeFolderName(setup.track) || 'track';
}

// ---- Folder operations ----

async function listSubfolders(dir: DirHandle): Promise<string[]> {
  const names: string[] = [];
  try {
    for await (const entry of dir.values()) {
      if (entry.kind === 'directory') names.push(entry.name);
    }
  } catch {
    return [];
  }
  return names.sort((a, b) => a.localeCompare(b));
}

async function pickRoot(): Promise<DirHandle> {
  const picker = getPicker();
  if (!picker) {
    throw new IracingFolderError(
      'unsupported',
      'This browser cannot write to a folder. Open the site in Chrome or Edge, or export the .sto file.',
    );
  }
  let handle: DirHandle;
  try {
    handle = await picker({ id: 'stintcraft-iracing-setups', mode: 'readwrite', startIn: 'documents' });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new IracingFolderError('cancelled', 'Folder selection was cancelled.');
    }
    throw new IracingFolderError(
      'permission',
      'The folder could not be opened. Pick your iRacing setups folder (Documents/iRacing/setups) and allow file changes.',
    );
  }
  await storeRoot(handle);
  return handle;
}

async function ensureWritable(root: DirHandle): Promise<void> {
  try {
    const state = (await root.queryPermission?.({ mode: 'readwrite' })) ?? 'granted';
    if (state === 'granted') return;
    const asked = (await root.requestPermission?.({ mode: 'readwrite' })) ?? 'denied';
    if (asked === 'granted') return;
  } catch {
    // Fall through to the write attempt below.
  }
  await forgetStoredRoot();
  throw new IracingFolderError(
    'permission',
    'Stintcraft needs permission to change files in your iRacing setups folder. Click Save to iRacing folder again and allow the change.',
  );
}

export interface IracingSaveResult {
  rootName: string;
  carFolder: string;
  trackFolder: string;
  fileName: string;
  relativePath: string;
  replaced: boolean;
  createdCarFolder: boolean;
  createdTrackFolder: boolean;
}

export async function saveSetupToIracingFolder(setup: SavedSetup): Promise<IracingSaveResult> {
  if (!getPicker()) {
    throw new IracingFolderError(
      'unsupported',
      'This browser cannot write to a folder. Open the site in Chrome or Edge, or export the .sto file.',
    );
  }
  if (!setup.stoMeta || !setup.rawFields.length) {
    throw new IracingFolderError('empty', 'This setup has no STO fields to save. Import an iRacing .sto file first.');
  }

  const bytes = await buildStoExport(setup);
  const fileName = `${exportBaseName(setup)}.sto`;

  let root = await readStoredRoot();
  if (!root) root = await pickRoot();
  await ensureWritable(root);

  const map = readFolderMap();
  try {
    // Car folder: <setups>/<car folder>
    const carFolders = await listSubfolders(root);
    const matchedCar = bestFolderMatch(carFolders, carCandidates(setup), map.car[carMapKey(setup)]);
    const carFolder = matchedCar ?? folderNameFromName(setup.stoMeta.carPath || setup.carId || setup.carName, 'car');
    const createdCarFolder = matchedCar === null;
    const carDir = await root.getDirectoryHandle(carFolder, { create: true });

    // Track folder: <setups>/<car folder>/<track folder>
    const trackFolders = await listSubfolders(carDir);
    const matchedTrack = bestFolderMatch(trackFolders, trackCandidates(setup), map.track[trackMapKey(setup)]);
    const trackFolder = matchedTrack ?? folderNameFromName(setup.track, 'track');
    const createdTrackFolder = matchedTrack === null;
    const trackDir = await carDir.getDirectoryHandle(trackFolder, { create: true });

    let replaced = false;
    try {
      await trackDir.getFileHandle(fileName);
      replaced = true;
    } catch {
      replaced = false;
    }
    const fileHandle = await trackDir.getFileHandle(fileName, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(bytes);
    await writable.close();

    map.car[carMapKey(setup)] = carFolder;
    map.track[trackMapKey(setup)] = trackFolder;
    writeFolderMap(map);

    return {
      rootName: root.name,
      carFolder,
      trackFolder,
      fileName,
      relativePath: `${carFolder}/${trackFolder}/${fileName}`,
      replaced,
      createdCarFolder,
      createdTrackFolder,
    };
  } catch (error) {
    if (error instanceof IracingFolderError) throw error;
    await forgetStoredRoot();
    throw new IracingFolderError(
      'write',
      'The setup could not be written to the iRacing folder. Make sure you picked the iRacing setups folder (Documents/iRacing/setups), then try again.',
    );
  }
}

/** Test hook: forget the remembered folder handle. */
export async function resetIracingFolderState(): Promise<void> {
  await forgetStoredRoot();
  try {
    window.localStorage.removeItem(FOLDER_MAP_KEY);
  } catch {
    // Ignore storage errors.
  }
}
