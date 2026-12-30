import type {
  CornerId,
  TelemetryLapStat,
  TelemetryPhaseHint,
  TelemetrySummary,
  TempReadings,
} from '../types';
import { cloneTempReadings, emptyTempReadings } from '../data/samples';

const G = 9.80665;
const KPA_PER_PSI = 6.894757293168;
const MAX_SAMPLES = 60000;

interface Sample {
  t: number;
  speedKmh: number;
  throttle: number;
  brake: number;
  steerDeg: number;
  latG: number;
  lap: number | null;
  lapDist: number | null;
  fuel: number | null;
}

interface RawTyreStats {
  temps: Record<string, { sum: number; count: number }>;
  pressures: Record<CornerId, { sum: number; count: number }>;
}

type TelemetryResult = { ok: true; summary: TelemetrySummary } | { ok: false; error: string };

function emptyTyreStats(): RawTyreStats {
  return {
    temps: {},
    pressures: {
      lf: { sum: 0, count: 0 },
      rf: { sum: 0, count: 0 },
      lr: { sum: 0, count: 0 },
      rr: { sum: 0, count: 0 },
    },
  };
}

function addStat(bucket: { sum: number; count: number } | undefined, value: number): void {
  if (!bucket || !Number.isFinite(value)) return;
  bucket.sum += value;
  bucket.count += 1;
}

function avgStat(bucket: { sum: number; count: number } | undefined): number | null {
  if (!bucket || !bucket.count) return null;
  return bucket.sum / bucket.count;
}

