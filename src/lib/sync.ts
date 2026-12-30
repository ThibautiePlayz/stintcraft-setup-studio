import type { GarageBundle } from './packet';
import { mergeGarages, normalizeGarageBundle } from './packet';

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const PBKDF2_ITERATIONS = 150_000;
const MAX_BUNDLE_BYTES = 3_000_000;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function toHex(bytes: Uint8Array): string {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function deriveKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, [
    'deriveKey',
  ]);
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as unknown as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

interface EncryptedBlob {
  v: 1;
  salt: string;
  iv: string;
  data: string;
}

async function encryptText(text: string, passphrase: string): Promise<EncryptedBlob> {
  if (!passphrase.trim()) throw new Error('Enter a team passphrase first.');
  if (!globalThis.crypto?.subtle) throw new Error('This browser cannot encrypt team data.');
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);
  const cipher = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    encoder.encode(text),
  );
  return { v: 1, salt: bytesToBase64(salt), iv: bytesToBase64(iv), data: bytesToBase64(new Uint8Array(cipher)) };
}

async function decryptText(blob: EncryptedBlob, passphrase: string): Promise<string> {
  if (!passphrase.trim()) throw new Error('Enter the team passphrase.');
  if (!blob || blob.v !== 1 || !blob.salt || !blob.iv || !blob.data) {
    throw new Error('The encrypted team data is not valid.');
  }
  try {
    const key = await deriveKey(passphrase, base64ToBytes(blob.salt));
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: base64ToBytes(blob.iv) as unknown as BufferSource },
      key,
      base64ToBytes(blob.data) as unknown as BufferSource,
    );
    return decoder.decode(plain);
  } catch {
    throw new Error('Wrong passphrase, or the encrypted team data is damaged.');
  }
}

export async function teamRoomId(teamCode: string): Promise<string> {
  const normalized = teamCode.trim().toLowerCase().replace(/\s+/g, '-');
  if (!normalized) throw new Error('Enter a team code first.');
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(`stintcraft-team:${normalized}`));
  return toHex(new Uint8Array(digest)).slice(0, 40);
}

export interface TeamPayload extends GarageBundle {
  version: 1;
  updatedAt: string;
  author: string;
}

interface RelayBlob extends EncryptedBlob {
  updatedAt?: string;
}

function relayEndpoint(relayUrl: string, roomId: string): string {
  const base = (relayUrl.trim() || '/api/team').replace(/\/+$/, '');
  return `${base}/${roomId}`;
}

function friendlyRelayError(error: unknown): Error {
  if (error instanceof Error) return error;
  return new Error('Team relay request failed.');
}

function bundleSize(bundle: GarageBundle): number {
  return encoder.encode(JSON.stringify({ setups: bundle.setups, feedback: bundle.feedback })).length;
}

async function pushPayload(
  relayUrl: string,
  roomId: string,
  payload: TeamPayload,
  passphrase: string,
): Promise<{ roomId: string; updatedAt: string; size: number }> {
  const size = bundleSize(payload);
  if (size > MAX_BUNDLE_BYTES) {
    throw new Error(
      `Your garage is ${(size / 1_000_000).toFixed(1)} MB, above the 3 MB team limit. Share a smaller packet or remove old runs.`,
    );
  }
  const encrypted = await encryptText(JSON.stringify(payload), passphrase);
  let response: Response;
  try {
    response = await fetch(relayEndpoint(relayUrl, roomId), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...encrypted, updatedAt: payload.updatedAt }),
    });
  } catch (error) {
    throw friendlyRelayError(error);
  }
  if (!response.ok) {
    let detail = '';
    try {
      const body = (await response.json()) as { error?: string };
      detail = body.error ?? '';
    } catch {
      // Ignore a non-JSON error body.
    }
    throw new Error(
      detail ||
        `The team relay returned HTTP ${response.status}. Check the relay URL, or use the encrypted team file instead.`,
    );
  }
  return { roomId, updatedAt: payload.updatedAt, size };
}

async function pullPayload(
  relayUrl: string,
  roomId: string,
  passphrase: string,
): Promise<{ bundle: GarageBundle; updatedAt: string; author: string } | null> {
  let response: Response;
  try {
    response = await fetch(relayEndpoint(relayUrl, roomId), { method: 'GET', cache: 'no-store' });
  } catch (error) {
    throw friendlyRelayError(error);
  }
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(
      `The team relay returned HTTP ${response.status}. Check the relay URL, or use the encrypted team file instead.`,
    );
  }
  const blob = (await response.json()) as RelayBlob;
  const plain = await decryptText(blob, passphrase);
  let parsed: unknown;
  try {
    parsed = JSON.parse(plain);
  } catch {
    throw new Error('The decrypted team data is not valid.');
  }
  const raw = parsed as { version?: unknown; author?: unknown; updatedAt?: unknown; setups?: unknown; feedback?: unknown };
  if (raw.version !== 1) throw new Error('This team data uses an unsupported version.');
  const bundle = normalizeGarageBundle({ setups: raw.setups, feedback: raw.feedback });
  return {
    bundle,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : typeof blob.updatedAt === 'string' ? blob.updatedAt : '',
    author: typeof raw.author === 'string' ? raw.author : 'Teammate',
  };
}

