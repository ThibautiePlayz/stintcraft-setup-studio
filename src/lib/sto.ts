import type { RawField } from '../types';
import { STO_MASTER_KEY_HEX, STO_TABLE_HEX } from './stoMaterial';

export class StoDecodeError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'StoDecodeError';
    this.code = code;
  }
}

export interface DecodedSto {
  version: number;
  total: number;
  bodySize: number;
  notesSize: number;
  text: string;
  notes: string;
  carPath: string;
  contentVersion: string;
  fields: RawField[];
}

function hexToBytes(hex: string): Uint8Array {
  if (hex.length % 2 !== 0) throw new Error('Invalid hex string');
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

const MASTER_KEY = hexToBytes(STO_MASTER_KEY_HEX);
const TABLE = hexToBytes(STO_TABLE_HEX);
const INVERSE_TABLE = new Uint8Array(128).fill(255);
for (let i = 0; i < TABLE.length; i += 1) {
  const charCode = (TABLE[i] ^ 218) & 127;
  if (INVERSE_TABLE[charCode] === 255) INVERSE_TABLE[charCode] = i;
}

function readU32(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

function writeU32(bytes: Uint8Array, offset: number, value: number): void {
  bytes[offset] = value & 0xff;
  bytes[offset + 1] = (value >>> 8) & 0xff;
  bytes[offset + 2] = (value >>> 16) & 0xff;
  bytes[offset + 3] = (value >>> 24) & 0xff;
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function utf16leEncode(text: string): Uint8Array {
  const clean = text.replace(/\0+$/g, '');
  const out = new Uint8Array((clean.length + 1) * 2);
  for (let i = 0; i < clean.length; i += 1) {
    const code = clean.charCodeAt(i);
    out[i * 2] = code & 0xff;
    out[i * 2 + 1] = code >>> 8;
  }
  return out;
}

function subtleCrypto(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new StoDecodeError('crypto', 'Web Crypto is not available. Open Stintcraft in a modern browser over HTTPS.');
  }
  return subtle;
}

async function decryptRawCBC(cipher: Uint8Array, keyBytes: Uint8Array): Promise<Uint8Array> {
  const subtle = subtleCrypto();
  const key = await subtle.importKey(
    'raw',
    keyBytes as unknown as BufferSource,
    'AES-CBC',
    false,
    ['encrypt', 'decrypt'],
  );
  // WebCrypto always removes PKCS#7 padding on decrypt. Append one synthetic
  // final block so raw decryption keeps every original byte intact.
  const padBlock = new Uint8Array(
    await subtle.encrypt(
      { name: 'AES-CBC', iv: cipher.slice(-16) as unknown as BufferSource },
      key,
      new Uint8Array(),
    ),
  );
  const extended = new Uint8Array(cipher.length + 16);
  extended.set(cipher);
  extended.set(padBlock, cipher.length);
  return new Uint8Array(
    await subtle.decrypt(
      { name: 'AES-CBC', iv: new Uint8Array(16) as unknown as BufferSource },
      key,
      extended as unknown as BufferSource,
    ),
  );
}

/**
 * AES-CBC encryption without extra padding, using AES-CTR to compute raw
 * single-block AES encryptions. Input length must be a multiple of 16.
 */
async function encryptCBCNoPad(data: Uint8Array, keyBytes: Uint8Array): Promise<Uint8Array> {
  const subtle = subtleCrypto();
  if (data.length % 16 !== 0) throw new Error('CBC input must be block aligned');
  const key = await subtle.importKey(
    'raw',
    keyBytes as unknown as BufferSource,
    'AES-CTR',
    false,
    ['encrypt'],
  );
  const zeros = new Uint8Array(16);
  let previous = new Uint8Array(16);
  const out = new Uint8Array(data.length);
  for (let offset = 0; offset < data.length; offset += 16) {
    const input = new Uint8Array(16);
    for (let i = 0; i < 16; i += 1) input[i] = data[offset + i] ^ previous[i];
    const encrypted = new Uint8Array(
      await subtle.encrypt(
        { name: 'AES-CTR', counter: input as unknown as BufferSource, length: 128 },
        key,
        zeros as unknown as BufferSource,
      ),
    );
    out.set(encrypted, offset);
    previous = encrypted;
  }
  return out;
}

const ENTRY_RE = /^\s*([-+]?(?:\d+(?:\.\d*)?|\.\d+))\s+([A-Za-z_][A-Za-z_0-9]*)\s+!\s*$/;

export function parseStoText(text: string): {
  carPath: string;
  contentVersion: string;
  fields: RawField[];
} {
  const carPath = text.match(/<c>(.*?)<\/c>/)?.[1]?.trim();
  const contentVersion = text.match(/<v>(.*?)<\/v>/)?.[1]?.trim() || '0';
  if (!carPath) throw new StoDecodeError('missing-car', 'The setup does not name a car.');
  const fields: RawField[] = [];
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(ENTRY_RE);
    if (!match) continue;
    const value = Number(match[1]);
    if (!Number.isFinite(value)) continue;
    fields.push({ name: match[2], value });
  }
  if (!fields.length) throw new StoDecodeError('empty', 'The setup contains no usable parameters.');
  return { carPath, contentVersion, fields };
}

export function buildStoText(input: {
  carPath: string;
  contentVersion: string;
  fields: RawField[];
}): string {
  const carPath = input.carPath.trim();
  const version = (input.contentVersion || '0').trim();
  if (!/^[A-Za-z0-9_./\\ -]+$/.test(carPath)) {
    throw new StoDecodeError('bad-car', 'The car path contains characters that cannot be written to a STO file.');
  }
  const lines = ['// <i> ', `// <v>${version}</v>`, `// <c>${carPath}</c>`, '// </i> '];
  for (const field of input.fields) {
    if (!Number.isFinite(field.value)) continue;
    lines.push(`${field.value.toFixed(6)} ${field.name} !`);
  }
  return lines.join('\n');
}

export async function decodeSto(input: ArrayBuffer | Uint8Array): Promise<DecodedSto> {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.length < 48 || bytes.length > 16 * 1024 * 1024) {
    throw new StoDecodeError('size', 'This file is not a valid iRacing setup (unsupported size).');
  }
  const version = readU32(bytes, 0);
  const total = readU32(bytes, 4);
  const bodySize = readU32(bytes, 8);
  const notesSize = readU32(bytes, 12);

  if (version !== 3) {
    throw new StoDecodeError(
      'version',
      `This STO file uses container version ${version}. Stintcraft reads iRacing STO v3 files.`,
    );
  }
  if (
    !bodySize ||
    bodySize % 16 !== 0 ||
    total !== 40 + bodySize + notesSize ||
    8 + total > bytes.length ||
    notesSize % 2 !== 0
  ) {
    throw new StoDecodeError('header', 'This STO file has an invalid header and cannot be read safely.');
  }

  const encryptedBody = bytes.slice(48, 48 + bodySize);
  const innerKey = bytes.slice(16, 48);
  const noteBytes = bytes.slice(48 + bodySize, 48 + bodySize + notesSize);

  let padded: Uint8Array;
  try {
    const outer = await decryptRawCBC(encryptedBody, MASTER_KEY);
    padded = await decryptRawCBC(outer, innerKey);
  } catch {
    throw new StoDecodeError(
      'decrypt',
      'This STO file could not be decoded. It may be damaged or from an unsupported variant.',
    );
  }

  const pad = padded[padded.length - 1];
  if (pad < 1 || pad > 16) {
    throw new StoDecodeError('decrypt', 'This STO file could not be decoded (invalid padding).');
  }
  for (let i = padded.length - pad; i < padded.length; i += 1) {
    if (padded[i] !== pad) {
      throw new StoDecodeError('decrypt', 'This STO file could not be decoded (invalid padding).');
    }
  }
  const raw = padded.slice(0, -pad);
  if (raw.length < 2 || raw[raw.length - 1] !== 0) {
    throw new StoDecodeError('content', 'This STO file has an invalid content terminator.');
  }

  const charBytes = raw.slice(0, -1);
  const decodedChars = new Uint8Array(charBytes.length);
  for (let i = 0; i < charBytes.length; i += 1) {
    const code = (TABLE[charBytes[i]] ^ 218) & 127;
    if (code !== 9 && code !== 10 && code !== 13 && (code < 32 || code >= 127)) {
      throw new StoDecodeError('content', 'The decoded setup is not plain text.');
    }
    decodedChars[i] = code;
  }
  const text = new TextDecoder('ascii').decode(decodedChars);

  let notes: string;
  try {
    notes = new TextDecoder('utf-16le', { fatal: true }).decode(noteBytes).replace(/\0+$/, '');
  } catch {
    throw new StoDecodeError('notes', 'The setup notes could not be decoded.');
  }

  const parsed = parseStoText(text);
  return {
    version,
    total,
    bodySize,
    notesSize,
    text,
    notes,
    ...parsed,
  };
}