function round(value: number, digits = 1): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function median(values: number[]): number {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const PHASE_WEIGHTS = { entry: 0.25, midLow: 0.22, midHigh: 0.22, exit: 0.31 };

function steeringPerG(sample: Sample): number {
  return Math.abs(sample.steerDeg) / Math.max(Math.abs(sample.latG), 0.5);
}

function computePhaseHints(samples: Sample[]): { hints: TelemetryPhaseHint; counts: TelemetryPhaseHint } | null {
  const cornering = samples.filter((sample) => Math.abs(sample.latG) >= 1.2 && sample.speedKmh > 25);
  if (cornering.length < 15) return null;
  const base = median(cornering.map(steeringPerG));
  if (!Number.isFinite(base) || base <= 0.01) return null;

  const buckets: Record<keyof TelemetryPhaseHint, number[]> = { entry: [], midLow: [], midHigh: [], exit: [] };
  for (const sample of cornering) {
    const g = Math.abs(sample.latG);
    const effort = steeringPerG(sample);
    if (sample.brake > 0.08 && g >= 1.2) {
      buckets.entry.push(effort);
    } else if (sample.throttle > 0.25 && sample.brake < 0.05 && g >= 0.8) {
      buckets.exit.push(effort);
    } else if (sample.brake < 0.08 && g >= 1.5) {
      if (sample.speedKmh < 105) buckets.midLow.push(effort);
      else buckets.midHigh.push(effort);
    }
  }

  const hints: TelemetryPhaseHint = { entry: 0, midLow: 0, midHigh: 0, exit: 0 };
  const counts: TelemetryPhaseHint = { entry: 0, midLow: 0, midHigh: 0, exit: 0 };
  for (const key of Object.keys(buckets) as (keyof TelemetryPhaseHint)[]) {
    const values = buckets[key];
    counts[key] = values.length;
    if (values.length < 4) continue;
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    const ratio = mean / base;
    // More steering lock per g than the lap median points to push (negative).
    hints[key] = round(clamp(-(ratio - 1) * 7, -5, 5), 1);
  }
  return { hints, counts };
}

function weightedHint(hints: TelemetryPhaseHint, counts: TelemetryPhaseHint): number | null {
  let total = 0;
  let weightSum = 0;
  for (const key of Object.keys(hints) as (keyof TelemetryPhaseHint)[]) {
    if (counts[key] < 4) continue;
    total += hints[key] * PHASE_WEIGHTS[key];
    weightSum += PHASE_WEIGHTS[key];
  }
  if (!weightSum) return null;
  return round(total / weightSum, 1);
}

function buildLapStat(samples: Sample[], lap: number, timeMs: number | null, valid: boolean): TelemetryLapStat {
  let top = 0;
  let speedSum = 0;
  let throttleSum = 0;
  let brakeSum = 0;
  let steerSum = 0;
  let steerCount = 0;
  let latMax = 0;
  for (const sample of samples) {
    top = Math.max(top, sample.speedKmh);
    speedSum += sample.speedKmh;
    throttleSum += sample.throttle;
    brakeSum += sample.brake;
    if (Math.abs(sample.latG) >= 1.2) {
      steerSum += Math.abs(sample.steerDeg);
      steerCount += 1;
    }
    latMax = Math.max(latMax, Math.abs(sample.latG));
  }
  const phase = computePhaseHints(samples);
  const balanceHint = phase ? weightedHint(phase.hints, phase.counts) : null;
  const n = Math.max(1, samples.length);
  return {
    lap,
    timeMs,
    valid,
    topSpeedKmh: Math.round(top),
    avgSpeedKmh: Math.round(speedSum / n),
    throttlePct: Math.round((throttleSum / n) * 100),
    brakePct: Math.round((brakeSum / n) * 100),
    steeringDeg: steerCount ? Math.round(steerSum / steerCount) : 0,
    latG: round(latMax, 2),
    balanceHint,
  };
}

function buildTyreReadings(stats: RawTyreStats): TempReadings | null {
  const get = (name: string) => {
    const value = avgStat(stats.temps[name]);
    return value === null ? null : round(value, 1);
  };
  const readings = emptyTempReadings();
  readings.corners.lf = { outer: get('lftempl'), middle: get('lftempm'), inner: get('lftempr') };
  readings.corners.rf = { outer: get('rftempr'), middle: get('rftempm'), inner: get('rftempl') };
  readings.corners.lr = { outer: get('lrtempl'), middle: get('lrtempm'), inner: get('lrtempr') };
  readings.corners.rr = { outer: get('rrtempr'), middle: get('rrtempm'), inner: get('rrtempl') };
  const complete = (['lf', 'rf', 'lr', 'rr'] as CornerId[]).some((corner) => {
    const c = readings.corners[corner];
    return c.outer !== null && c.middle !== null && c.inner !== null;
  });
  if (!complete) return null;
  // Keep integer temperatures, as used in the Engineer inputs.
  for (const corner of ['lf', 'rf', 'lr', 'rr'] as CornerId[]) {
    for (const field of ['outer', 'middle', 'inner'] as const) {
      const value = readings.corners[corner][field];
      readings.corners[corner][field] = value === null ? null : Math.round(value);
    }
  }
  return readings;
}

function buildPressureMap(stats: RawTyreStats): Record<CornerId, number | null> | null {
  const out: Record<CornerId, number | null> = { lf: null, rf: null, lr: null, rr: null };
  let any = false;
  for (const corner of ['lf', 'rf', 'lr', 'rr'] as CornerId[]) {
    const value = avgStat(stats.pressures[corner]);
    out[corner] = value === null ? null : round(value, 1);
    if (value !== null) any = true;
  }
  return any ? out : null;
}

function describePhaseHints(phaseHint: TelemetryPhaseHint | null): string {
  if (!phaseHint) return 'Not enough cornering samples for a balance clue.';
  const entries: { key: keyof TelemetryPhaseHint; label: string }[] = [
    { key: 'entry', label: 'corner entry' },
    { key: 'midLow', label: 'slow mid-corner' },
    { key: 'midHigh', label: 'fast mid-corner' },
    { key: 'exit', label: 'corner exit' },
  ];
  const weak = entries.every(({ key }) => Math.abs(phaseHint[key]) < 0.4);
  if (weak) return 'Steering effort is even across the lap. Driver inputs show no clear balance clue.';
  const strongest = [...entries].sort((a, b) => Math.abs(phaseHint[b.key]) - Math.abs(phaseHint[a.key]))[0];
  const value = phaseHint[strongest.key];
  const clue =
    value < 0
      ? 'Drivers needed more steering lock per g there, a push clue.'
      : 'Drivers needed less steering lock per g there, a rotation clue.';
  return `Strongest clue: ${strongest.label}. ${clue} This is an input estimate, not a slip-angle measurement.`;
}

interface SummaryInput {
  samples: Sample[];
  fileName: string;
  kind: 'ibt' | 'csv';
  tickRate: number;
  tyreStats: RawTyreStats;
  notes: string[];
}

function summarizeTelemetry(input: SummaryInput): TelemetryResult {
  const { samples, fileName, kind, tyreStats, notes } = input;
  if (samples.length < 20) {
    return { ok: false, error: 'The telemetry file has too few driving samples to analyze.' };
  }
  const first = samples[0];
  const last = samples[samples.length - 1];
  const durationS = Math.max(0, last.t - first.t);
  if (durationS < 5) {
    return { ok: false, error: 'The telemetry file covers less than five seconds.' };
  }

  // Split into laps at lap-distance wraps or lap-counter steps.
  interface Segment {
    samples: Sample[];
    startT: number;
    endT: number;
    startedAtLine: boolean;
    timeMs: number | null;
    valid: boolean;
  }
  const segments: Segment[] = [];
  let current: Sample[] = [];
  let startT = first.t;
  let startedAtLine = first.lapDist !== null && first.lapDist < 0.05;
  let prevDist: number | null = null;
  let prevLap: number | null = null;
  let boundaries = 0;

  const closeSegment = (endT: number, closedByBoundary: boolean) => {
    if (!current.length) return;
    const timeMs = closedByBoundary ? Math.max(0, Math.round((endT - startT) * 1000)) : null;
    const valid =
      closedByBoundary && startedAtLine && timeMs !== null && timeMs >= 8000 && current.length >= 20;
    segments.push({ samples: current, startT, endT, startedAtLine, timeMs, valid });
  };

  for (const sample of samples) {
    let boundary = false;
    if (sample.lapDist !== null && prevDist !== null && prevDist > 0.8 && sample.lapDist < 0.2) boundary = true;
    if (sample.lap !== null && prevLap !== null && sample.lap > prevLap) boundary = true;
    if (boundary && current.length > 5) {
      boundaries += 1;
      closeSegment(sample.t, true);
      current = [];
      startT = sample.t;
      startedAtLine = true;
    } else if (!current.length) {
      startT = sample.t;
    }
    current.push(sample);
    prevDist = sample.lapDist;
    prevLap = sample.lap;
  }
  if (current.length) closeSegment(last.t, false);

  const validSegments = segments.filter((segment) => segment.valid);
  let laps: TelemetryLapStat[];
  if (validSegments.length) {
    laps = validSegments.map((segment, index) =>
      buildLapStat(segment.samples, index + 1, segment.timeMs, true),
    );
  } else if (boundaries === 0) {
    // No lap boundary information: treat the whole stint as one run.
    const timeMs = Math.round(durationS * 1000);
    if (durationS >= 8) {
      laps = [buildLapStat(samples, 1, timeMs, true)];
      notes.push('No lap boundary data found. The whole file is treated as one run.');
    } else {
      laps = [];
    }
  } else {
    laps = [];
  }

  const allPhase = computePhaseHints(samples);
  const validPhases = validSegments
    .map((segment) => computePhaseHints(segment.samples))
    .filter((item): item is NonNullable<typeof item> => item !== null);
  let phaseHint: TelemetryPhaseHint | null = null;
  if (validPhases.length) {
    phaseHint = { entry: 0, midLow: 0, midHigh: 0, exit: 0 };
    for (const key of Object.keys(phaseHint) as (keyof TelemetryPhaseHint)[]) {
      phaseHint[key] = round(
        validPhases.reduce((sum, item) => sum + item.hints[key], 0) / validPhases.length,
        1,
      );
    }
  } else if (allPhase) {
    phaseHint = allPhase.hints;
  }

  // Session averages from all samples.
  let speedSum = 0;
  let top = 0;
  let throttleSum = 0;
  let brakeSum = 0;
  let steerSum = 0;
  let steerCount = 0;
  let latMax = 0;
  let fuelMin = Infinity;
  let fuelMax = -Infinity;
  for (const sample of samples) {
    speedSum += sample.speedKmh;
    top = Math.max(top, sample.speedKmh);
    throttleSum += sample.throttle;
    brakeSum += sample.brake;
    if (Math.abs(sample.latG) >= 1.0) {
      steerSum += Math.abs(sample.steerDeg);
      steerCount += 1;
    }
    latMax = Math.max(latMax, Math.abs(sample.latG));
    if (sample.fuel !== null && Number.isFinite(sample.fuel)) {
      fuelMin = Math.min(fuelMin, sample.fuel);
      fuelMax = Math.max(fuelMax, sample.fuel);
    }
  }
  const n = samples.length;
  const lapTimes = laps.filter((lap) => lap.valid && lap.timeMs !== null);
  const bestLapMs = lapTimes.length ? Math.min(...lapTimes.map((lap) => lap.timeMs as number)) : null;
  const avgLapMs = lapTimes.length
    ? Math.round(lapTimes.reduce((sum, lap) => sum + (lap.timeMs as number), 0) / lapTimes.length)
    : null;

  const tyreTemps = buildTyreReadings(tyreStats);
  const tyrePressurePsi = buildPressureMap(tyreStats);
  if (tyreTemps) notes.push('Tyre temperatures found. They can fill the Engineer tyre sheet.');
  if (tyrePressurePsi) notes.push('Tyre pressures found.');
  if (laps.length > 1) notes.push(`${laps.length} complete laps detected.`);
  else if (laps.length === 1) notes.push('One complete run detected.');

  const summary: TelemetrySummary = {
    fileName,
    kind,
    importedAt: Date.now(),
    sampleCount: input.samples.length,
    durationS: round(durationS, 1),
    tickRate: Math.round(input.tickRate),
    laps: laps.slice(-60),
    bestLapMs,
    avgLapMs,
    topSpeedKmh: Math.round(top),
    avgSpeedKmh: Math.round(speedSum / Math.max(1, n)),
    avgThrottlePct: Math.round((throttleSum / Math.max(1, n)) * 100),
    avgBrakePct: Math.round((brakeSum / Math.max(1, n)) * 100),
    avgSteeringDeg: steerCount ? Math.round(steerSum / steerCount) : 0,
    maxLatG: round(latMax, 2),
    fuelUsedL: fuelMax > fuelMin ? round(fuelMax - fuelMin, 2) : null,
    tyreTemps,
    tyrePressurePsi,
    phaseHint,
    hintSummary: describePhaseHints(phaseHint),
    notes,
  };
  return { ok: true, summary };
}

// ---------------------------------------------------------------------------
// iRacing .ibt binary parser
// ---------------------------------------------------------------------------

const VAR_TYPES: Record<number, { size: number; read: (view: DataView, offset: number) => number }> = {
  0: { size: 1, read: (v, o) => (v.getUint8(o) ? 1 : 0) },
  1: { size: 1, read: (v, o) => (v.getUint8(o) ? 1 : 0) },
  2: { size: 4, read: (v, o) => v.getInt32(o, true) },
  3: { size: 4, read: (v, o) => v.getUint32(o, true) },
  4: { size: 4, read: (v, o) => v.getFloat32(o, true) },
  5: { size: 8, read: (v, o) => v.getFloat64(o, true) },
};

function readCString(view: DataView, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    const code = view.getUint8(offset + i);
    if (code === 0) break;
    out += String.fromCharCode(code);
  }
  return out.trim();
}