export interface SyncTeamArgs {
  relayUrl: string;
  teamCode: string;
  passphrase: string;
  author: string;
  local: GarageBundle;
}

export interface SyncTeamResult {
  roomId: string;
  remoteFound: boolean;
  remoteUpdatedAt: string | null;
  merged: GarageBundle;
  added: number;
  updated: number;
  skipped: number;
  commentsMerged: number;
  uploadedAt: string;
}

export async function syncTeamGarage(args: SyncTeamArgs): Promise<SyncTeamResult> {
  const roomId = await teamRoomId(args.teamCode);
  const remote = await pullPayload(args.relayUrl, roomId, args.passphrase);
  const merged = remote
    ? mergeGarages(args.local.setups, remote.bundle.setups, args.local.feedback, remote.bundle.feedback)
    : {
        setups: args.local.setups,
        feedback: args.local.feedback,
        added: 0,
        updated: 0,
        skipped: 0,
        feedbackAdded: 0,
        feedbackUpdated: 0,
        commentsMerged: 0,
      };
  const uploadedAt = new Date().toISOString();
  const payload: TeamPayload = {
    version: 1,
    updatedAt: uploadedAt,
    author: args.author.trim() || 'Teammate',
    setups: merged.setups,
    feedback: merged.feedback,
  };
  await pushPayload(args.relayUrl, roomId, payload, args.passphrase);
  return {
    roomId,
    remoteFound: remote !== null,
    remoteUpdatedAt: remote?.updatedAt || null,
    merged: { setups: merged.setups, feedback: merged.feedback },
    added: merged.added,
    updated: merged.updated,
    skipped: merged.skipped,
    commentsMerged: merged.commentsMerged,
    uploadedAt,
  };
}

export async function pushTeamGarage(args: SyncTeamArgs): Promise<{ roomId: string; updatedAt: string; size: number }> {
  const roomId = await teamRoomId(args.teamCode);
  const updatedAt = new Date().toISOString();
  return pushPayload(
    args.relayUrl,
    roomId,
    {
      version: 1,
      updatedAt,
      author: args.author.trim() || 'Teammate',
      setups: args.local.setups,
      feedback: args.local.feedback,
    },
    args.passphrase,
  );
}

export async function pullTeamGarage(args: {
  relayUrl: string;
  teamCode: string;
  passphrase: string;
}): Promise<{ bundle: GarageBundle; updatedAt: string; author: string; roomId: string } | null> {
  const roomId = await teamRoomId(args.teamCode);
  const remote = await pullPayload(args.relayUrl, roomId, args.passphrase);
  if (!remote) return null;
  return { ...remote, roomId };
}

export interface TeamFileEnvelope extends EncryptedBlob {
  stintcraftTeam: 1;
  updatedAt: string;
  author: string;
}

export async function buildEncryptedTeamFile(bundle: GarageBundle, passphrase: string, author: string): Promise<string> {
  const updatedAt = new Date().toISOString();
  const payload: TeamPayload = {
    version: 1,
    updatedAt,
    author: author.trim() || 'Teammate',
    setups: bundle.setups,
    feedback: bundle.feedback,
  };
  if (bundleSize(payload) > MAX_BUNDLE_BYTES) {
    throw new Error('Your garage is above the 3 MB team limit. Remove old runs or share fewer setups.');
  }
  const encrypted = await encryptText(JSON.stringify(payload), passphrase);
  const envelope: TeamFileEnvelope = {
    stintcraftTeam: 1,
    updatedAt,
    author: payload.author,
    ...encrypted,
  };
  return JSON.stringify(envelope, null, 2);
}

export async function readEncryptedTeamFile(
  text: string,
  passphrase: string,
): Promise<{ bundle: GarageBundle; updatedAt: string; author: string }> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('This is not a valid encrypted team file.');
  }
  const raw = parsed as Partial<TeamFileEnvelope> & { pitwallTeam?: unknown };
  if (raw?.stintcraftTeam !== 1 && raw?.pitwallTeam !== 1) throw new Error('This is not a Stintcraft team file.');
  const plain = await decryptText(raw as EncryptedBlob, passphrase);
  let inner: unknown;
  try {
    inner = JSON.parse(plain);
  } catch {
    throw new Error('The decrypted team data is not valid.');
  }
  const payload = inner as { version?: unknown; setups?: unknown; feedback?: unknown; author?: unknown; updatedAt?: unknown };
  if (payload.version !== 1) throw new Error('This team file uses an unsupported version.');
  return {
    bundle: normalizeGarageBundle({ setups: payload.setups, feedback: payload.feedback }),
    updatedAt: typeof payload.updatedAt === 'string' ? payload.updatedAt : '',
    author: typeof payload.author === 'string' ? payload.author : raw.author || 'Teammate',
  };
}