export interface EncodeStoInput {
  carPath: string;
  contentVersion: string;
  fields: RawField[];
  notes: string;
}

/**
 * Rebuilds an iRacing STO v3 container: header, re-encoded body, UTF-16 notes
 * and an empty 8-byte tail. Simulator acceptance should always be checked.
 */
export async function encodeSto(input: EncodeStoInput): Promise<Uint8Array> {
  const text = buildStoText(input);
  const ascii = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code > 126 || (code < 32 && code !== 9 && code !== 10 && code !== 13)) {
      throw new StoDecodeError('charset', 'The setup contains a character that cannot be written to a STO file.');
    }
    const mapped = INVERSE_TABLE[code];
    if (mapped === 255) {
      throw new StoDecodeError('charset', 'The setup contains a character that cannot be written to a STO file.');
    }
    ascii[i] = mapped;
  }

  const withTerminator = new Uint8Array(ascii.length + 1);
  withTerminator.set(ascii);
  const pad = 16 - (withTerminator.length % 16);
  const padded = new Uint8Array(withTerminator.length + pad);
  padded.set(withTerminator);
  padded.fill(pad, withTerminator.length);

  const innerKey = globalThis.crypto.getRandomValues(new Uint8Array(32));
  let body: Uint8Array;
  try {
    const inner = await encryptCBCNoPad(padded, innerKey);
    body = await encryptCBCNoPad(inner, MASTER_KEY);
  } catch {
    throw new StoDecodeError('encrypt', 'The setup could not be encoded for export.');
  }

  const noteBytes = utf16leEncode(input.notes || '');
  const header = new Uint8Array(48);
  const total = 40 + body.length + noteBytes.length;
  writeU32(header, 0, 3);
  writeU32(header, 4, total);
  writeU32(header, 8, body.length);
  writeU32(header, 12, noteBytes.length);
  header.set(innerKey, 16);

  return concatBytes([header, body, noteBytes, new Uint8Array(8)]);
}