interface IbtVar {
  name: string;
  type: number;
  offset: number;
}

/**
 * Map tyre temperature headers to four corners, three zones each.
 * iRacing names zones L/M/R across the tyre face: on right-side tyres L is the inner edge.
 * Explicit outer/middle/inner names are also accepted.
 */
function normalizeTempChannel(name: string): string | null {
  const key = name.toLowerCase().replace(/[^a-z0-9]/g, '');
  const corner = key.slice(0, 2);
  if (corner !== 'lf' && corner !== 'rf' && corner !== 'lr' && corner !== 'rr') return null;
  const rest = key.slice(2);
  if (rest === 'tempm' || rest === 'middle' || rest === 'tempmiddle' || rest === 'tempmid' || rest === 'mid') {
    return `${corner}tempm`;
  }
  const isLeft = corner === 'lf' || corner === 'lr';
  if (isLeft) {
    if (rest === 'templ' || rest === 'outer' || rest === 'tempouter' || rest === 'out') return `${corner}templ`;
    if (rest === 'tempr' || rest === 'inner' || rest === 'tempinner' || rest === 'in') return `${corner}tempr`;
  } else {
    if (rest === 'templ' || rest === 'inner' || rest === 'tempinner' || rest === 'in') return `${corner}templ`;
    if (rest === 'tempr' || rest === 'outer' || rest === 'tempouter' || rest === 'out') return `${corner}tempr`;
  }
  return null;
}

