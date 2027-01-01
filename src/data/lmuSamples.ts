import rawSamples from './lmuSamples.json';
import { DEFAULT_BRIEF } from '../lib/brief';
import { DEFAULT_CONDITIONS } from '../lib/conditions';
import { deriveParams, roundParam } from '../lib/params';
import { parseSvm } from '../lib/svm';
import type { RawField, SavedSetup, SvmMeta, TempReadings } from '../types';

interface RawLmuSample {
  id: string;
  name: string;
  carId: string;
  carName: string;
  carClass: string;
  track: string;
  sourceFile: string;
  credit: string;
  notes: string;
  svmMeta: SvmMeta;
}

const SAMPLES = rawSamples as unknown as RawLmuSample[];

function emptyTemps(): TempReadings {
  return {
    unit: 'C',
    corners: {
      lf: { outer: null, middle: null, inner: null },
      rf: { outer: null, middle: null, inner: null },
      lr: { outer: null, middle: null, inner: null },
      rr: { outer: null, middle: null, inner: null },
    },
  };
}

function sampleParams(fields: RawField[]) {
  const params = deriveParams(fields);
  for (const key of Object.keys(params) as (keyof typeof params)[]) {
    const value = params[key];
    if (value !== null && Number.isFinite(value)) params[key] = roundParam(key, value);
  }
  return params;
}

export function cloneSvmMeta(meta: SvmMeta | undefined): SvmMeta | undefined {
  return meta ? { ...meta } : undefined;
}

/** Real Le Mans Ultimate .svm samples kept for the LMU garage. */
export function createLmuSampleSetups(): SavedSetup[] {
  const now = Date.now();
  return SAMPLES.map((sample, index) => {
    const rawFields = parseSvm(sample.svmMeta.rawText).fields.map((field) => ({ ...field }));
    const referenceFields = rawFields.map((field) => ({ ...field }));
    const createdAt = now - (SAMPLES.length - index) * 60_000;
    return {
      schema: 1,
      id: sample.id,
      name: sample.name,
      carId: sample.carId,
      carName: sample.carName,
      carClass: sample.carClass,
      track: sample.track,
      notes: sample.notes,
      source: {
        kind: 'sample',
        fileName: sample.sourceFile,
        credit: sample.credit,
      },
      rawFields,
      svmMeta: { ...sample.svmMeta },
      params: sampleParams(rawFields),
      reference: {
        label: 'File baseline',
        params: sampleParams(referenceFields),
        rawFields: referenceFields,
        svmMeta: { ...sample.svmMeta },
        sourceName: 'File baseline',
      },
      tempReadings: emptyTemps(),
      debrief: [],
      appliedRules: [],
      favorite: false,
      tags: [],
      conditions: { ...DEFAULT_CONDITIONS },
      brief: { ...DEFAULT_BRIEF, limits: {} },
      runs: [],
      telemetry: null,
      teamComments: [],
      createdAt,
      updatedAt: createdAt,
    };
  });
}
