import { resolveCar, trackFromFileName } from '../data/cars';
import { lmuTrackCandidates, lmuTrackFolder, resolveLmuTrack } from '../data/lmuCatalog';
import type { SavedSetup } from '../types';
import { buildSvmExport, exportBaseName } from './setupOps';
import { parseSvm } from './svm';
import {
  bestFolderMatch,
  normalizeFolderName,
  type DirHandle,
  type IracingDropItem,
  type IracingDropResult,
  type IracingFolderErrorCode,
} from './iracingFolder';

/**
 * Save a setup into the Le Mans Ultimate Settings folder.
 *
 * LMU stores setups as UserData/player/Settings/<track folder>/<name>.svm.
 * There is no car folder. The browser keeps the Settings folder handle in
 * IndexedDB and matches track folders by name on later saves.
 */

type DirectoryPicker = (options?: {
  id?: string;
  mode?: 'read' | 'readwrite';
  startIn?: 'desktop' | 'documents' | 'downloads' | 'music' | 'pictures' | 'videos';
}) => Promise<DirHandle>;

export type LmuFolderErrorCode = IracingFolderErrorCode;

export class LmuFolderError extends Error {
  code: LmuFolderErrorCode;
  constructor(code: LmuFolderErrorCode, message: string) {
    super(message);
    this.name = 'LmuFolderError';
    this.code = code;
  }
}

function getPicker(): DirectoryPicker | null {
  if (typeof window === 'undefined') return null;
  const picker = (window as unknown as { showDirectoryPicker?: DirectoryPicker }).showDirectoryPicker;
  return typeof picker === 'function' ? picker.bind(window) : null;
}

export function supportsLmuFolder(): boolean {
  return getPicker() !== null;
}

const DB_NAME = 'stintcraft-fs';
const DB_STORE = 'handles';
const ROOT_KEY = 'lmu-settings-root';
const FOLDER_MAP_KEY = 'stintcraft.lmuFolders.v1';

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