function parseIbt(bytes: Uint8Array, fileName: string): TelemetryResult {
  const size = bytes.byteLength;
  if (size < 176) return { ok: false, error: 'This .ibt file is too small or incomplete.' };
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tickRate = view.getInt32(8, true);
  const numVars = view.getInt32(24, true);
  const varHeaderOffset = view.getInt32(28, true);
  const bufLen = view.getInt32(36, true);
  const bufOffset = view.getInt32(52, true);

  if (
    numVars <= 0 ||
    numVars > 4096 ||
    varHeaderOffset < 112 ||
    varHeaderOffset + numVars * 144 > size ||
    bufLen <= 0 ||
    bufLen > 131072 ||
    bufOffset < 112 ||
    bufOffset >= size
  ) {
    return { ok: false, error: 'This file does not have a valid iRacing IBT header.' };
  }

  const vars = new Map<string, IbtVar>();
  for (let i = 0; i < numVars; i += 1) {
    const base = varHeaderOffset + i * 144;
    const type = view.getInt32(base, true);
    const offset = view.getInt32(base + 4, true);
    const name = readCString(view, base + 16, 32);
    if (!name || !VAR_TYPES[type]) continue;
    const v: IbtVar = { name, type, offset };
    vars.set(name.toLowerCase(), v);
  }

  const pick = (...names: string[]): IbtVar | null => {
    for (const name of names) {
      const hit = vars.get(name.toLowerCase());
      if (hit) return hit;
    }
    return null;
  };
  const num = (v: IbtVar, rowStart: number): number => {
    const reader = VAR_TYPES[v.type];
    const at = rowStart + v.offset;
    if (v.offset < 0 || v.offset + reader.size > bufLen || at + reader.size > size) return NaN;
    return reader.read(view, at);
  };

  const speedVar = pick('Speed');
  if (!speedVar) {
    return {
      ok: false,
      error: 'This IBT file has no Speed channel. Export telemetry with the iRacing SDK channels included and try again.',
    };
  }
  const throttleVar = pick('Throttle');
  const brakeVar = pick('Brake');
  const steerVar = pick('SteeringWheelAngle');
  const latVar = pick('LatAccel');
  const lapDistVar = pick('LapDistPct');
  const lapVar = pick('Lap');
  const fuelVar = pick('FuelLevel');
  const timeVar = pick('SessionTime');
  const tempVars: { key: string; v: IbtVar }[] = [];
  for (const [name, v] of vars) {
    const key = normalizeTempChannel(name);
    if (key) tempVars.push({ key, v });
  }
  const pressureCols: Record<CornerId, IbtVar | null> = {
    lf: pick('LFpress'),
    rf: pick('RFpress'),
    lr: pick('LRpress'),
    rr: pick('RRpress'),
  };

  const totalRows = Math.floor((size - bufOffset) / bufLen);
  if (totalRows < 5) return { ok: false, error: 'This IBT file has no telemetry samples.' };
  const stride = Math.max(1, Math.ceil(totalRows / MAX_SAMPLES));
  const rate = tickRate > 0 && tickRate <= 1000 ? tickRate : 60;
  const samples: Sample[] = [];
  const tyreStats = emptyTyreStats();
  for (const item of tempVars) tyreStats.temps[item.key] = { sum: 0, count: 0 };

  for (let row = 0; row < totalRows; row += stride) {
    const start = bufOffset + row * bufLen;
    if (start + bufLen > size) break;
    const speed = num(speedVar, start) * 3.6;
    if (!Number.isFinite(speed)) continue;
    const tRaw = timeVar ? num(timeVar, start) : NaN;
    const t = Number.isFinite(tRaw) ? tRaw : row / rate;
    const throttleRaw = throttleVar ? num(throttleVar, start) : 0;
    const brakeRaw = brakeVar ? num(brakeVar, start) : 0;
    const steerRaw = steerVar ? num(steerVar, start) : 0;
    const latRaw = latVar ? num(latVar, start) : 0;
    const lapDistRaw = lapDistVar ? num(lapDistVar, start) : NaN;
    const lapRaw = lapVar ? num(lapVar, start) : NaN;
    const fuelRaw = fuelVar ? num(fuelVar, start) : NaN;
    samples.push({
      t,
      speedKmh: clamp(speed, 0, 500),
      throttle: clamp(Number.isFinite(throttleRaw) ? throttleRaw : 0, 0, 1),
      brake: clamp(Number.isFinite(brakeRaw) ? brakeRaw : 0, 0, 1),
      steerDeg: ((Number.isFinite(steerRaw) ? steerRaw : 0) * 180) / Math.PI,
      latG: Number.isFinite(latRaw) ? latRaw / G : 0,
      lap: Number.isFinite(lapRaw) ? Math.round(lapRaw) : null,
      lapDist: Number.isFinite(lapDistRaw) ? lapDistRaw : null,
      fuel: Number.isFinite(fuelRaw) ? fuelRaw : null,
    });
    for (const item of tempVars) {
      const value = num(item.v, start);
      if (Number.isFinite(value) && value > -40 && value < 400) {
        addStat(tyreStats.temps[item.key], value);
      }
    }
    for (const corner of ['lf', 'rf', 'lr', 'rr'] as CornerId[]) {
      const pressureVar = pressureCols[corner];
      if (!pressureVar) continue;
      const value = num(pressureVar, start);
      if (Number.isFinite(value) && value > 0 && value < 600) {
        addStat(tyreStats.pressures[corner], value / KPA_PER_PSI);
      }
    }
  }

  const notes = [`iRacing IBT file · ${rate} Hz header · ${totalRows.toLocaleString()} records.`];
  return summarizeTelemetry({ samples, fileName, kind: 'ibt', tickRate: rate, tyreStats, notes });
}

