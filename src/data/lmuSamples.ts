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
  vehicleClass: string;
  upgradeSetting: string;
  idx: number[];
}

interface RawLmuSampleFile {
  dict: string[];
  samples: RawLmuSample[];
}

const FILE = rawSamples as unknown as RawLmuSampleFile;
const SAMPLES = FILE.samples;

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

/** Real Le Mans Ultimate .svm templates for blank setups and tests. */
export function createLmuTemplateSetups(): SavedSetup[] {
  const now = Date.now();
  return SAMPLES.map((sample, index) => {
    const rawText = sample.idx.map((index) => FILE.dict[index]).join('\n');
    const svmMeta: SvmMeta = { vehicleClass: sample.vehicleClass, upgradeSetting: sample.upgradeSetting, rawText };
    const rawFields = parseSvm(rawText).fields.map((field) => ({ ...field }));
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
      svmMeta,
      params: sampleParams(rawFields),
      reference: {
        label: 'File baseline',
        params: sampleParams(referenceFields),
        rawFields: referenceFields,
        svmMeta,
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

/** One real Le Mans Ultimate .svm demo for the LMU garage. */
export function createLmuSampleSetups(): SavedSetup[] {
  return createLmuTemplateSetups().slice(0, 1);
}
