import type { RawField, SvmMeta } from '../types';

export interface ParsedSvm {
  vehicleClass: string;
  upgradeSetting: string;
  fields: RawField[];
  rawText: string;
  meta: SvmMeta;
}

const NUMERIC_VALUE = /^-?\d+(?:\.\d+)?$/;

/**
 * Parse a Le Mans Ultimate .svm file. The numeric value is the garage setting
 * index. Text after // is the display text shown in the LMU garage.
 */
export function parseSvm(input: string): ParsedSvm {
  const rawText = input.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  let vehicleClass = '';
  let upgradeSetting = '';
  let section = '';
  const fields: RawField[] = [];

  for (const rawLine of rawText.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    const vehicle = line.match(/^VehicleClassSetting="(.*)"$/);
    if (vehicle) {
      vehicleClass = vehicle[1];
      continue;
    }
    const upgrade = line.match(/^UpgradeSetting=(.*)$/);
    if (upgrade) {
      upgradeSetting = upgrade[1];
      continue;
    }
    const header = line.match(/^\[([A-Za-z0-9_]+)\]$/);
    if (header) {
      section = header[1];
      continue;
    }
    if (!section || line.startsWith('//')) continue;
    const match = line.match(/^([A-Za-z0-9_]+)=([^/]*?)(?:\/\/(.*))?$/);
    if (!match) continue;
    const name = match[1];
    const valueText = match[2].trim();
    if (!NUMERIC_VALUE.test(valueText)) continue;
    fields.push({
      name,
      value: Number(valueText),
      section,
      display: (match[3] ?? '').trim(),
    });
  }

  return {
    vehicleClass,
    upgradeSetting,
    fields,
    rawText,
    meta: { vehicleClass, upgradeSetting, rawText },
  };
}

/** Replace the car class header when a blank setup uses a template file. */
export function adaptSvmTemplate(rawText: string, vehicleClass: string): SvmMeta {
  const parsed = parseSvm(rawText);
  let next = parsed.rawText;
  if (/^VehicleClassSetting=".*"$/m.test(next)) {
    next = next.replace(/^VehicleClassSetting=".*"$/m, `VehicleClassSetting="${vehicleClass}"`);
  } else {
    next = `VehicleClassSetting="${vehicleClass}"\n${next}`;
  }
  next = next.replace(/^UpgradeSetting=.*$/m, 'UpgradeSetting=(0,0,0,0)');
  return { vehicleClass, upgradeSetting: '(0,0,0,0)', rawText: next };
}

function numberToken(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 1e6) / 1e6;
  if (Number.isInteger(rounded)) return String(rounded);
  return String(rounded);
}

/**
 * Rebuild a .svm file from its preserved template text and the current raw
 * fields. Field order, comments, headers and non-numeric lines stay intact.
 */
export function buildSvm(meta: SvmMeta, fields: RawField[]): string {
  const lines = meta.rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const queues = new Map<string, RawField[]>();
  for (const field of fields) {
    const section = field.section ?? '';
    const key = `${section}.${field.name}`;
    const list = queues.get(key) ?? [];
    list.push(field);
    queues.set(key, list);
  }

  let section = '';
  const out: string[] = [];
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    const header = trimmed.match(/^\[([A-Za-z0-9_]+)\]$/);
    if (header) {
      section = header[1];
      out.push(rawLine);
      continue;
    }
    if (!section || trimmed.startsWith('//') || !trimmed) {
      out.push(rawLine);
      continue;
    }
    const match = rawLine.match(/^(\s*)([A-Za-z0-9_]+)=([^/]*?)(?:\/\/(.*))?$/);
    if (!match) {
      out.push(rawLine);
      continue;
    }
    const name = match[2];
    const valueText = match[3].trim();
    if (!NUMERIC_VALUE.test(valueText)) {
      out.push(rawLine);
      continue;
    }
    const key = `${section}.${name}`;
    const queue = queues.get(key);
    const field = queue?.shift();
    if (!field) {
      out.push(rawLine);
      continue;
    }
    const changed = Math.abs(field.value - Number(valueText)) > 1e-9;
    if (!changed) {
      // Keep the original text and display comment exactly as it was.
      out.push(rawLine);
      continue;
    }
    const display = field.display ?? match[4];
    const comment = display !== undefined && display !== '' ? `//${display}` : '';
    out.push(`${match[1]}${name}=${numberToken(field.value)}${comment}`);
  }

  let text = out.join('\n');
  if (!text.endsWith('\n')) text += '\n';
  return text;
}