// ---------------------------------------------------------------------------
// CSV telemetry
// ---------------------------------------------------------------------------

function parseDelimitedText(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/).find((line) => line.trim().length > 0) ?? '';
  const delimiter = firstLine.includes('\t') ? '\t' : firstLine.includes(';') && !firstLine.includes(',') ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < clean.length; i += 1) {
    const char = clean[i];
    if (inQuotes) {
      if (char === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += char;
      }
      continue;
    }
    if (char === '"') inQuotes = true;
    else if (char === delimiter) {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && clean[i + 1] === '\n') i += 1;
      row.push(cell);
      cell = '';
      if (row.some((value) => value.trim() !== '')) rows.push(row);
      row = [];
    } else cell += char;
  }
  if (cell.length || row.length) {
    row.push(cell);
    if (row.some((value) => value.trim() !== '')) rows.push(row);
  }
  return rows;
}

function normHeader(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function findHeaderIndex(headers: string[], candidates: string[]): number {
  for (const candidate of candidates) {
    const index = headers.indexOf(candidate);
    if (index >= 0) return index;
  }
  return -1;
}

function parseCsvTelemetry(text: string, fileName: string): TelemetryResult {
  const rows = parseDelimitedText(text);
  if (rows.length < 3) return { ok: false, error: 'This CSV file has no telemetry rows.' };

  let headerRow = -1;
  for (let i = 0; i < Math.min(rows.length, 12); i += 1) {
    const keys = rows[i].map(normHeader);
    if (keys.includes('time') || keys.includes('times') || keys.includes('sessiontime') || keys.includes('speed') || keys.includes('speedkmh')) {
      headerRow = i;
      break;
    }
  }
  if (headerRow < 0) {
    return {
      ok: false,
      error: 'No header row found. Use a CSV with columns such as TimeS, SpeedKmh, ThrottlePct, BrakePct and SteeringDeg.',
    };
  }
  const rawHeaders = rows[headerRow];
  const headers = rawHeaders.map(normHeader);

  const speedIdx = findHeaderIndex(headers, ['speedkmh', 'speedkph', 'speedkmhr', 'speedinkmh', 'speedmph', 'speedinmph', 'speedms', 'speedinms', 'speed', 'groundspeed', 'vehiclespeed']);
  if (speedIdx < 0) {
    return { ok: false, error: 'No Speed column found in the CSV. Add a SpeedKmh column and try again.' };
  }
  const speedKey = headers[speedIdx];
  const speedMultiplier =
    speedKey.includes('mph') ? 1.609344 : speedKey.includes('ms') ? 3.6 : 1;

  const timeIdx = findHeaderIndex(headers, ['times', 'time', 'sessiontime', 'timems', 't']);
  const lapIdx = findHeaderIndex(headers, ['lap', 'lapnumber', 'currentlap']);
  const distIdx = findHeaderIndex(headers, ['lapdistpct', 'lapdist', 'lapdistancepct']);
  const throttleIdx = findHeaderIndex(headers, ['throttlepct', 'throttlepercent', 'throttle', 'throttlepos', 'throttleposition', 'gas']);
  const brakeIdx = findHeaderIndex(headers, ['brakepct', 'brakepercent', 'brake', 'brakepos', 'brakeposition']);
  const steerIdx = findHeaderIndex(headers, ['steeringdeg', 'steeringangledeg', 'steeringwheelangledeg', 'steeringwheelangle', 'steeringangle', 'steer', 'steering']);
  const latIdx = findHeaderIndex(headers, ['lataccelms2', 'lataccelmsg', 'lataccel', 'lateralaccel', 'lateralg', 'latg', 'gforcey', 'gforcey']);
  const fuelIdx = findHeaderIndex(headers, ['fuellevell', 'fuellevel', 'fuel', 'fuelremaining']);

  // Tyre temperatures, with iRacing naming (L/M/R across the tyre face).
  const tempIdx: Record<string, number> = {};
  for (let i = 0; i < headers.length; i += 1) {
    const key = normalizeTempChannel(headers[i]);
    if (key && tempIdx[key] === undefined) tempIdx[key] = i;
  }
  const pressureIdx: Record<CornerId, { index: number; kpa: boolean } | null> = { lf: null, rf: null, lr: null, rr: null };
  for (const corner of ['lf', 'rf', 'lr', 'rr'] as CornerId[]) {
    const psiIdx = findHeaderIndex(headers, [`${corner}pressurepsi`, `${corner}presspsi`, `${corner}psipsi`, `${corner}psi`]);
    if (psiIdx >= 0) {
      pressureIdx[corner] = { index: psiIdx, kpa: false };
      continue;
    }
    const kpaIdx = findHeaderIndex(headers, [`${corner}presskpa`, `${corner}pressurekpa`, `${corner}press`, `${corner}pressure`]);
    if (kpaIdx >= 0) pressureIdx[corner] = { index: kpaIdx, kpa: true };
  }

  const dataRows = rows.slice(headerRow + 1).filter((row) => row.length > speedIdx && Number.isFinite(Number(row[speedIdx])));
  if (dataRows.length < 20) return { ok: false, error: 'The CSV has fewer than 20 numeric telemetry rows.' };
  const stride = Math.max(1, Math.ceil(dataRows.length / MAX_SAMPLES));

  const read = (row: string[], index: number): number => (index >= 0 ? Number(row[index]) : NaN);
  const steerValues: number[] = [];
  const throttleValues: number[] = [];
  const latValues: number[] = [];
  const parsed: { row: string[]; speed: number; tRaw: number }[] = [];
  for (let i = 0; i < dataRows.length; i += stride) {
    const row = dataRows[i];
    const speed = Number(row[speedIdx]) * speedMultiplier;
    if (!Number.isFinite(speed)) continue;
    parsed.push({ row, speed, tRaw: read(row, timeIdx) });
    if (throttleIdx >= 0) throttleValues.push(read(row, throttleIdx));
    if (steerIdx >= 0) steerValues.push(read(row, steerIdx));
    if (latIdx >= 0) latValues.push(read(row, latIdx));
  }
  if (parsed.length < 20) return { ok: false, error: 'The CSV has too few valid samples.' };

  const finiteAbsMax = (values: number[]) => {
    let max = 0;
    for (const value of values) if (Number.isFinite(value)) max = Math.max(max, Math.abs(value));
    return max;
  };
  const throttleDiv = finiteAbsMax(throttleValues) > 1.5 ? 100 : 1;
  const steerMax = finiteAbsMax(steerValues);
  const steerFromRad = steerMax > 0 && steerMax < 10;
  const latMaxAbs = finiteAbsMax(latValues);
  const latFromG = latMaxAbs > 0 && latMaxAbs < 2.5;

  // Time column: seconds, or milliseconds when steps are large.
  const rawTimes = parsed.map((item) => item.tRaw).filter((value) => Number.isFinite(value));
  let timeMultiplier = 1;
  if (rawTimes.length > 5) {
    const deltas: number[] = [];
    for (let i = 1; i < Math.min(rawTimes.length, 200); i += 1) {
      const delta = rawTimes[i] - rawTimes[i - 1];
      if (delta > 0) deltas.push(delta);
    }
    if (deltas.length && median(deltas) > 1) timeMultiplier = 0.001;
  }
  const samples: Sample[] = [];
  const tyreStats = emptyTyreStats();
  for (const key of Object.keys(tempIdx)) tyreStats.temps[key] = { sum: 0, count: 0 };

  parsed.forEach((item, index) => {
    const row = item.row;
    const t = Number.isFinite(item.tRaw) ? item.tRaw * timeMultiplier : index / 60;
    const throttleRaw = throttleIdx >= 0 ? read(row, throttleIdx) / throttleDiv : 0;
    const brakeRaw = brakeIdx >= 0 ? read(row, brakeIdx) / throttleDiv : 0;
    const steerRaw = steerIdx >= 0 ? read(row, steerIdx) : 0;
    const latRaw = latIdx >= 0 ? read(row, latIdx) : 0;
    const lapVal = lapIdx >= 0 ? read(row, lapIdx) : NaN;
    const distVal = distIdx >= 0 ? read(row, distIdx) : NaN;
    const fuelVal = fuelIdx >= 0 ? read(row, fuelIdx) : NaN;
    samples.push({
      t,
      speedKmh: clamp(item.speed, 0, 500),
      throttle: clamp(Number.isFinite(throttleRaw) ? throttleRaw : 0, 0, 1),
      brake: clamp(Number.isFinite(brakeRaw) ? brakeRaw : 0, 0, 1),
      steerDeg: (Number.isFinite(steerRaw) ? steerRaw : 0) * (steerFromRad ? 180 / Math.PI : 1),
      latG: (Number.isFinite(latRaw) ? latRaw : 0) * (latFromG ? G : 1) / G,
      lap: Number.isFinite(lapVal) ? Math.round(lapVal) : null,
      lapDist: Number.isFinite(distVal) ? (distVal > 1.5 ? distVal / 100 : distVal) : null,
      fuel: Number.isFinite(fuelVal) ? fuelVal : null,
    });

    for (const [key, col] of Object.entries(tempIdx)) {
      const value = read(row, col);
      if (Number.isFinite(value) && value > -40 && value < 400) addStat(tyreStats.temps[key], value);
    }
    for (const corner of ['lf', 'rf', 'lr', 'rr'] as CornerId[]) {
      const pressure = pressureIdx[corner];
      if (!pressure) continue;
      const value = read(row, pressure.index);
      if (Number.isFinite(value) && value > 0 && value < 600) {
        addStat(tyreStats.pressures[corner], pressure.kpa ? value / KPA_PER_PSI : value);
      }
    }
  });

  const steps: number[] = [];
  for (let i = 1; i < Math.min(samples.length, 200); i += 1) {
    const delta = samples[i].t - samples[i - 1].t;
    if (delta > 0) steps.push(delta);
  }
  const tickRate = steps.length ? clamp(Math.round(1 / median(steps)), 1, 400) : 60;
  const notes = [`Telemetry CSV · ${parsed.length.toLocaleString()} samples · about ${tickRate} Hz.`];
  return summarizeTelemetry({ samples, fileName, kind: 'csv', tickRate, tyreStats, notes });
}

export async function parseTelemetryFile(file: File): Promise<TelemetryResult> {
  try {
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.ibt')) {
      const buffer = await file.arrayBuffer();
      return parseIbt(new Uint8Array(buffer), file.name);
    }
    if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
      const text = await file.text();
      return parseCsvTelemetry(text, file.name);
    }
    return { ok: false, error: 'Choose an iRacing .ibt file or a telemetry .csv file.' };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'The telemetry file could not be read.',
    };
  }
}