function readTrackMap(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(FOLDER_MAP_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function writeTrackMap(map: Record<string, string>): void {
  try {
    window.localStorage.setItem(FOLDER_MAP_KEY, JSON.stringify(map));
  } catch {
    // Remembering folder names is a convenience only.
  }
}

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
    throw new LmuFolderError(
      'unsupported',
      'This browser cannot write to a folder. Open the site in Chrome or Edge, or export the .svm file.',
    );
  }
  let handle: DirHandle;
  try {
    handle = await picker({ id: 'stintcraft-lmu-settings', mode: 'readwrite', startIn: 'documents' });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new LmuFolderError('cancelled', 'Folder selection was cancelled.');
    }
    throw new LmuFolderError(
      'permission',
      'The folder could not be opened. Pick Le Mans Ultimate UserData/player/Settings and allow file changes.',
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
  throw new LmuFolderError(
    'permission',
    'Stintcraft needs permission to change files in your LMU Settings folder. Try the save again and allow the change.',
  );
}

function trackMapKey(track: string): string {
  return normalizeFolderName(resolveLmuTrack(track) ?? track) || 'track';
}

function trackCandidates(track: string): string[] {
  return [track, ...lmuTrackCandidates(track)];
}

export interface LmuSaveResult {
  rootName: string;
  carFolder: '';
  trackFolder: string;
  fileName: string;
  relativePath: string;
  replaced: boolean;
  createdCarFolder: false;
  createdTrackFolder: boolean;
}

export async function saveSetupToLmuFolder(setup: SavedSetup): Promise<LmuSaveResult> {
  if (!getPicker()) {
    throw new LmuFolderError(
      'unsupported',
      'This browser cannot write to a folder. Open the site in Chrome or Edge, or export the .svm file.',
    );
  }
  if (!setup.svmMeta || !setup.rawFields.length) {
    throw new LmuFolderError('empty', 'This setup has no .svm fields to save. Import an LMU .svm file first.');
  }

  const bytes = buildSvmExport(setup);
  const fileName = `${exportBaseName(setup)}.svm`;

  let root = await readStoredRoot();
  if (!root) root = await pickRoot();
  await ensureWritable(root);

  const map = readTrackMap();
  try {
    const trackFolders = await listSubfolders(root);
    const matched = bestFolderMatch(trackFolders, trackCandidates(setup.track), map[trackMapKey(setup.track)]);
    const trackFolder = matched ?? lmuTrackFolder(setup.track);
    const trackDir = await root.getDirectoryHandle(trackFolder, { create: true });

    let replaced = false;
    try {
      await trackDir.getFileHandle(fileName);
      replaced = true;
    } catch {
      replaced = false;
    }
    const fileHandle = await trackDir.getFileHandle(fileName, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(bytes as unknown as Uint8Array);
    await writable.close();

    map[trackMapKey(setup.track)] = trackFolder;
    writeTrackMap(map);

    return {
      rootName: root.name,
      carFolder: '',
      trackFolder,
      fileName,
      relativePath: `${trackFolder}/${fileName}`,
      replaced,
      createdCarFolder: false,
      createdTrackFolder: matched === null,
    };
  } catch (error) {
    if (error instanceof LmuFolderError) throw error;
    await forgetStoredRoot();
    throw new LmuFolderError(
      'write',
      'The setup could not be written to the LMU Settings folder. Make sure you picked UserData/player/Settings, then try again.',
    );
  }
}

// ---- Auto Drop ----

export interface LmuDropPreview {
  fileName: string;
  carPath: string;
  carName: string;
  carClass: string;
  track: string;
  trackKnown: boolean;
  error: string | null;
}

export interface LmuDropInput {
  fileName: string;
  bytes: Uint8Array;
  relativePath?: string;
}

export interface LmuDropEntry {
  fileName: string;
  bytes: Uint8Array;
  track: string;
}

/** Find a track from a dropped .svm folder path first, then its file name. */
export function trackGuessForLmuDrop(
  fileName: string,
  relativePath?: string,
): { track: string; known: boolean } {
  const parts = (relativePath ?? '').split('/').filter(Boolean);
  // Ignore the root Settings folder name if a whole Settings folder is dropped.
  for (let index = parts.length - 2; index >= 0; index -= 1) {
    const resolved = resolveLmuTrack(parts[index]);
    if (resolved) return { track: resolved, known: true };
  }
  const fromName = trackFromFileName(fileName);
  const resolved = resolveLmuTrack(fromName);
  return resolved ? { track: resolved, known: true } : { track: fromName, known: false };
}

/** Read uploaded .svm text and report the car and guessed track before posting. */
export function previewDroppedLmuSetup(input: LmuDropInput): LmuDropPreview {
  const guess = trackGuessForLmuDrop(input.fileName, input.relativePath);
  const base: LmuDropPreview = {
    fileName: input.fileName,
    carPath: '',
    carName: 'Unknown car',
    carClass: '',
    track: guess.track,
    trackKnown: guess.known,
    error: null,
  };
  if (!/\.svm$/i.test(input.fileName)) {
    return { ...base, error: 'Not a .svm setup file.' };
  }
  try {
    const text = new TextDecoder('utf-8').decode(input.bytes);
    const parsed = parseSvm(text);
    if (!parsed.fields.length || !parsed.vehicleClass) {
      return { ...base, error: 'This file has no LMU setup data.' };
    }
    const car = resolveCar(parsed.vehicleClass);
    return { ...base, carPath: parsed.vehicleClass, carName: car.name, carClass: car.carClass };
  } catch (error) {
    return {
      ...base,
      error: error instanceof Error ? error.message : 'This setup could not be read.',
    };
  }
}

export async function connectLmuFolder(): Promise<string> {
  if (!getPicker()) {
    throw new LmuFolderError(
      'unsupported',
      'This browser cannot write to a folder. Open Auto Drop in Chrome or Edge on desktop.',
    );
  }
  let root = await readStoredRoot();
  if (!root) root = await pickRoot();
  await ensureWritable(root);
  return root.name;
}

export async function storedLmuFolderName(): Promise<string | null> {
  const root = await readStoredRoot();
  return root?.name ?? null;
}

/**
 * Write uploaded .svm files into <Settings>/<track folder>/<file>.svm.
 * Existing track folder spellings and remembered track folders are reused.
 */
export async function postSetupsToLmuFolder(
  entries: LmuDropEntry[],
  onProgress?: (done: number, total: number) => void,
): Promise<IracingDropResult> {
  if (!getPicker()) {
    throw new LmuFolderError(
      'unsupported',
      'This browser cannot write to a folder. Open Auto Drop in Chrome or Edge on desktop.',
    );
  }
  let root = await readStoredRoot();
  if (!root) root = await pickRoot();
  await ensureWritable(root);

  const map = readTrackMap();
  let trackFolders = await listSubfolders(root);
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
      if (!/\.svm$/i.test(fileName)) {
        items.push(fail('Not a .svm setup file.'));
        continue;
      }
      const trackFinal = resolveLmuTrack(entry.track);
      if (!trackFinal) {
        items.push(fail('Track not recognized. Choose a track for this file first.'));
        continue;
      }
      const trackMap = trackMapKey(trackFinal);
      const matched = bestFolderMatch(trackFolders, trackCandidates(trackFinal), map[trackMap]);
      const trackFolder = matched ?? lmuTrackFolder(trackFinal);
      if (!matched) trackFolders = [...trackFolders, trackFolder].sort((a, b) => a.localeCompare(b));
      const trackDir = await root.getDirectoryHandle(trackFolder, { create: true });

      let replaced = false;
      try {
        await trackDir.getFileHandle(fileName);
        replaced = true;
      } catch {
        replaced = false;
      }
      const fileHandle = await trackDir.getFileHandle(fileName, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(entry.bytes as unknown as Uint8Array);
      await writable.close();

      let carName = '';
      try {
        carName = resolveCar(parseSvm(new TextDecoder('utf-8').decode(entry.bytes)).vehicleClass).name;
      } catch {
        carName = '';
      }
      map[trackMap] = trackFolder;
      items.push({
        fileName,
        carName,
        track: trackFinal,
        carFolder: '',
        trackFolder,
        relativePath: `${trackFolder}/${fileName}`,
        status: replaced ? 'replaced' : 'saved',
        error: null,
      });
    } catch (error) {
      items.push(fail(error instanceof Error ? error.message : 'The setup could not be written.'));
    }
    onProgress?.(index + 1, total);
  }

  writeTrackMap(map);
  const saved = items.filter((item) => item.status === 'saved').length;
  const replaced = items.filter((item) => item.status === 'replaced').length;
  const failed = items.filter((item) => item.status === 'failed').length;
  return { rootName: root.name, items, saved, replaced, failed };
}

export async function resetLmuFolderState(): Promise<void> {
  await forgetStoredRoot();
  try {
    window.localStorage.removeItem(FOLDER_MAP_KEY);
  } catch {
    // Ignore storage errors.
  }
}
