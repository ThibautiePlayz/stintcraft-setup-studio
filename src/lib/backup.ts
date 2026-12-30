import type { AdviceFeedbackEntry, SavedSetup } from '../types';

const SETTINGS_KEY = 'stintcraft.backup.v1';
const LEGACY_SETTINGS_KEY = 'pitwall.backup.v1';
const DB_NAME = 'stintcraft-backup';
const LEGACY_DB_NAME = 'pitwall-backup';
const STORE = 'handles';
const HANDLE_KEY = 'garage-folder';

export interface BackupSettings {
  auto: boolean;
  folderName: string | null;
  lastBackupAt: number | null;
  lastFileName: string | null;
}

export const DEFAULT_BACKUP_SETTINGS: BackupSettings = {
  auto: false,
  folderName: null,
  lastBackupAt: null,
  lastFileName: null,
};

type DirectoryHandle = {
  name: string;
  queryPermission?: (descriptor: { mode: 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (descriptor: { mode: 'readwrite' }) => Promise<PermissionState>;
  getFileHandle: (name: string, options?: { create?: boolean }) => Promise<{
    createWritable: () => Promise<{ write: (data: string) => Promise<void>; close: () => Promise<void> }>;
  }>;
};

interface PickerWindow extends Window {
  showDirectoryPicker?: (options?: { id?: string; mode?: 'read' | 'readwrite' }) => Promise<DirectoryHandle>;
}

export function supportsFolderBackup(): boolean {
  return typeof window !== 'undefined' && typeof (window as PickerWindow).showDirectoryPicker === 'function';
}

export function loadBackupSettings(): BackupSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_BACKUP_SETTINGS };
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY) ?? window.localStorage.getItem(LEGACY_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_BACKUP_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<BackupSettings>;
    return {
      auto: Boolean(parsed.auto),
      folderName: typeof parsed.folderName === 'string' ? parsed.folderName : null,
      lastBackupAt: Number.isFinite(parsed.lastBackupAt) ? Number(parsed.lastBackupAt) : null,
      lastFileName: typeof parsed.lastFileName === 'string' ? parsed.lastFileName : null,
    };
  } catch {
    return { ...DEFAULT_BACKUP_SETTINGS };
  }
}

export function saveBackupSettings(settings: BackupSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors. Backup still works in memory for this session.
  }
}

function openDb(name = DB_NAME): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open the local backup store.'));
  });
}

async function saveHandle(handle: DirectoryHandle): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(handle, HANDLE_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Could not store the backup folder.'));
  });
  db.close();
}

async function readHandleFrom(name: string): Promise<DirectoryHandle | null> {
  try {
    const db = await openDb(name);
    const handle = await new Promise<DirectoryHandle | null>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const request = tx.objectStore(STORE).get(HANDLE_KEY);
      request.onsuccess = () => resolve((request.result as DirectoryHandle | undefined) ?? null);
      request.onerror = () => reject(request.error ?? new Error('Could not read the backup folder.'));
    });
    db.close();
    return handle;
  } catch {
    return null;
  }
}

async function readHandle(): Promise<DirectoryHandle | null> {
  return (await readHandleFrom(DB_NAME)) ?? (await readHandleFrom(LEGACY_DB_NAME));
}

async function forgetHandle(): Promise<void> {
  for (const name of [DB_NAME, LEGACY_DB_NAME]) {
    try {
      const db = await openDb(name);
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).delete(HANDLE_KEY);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      db.close();
    } catch {
      // Ignore cleanup errors.
    }
  }
}

export async function pickBackupFolder(): Promise<{ ok: boolean; name?: string; error?: string }> {
  const picker = (window as PickerWindow).showDirectoryPicker;
  if (!picker) {
    return {
      ok: false,
      error: 'This browser does not support folder backup. Use the download backup button instead.',
    };
  }
  try {
    const handle = await picker({ id: 'stintcraft-backup', mode: 'readwrite' });
    await saveHandle(handle);
    return { ok: true, name: handle.name };
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return { ok: false, error: 'Folder choice was cancelled.' };
    }
    return { ok: false, error: error instanceof Error ? error.message : 'Could not open that folder.' };
  }
}

export async function connectedBackupFolder(): Promise<string | null> {
  const handle = await readHandle();
  if (!handle) return null;
  try {
    if (handle.queryPermission) {
      const state = await handle.queryPermission({ mode: 'readwrite' });
      if (state !== 'granted') return null;
    }
    return handle.name;
  } catch {
    return null;
  }
}

export async function forgetBackupFolder(): Promise<void> {
  await forgetHandle();
}

export function buildGarageBackup(
  setups: SavedSetup[],
  feedback: AdviceFeedbackEntry[],
  appVersion = '2.0',
): string {
  return JSON.stringify(
    {
      stintcraftBackup: 1,
      appVersion,
      exportedAt: new Date().toISOString(),
      setups,
      feedback,
    },
    null,
    2,
  );
}

export async function writeBackupToFolder(
  payload: string,
  options?: { requestAccess?: boolean },
): Promise<{ ok: boolean; fileName?: string; error?: string }> {
  const handle = await readHandle();
  if (!handle) return { ok: false, error: 'Choose a backup folder first.' };
  try {
    let permission: PermissionState = 'granted';
    if (options?.requestAccess && handle.requestPermission) {
      permission = await handle.requestPermission({ mode: 'readwrite' });
    } else if (handle.queryPermission) {
      permission = await handle.queryPermission({ mode: 'readwrite' });
    }
    if (permission !== 'granted') {
      return {
        ok: false,
        error: 'The browser needs permission to write to the backup folder. Click “Back up now” again and allow access.',
      };
    }
    const now = new Date();
    const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const datedName = `stintcraft-backup-${stamp}.json`;
    const latest = await handle.getFileHandle('stintcraft-latest.json', { create: true });
    const latestWriter = await latest.createWritable();
    await latestWriter.write(payload);
    await latestWriter.close();
    const dated = await handle.getFileHandle(datedName, { create: true });
    const datedWriter = await dated.createWritable();
    await datedWriter.write(payload);
    await datedWriter.close();
    return { ok: true, fileName: `stintcraft-latest.json · ${datedName}` };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Could not write the backup file.' };
  }
}