export function cloneTelemetrySummary(summary: TelemetrySummary | null | undefined): TelemetrySummary | null {
  if (!summary) return null;
  const cloned: TelemetrySummary = {
    ...summary,
    laps: summary.laps.map((lap) => ({ ...lap })),
    tyreTemps: summary.tyreTemps ? cloneTempReadings(summary.tyreTemps) : null,
    tyrePressurePsi: summary.tyrePressurePsi ? { ...summary.tyrePressurePsi } : null,
    phaseHint: summary.phaseHint ? { ...summary.phaseHint } : null,
    notes: [...summary.notes],
  };
  return cloned;
}

export const TELEMETRY_CSV_HEADERS = [
  'TimeS',
  'Lap',
  'LapDistPct',
  'SpeedKmh',
  'ThrottlePct',
  'BrakePct',
  'SteeringDeg',
  'LatAccelMs2',
  'YawRate',
  'LFtempL',
  'LFtempM',
  'LFtempR',
  'RFtempL',
  'RFtempM',
  'RFtempR',
  'LRtempL',
  'LRtempM',
  'LRtempR',
  'RRtempL',
  'RRtempM',
  'RRtempR',
  'LFPressPsi',
  'RFPressPsi',
  'LRPressPsi',
  'RRPressPsi',
  'FuelLevel',
];

