import { resolveCar, resolveTrack, trackFromFileName } from '../data/cars';
import type { SavedSetup } from '../types';
import { buildStoExport, exportBaseName } from './setupOps';
import { decodeSto } from './sto';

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
    'Stintcraft needs permission to change files in your iRacing setups folder. Try the save again and allow the change.',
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

// ---- Auto Drop: upload .sto files and post them into the car/track folder ----

export interface DropSetupPreview {
  fileName: string;
  carPath: string;
  carName: string;
  carClass: string;
  track: string;
  trackKnown: boolean;
  error: string | null;
}

export interface IracingDropItem {
  fileName: string;
  carName: string;
  track: string;
  carFolder: string;
  trackFolder: string;
  relativePath: string;
  status: 'saved' | 'replaced' | 'failed';
  error: string | null;
}

export interface IracingDropResult {
  rootName: string;
  items: IracingDropItem[];
  saved: number;
  replaced: number;
  failed: number;
}

export interface DropSetupInput {
  fileName: string;
  bytes: Uint8Array;
  relativePath?: string;
}

export interface DropSetupEntry {
  fileName: string;
  bytes: Uint8Array;
  track: string;
}

/** Find a track from a dropped setup's folder path first, then its file name. */
export function trackGuessForDrop(
  fileName: string,
  relativePath?: string,
): { track: string; known: boolean } {
  const parts = (relativePath ?? '').split('/').filter(Boolean);
  if (parts.length >= 2) {
    const parent = parts[parts.length - 2];
    const fromFolder = resolveTrack(parent);
    if (fromFolder) return { track: fromFolder, known: true };
  }
  const fromName = trackFromFileName(fileName);
  const resolved = resolveTrack(fromName);
  return resolved ? { track: resolved, known: true } : { track: fromName, known: false };
}

/** Read uploaded .sto bytes and report the car and guessed track before posting. */
export async function previewDroppedSetup(input: DropSetupInput): Promise<DropSetupPreview> {
  const guess = trackGuessForDrop(input.fileName, input.relativePath);
  const base: DropSetupPreview = {
    fileName: input.fileName,
    carPath: '',
    carName: 'Unknown car',
    carClass: '',
    track: guess.track,
    trackKnown: guess.known,
    error: null,
  };
  if (!/\.sto$/i.test(input.fileName)) {
    return { ...base, error: 'Not a .sto setup file.' };
  }
  try {
    const decoded = await decodeSto(input.bytes);
    const car = resolveCar(decoded.carPath);
    return { ...base, carPath: decoded.carPath, carName: car.name, carClass: car.carClass };
  } catch (error) {
    return {
      ...base,
      error: error instanceof Error ? error.message : 'This setup could not be read.',
    };
  }
}

/** Connect (or reconnect) the iRacing setups root folder for Auto Drop. */
export async function connectIracingFolder(): Promise<string> {
  if (!getPicker()) {
    throw new IracingFolderError(
      'unsupported',
      'This browser cannot write to a folder. Open Auto Drop in Chrome or Edge on desktop.',
    );
  }
  let root = await readStoredRoot();
  if (!root) root = await pickRoot();
  await ensureWritable(root);
  return root.name;
}

/** Name of the iRacing setups folder saved in this browser, if any. */
export async function storedIracingFolderName(): Promise<string | null> {
  const root = await readStoredRoot();
  return root?.name ?? null;
}

function stoCarPathKey(carPath: string): string {
  return carPath.trim().replace(/^cars[\\/]+/i, '').replace(/\.sto$/i, '');
}

/**
 * Write uploaded .sto files into <setups>/<car folder>/<track folder>/<file>.
 * Existing folder spellings and remembered car/track folders are reused.
 */
export async function postSetupsToIracingFolder(
  entries: DropSetupEntry[],
  onProgress?: (done: number, total: number) => void,
): Promise<IracingDropResult> {
  if (!getPicker()) {
    throw new IracingFolderError(
      'unsupported',
      'This browser cannot write to a folder. Open Auto Drop in Chrome or Edge on desktop.',
    );
  }
  let root = await readStoredRoot();
  if (!root) root = await pickRoot();
  await ensureWritable(root);

  const map = readFolderMap();
  let carFolders = await listSubfolders(root);
  const trackFoldersByCar = new Map<string, string[]>();
  const items: IracingDropItem[] = [];
  const total = entries.length;

  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    const fileName = entry.fileName;
    const fail = (error: string): IracingDropItem => ({
      fileName,
      carName: '',
      track: entry.track || 'Not recognized',
      carFolder: '',
      trackFolder: '',
      relativePath: '',
      status: 'failed',
      error,
    });
    try {
      if (!/\.sto$/i.test(fileName)) {
        items.push(fail('Not a .sto setup file.'));
        continue;
      }
      const trackFinal = resolveTrack(entry.track);
      if (!trackFinal) {
        items.push(fail('Track not recognized. Choose a track for this file first.'));
        continue;
      }

      const bytes = entry.bytes;
      const decoded = await decodeSto(bytes);
      const car = resolveCar(decoded.carPath);
      const carKey = stoCarPathKey(decoded.carPath);
      const mapCarKey = normalizeFolderName(decoded.carPath || car.name) || 'car';
      const matchedCar = bestFolderMatch(
        carFolders,
        [car.name, decoded.carPath, carKey],
        map.car[mapCarKey],
      );
      const carFolder = matchedCar ?? folderNameFromName(carKey || car.name, 'car');
      if (!matchedCar) carFolders = [...carFolders, carFolder].sort((a, b) => a.localeCompare(b));
      const carDir = await root.getDirectoryHandle(carFolder, { create: true });

      const carLookup = carFolder.toLowerCase();
      let trackFolders = trackFoldersByCar.get(carLookup);
      if (!trackFolders) {
        trackFolders = await listSubfolders(carDir);
        trackFoldersByCar.set(carLookup, trackFolders);
      }
      const trackMapKey = normalizeFolderName(trackFinal) || 'track';
      const baseName = fileName.replace(/\.[^.]+$/, '');
      const matchedTrack = bestFolderMatch(
        trackFolders,
        [trackFinal, baseName],
        map.track[trackMapKey],
      );
      const trackFolder = matchedTrack ?? folderNameFromName(trackFinal, 'track');
      if (!matchedTrack) trackFolders.push(trackFolder);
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

      map.car[mapCarKey] = carFolder;
      map.track[trackMapKey] = trackFolder;
      items.push({
        fileName,
        carName: car.name,
        track: trackFinal,
        carFolder,
        trackFolder,
        relativePath: `${carFolder}/${trackFolder}/${fileName}`,
        status: replaced ? 'replaced' : 'saved',
        error: null,
      });
    } catch (error) {
      items.push(fail(error instanceof Error ? error.message : 'The setup could not be written.'));
    }
    onProgress?.(index + 1, total);
  }

  writeFolderMap(map);
  const saved = items.filter((item) => item.status === 'saved').length;
  const replaced = items.filter((item) => item.status === 'replaced').length;
  const failed = items.filter((item) => item.status === 'failed').length;
  return { rootName: root.name, items, saved, replaced, failed };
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
