import type { IracingDropResult } from './iracingFolder';
import { isLmu } from './game';

export const DROP_HELPER_URL = 'http://127.0.0.1:49321';

export interface DropHelperInfo {
  ok: boolean;
  helper?: string;
  version?: string;
  setupsPath?: string;
  setupsExists?: boolean;
  lmuSetupsPath?: string;
  lmuSetupsExists?: boolean;
}

export interface DropSetupHelperEntry {
  fileName: string;
  bytes: Uint8Array;
  track: string;
  carPath: string;
  carName: string;
}

/** Check if the local Auto Drop Helper is running on this PC. */
export async function pingDropHelper(timeoutMs = 1800): Promise<DropHelperInfo | null> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${DROP_HELPER_URL}/ping`, {
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const data = (await response.json()) as Partial<DropHelperInfo>;
    if (!data || data.ok !== true) return null;
    return {
      ok: true,
      helper: data.helper,
      version: data.version,
      setupsPath: data.setupsPath,
      setupsExists: data.setupsExists,
      lmuSetupsPath: data.lmuSetupsPath,
      lmuSetupsExists: data.lmuSetupsExists,
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

/** Send uploaded setup bytes to the local helper, which writes them to the folder. */
export async function postSetupsViaHelper(
  entries: DropSetupHelperEntry[],
  onProgress?: (done: number, total: number) => void,
): Promise<IracingDropResult> {
  const total = entries.length;
  onProgress?.(0, total);
  const response = await fetch(`${DROP_HELPER_URL}/post`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      game: isLmu() ? 'lmu' : 'iracing',
      entries: entries.map((entry) => ({
        fileName: entry.fileName,
        track: entry.track,
        carPath: entry.carPath,
        carName: entry.carName,
        dataBase64: toBase64(entry.bytes),
      })),
    }),
  });

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  if (!response.ok) {
    const message =
      data &&
      typeof data === 'object' &&
      'error' in data &&
      typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `The helper could not save the setups (error ${response.status}).`;
    throw new Error(message);
  }
  const payload = data as {
    rootName?: string;
    items?: IracingDropResult['items'];
    saved?: number;
    replaced?: number;
    failed?: number;
  } | null;
  if (!payload || !Array.isArray(payload.items)) {
    throw new Error('The helper returned an invalid answer. Update the helper files and try again.');
  }
  onProgress?.(total, total);
  return {
    rootName: payload.rootName || 'setups',
    items: payload.items,
    saved: payload.saved ?? 0,
    replaced: payload.replaced ?? 0,
    failed: payload.failed ?? 0,
  };
}