/** A small, valid two-lap telemetry CSV so users can try import without an IBT file. */
export function buildExampleTelemetryCsv(): string {
  const lines: string[] = [TELEMETRY_CSV_HEADERS.join(',')];
  const lapLength = 72;
  const hz = 2;
  const totalPerLap = lapLength * hz;
  const corners = [
    { start: 0.06, end: 0.24, peakG: 2.35, speedDrop: 95, slow: true },
    { start: 0.36, end: 0.54, peakG: 2.1, speedDrop: 55, slow: false },
    { start: 0.64, end: 0.82, peakG: 2.0, speedDrop: 85, slow: true },
  ];
  for (let lap = 1; lap <= 2; lap += 1) {
    for (let i = 0; i < totalPerLap; i += 1) {
      const t = (lap - 1) * lapLength + i / hz;
      const p = i / totalPerLap;
      let speed = 212;
      let throttle = 1;
      let brake = 0;
      let steer = 0;
      let latG = 0;
      for (const corner of corners) {
        if (p >= corner.start && p <= corner.end) {
          const u = (p - corner.start) / (corner.end - corner.start);
          const shape = Math.sin(Math.PI * u);
          speed = 212 - corner.speedDrop * Math.pow(shape, 0.8);
          latG = corner.peakG * shape;
          steer = (corner.slow ? 230 : 115) * shape * (lap === 2 ? 0.96 : 1);
          if (u < 0.3) {
            brake = 0.85 * Math.sin(Math.PI * (u / 0.3));
            throttle = 0.05;
          } else if (u < 0.72) {
            brake = 0;
            throttle = 0.28;
          } else {
            brake = 0;
            throttle = 0.28 + 0.7 * ((u - 0.72) / 0.28);
          }
          break;
        }
      }
      const fuel = 42 - (lap - 1) * 2.2 - p * 2.2;
      const tempsAdd = lap === 2 ? 6 : 0;
      const tvals = [
        82 + tempsAdd + 2 * latG,
        88 + tempsAdd + 1.5 * latG,
        84 + tempsAdd + 1.2 * latG,
        80 + tempsAdd + 2 * latG,
        87 + tempsAdd + 1.4 * latG,
        83 + tempsAdd + 1.1 * latG,
        78 + tempsAdd + 2.1 * latG,
        84 + tempsAdd + 1.6 * latG,
        80 + tempsAdd + 1.2 * latG,
        77 + tempsAdd + 2.1 * latG,
        83 + tempsAdd + 1.6 * latG,
        79 + tempsAdd + 1.2 * latG,
      ];
      const pressures = [23.4, 23.5, 23.2, 23.3].map((value) => (value + latG * 0.25).toFixed(2));
      lines.push(
        [
          t.toFixed(2),
          lap,
          p.toFixed(4),
          speed.toFixed(1),
          (throttle * 100).toFixed(1),
          (brake * 100).toFixed(1),
          steer.toFixed(1),
          (latG * G).toFixed(2),
          (latG * 0.9 * (steer >= 0 ? 1 : -1)).toFixed(2),
          ...tvals.map((value) => value.toFixed(1)),
          ...pressures,
          fuel.toFixed(2),
        ].join(','),
      );
    }
    // Close the lap at the line so the lap boundary is detected.
    lines.push(
      [
        lap * lapLength,
        lap,
        0,
        212,
        100,
        0,
        0,
        0,
        0,
        84,
        90,
        86,
        82,
        89,
        85,
        80,
        86,
        82,
        79,
        85,
        81,
        23.4,
        23.5,
        23.2,
        23.3,
        (42 - lap * 2.2).toFixed(2),
      ].join(','),
    );
  }
  return `${lines.join('\n')}\n`;
}
