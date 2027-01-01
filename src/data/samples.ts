import rawSamples from './samples.json';
import { createLmuSampleSetups } from './lmuSamples';
import { isLmu } from '../lib/game';
import { DEFAULT_BRIEF } from '../lib/brief';
import { DEFAULT_CONDITIONS } from '../lib/conditions';
import { deriveParams, roundParam } from '../lib/params';
import type { RawField, SavedSetup, TempReadings } from '../types';

interface RawSample {
  id: string;
  name: string;
  carPath: string;
  carName: string;
  carClass: string;
  track: string;
  sourceFile: string;
  credit: string;
  contentVersion: string;
  notes: string;
  fields: RawField[];
  reference: {
    label: string;
    contentVersion: string;
    notes: string;
    fields: RawField[];
  };
}

const SAMPLES = rawSamples as unknown as RawSample[];

const RETIRED_SAMPLE_IDS = new Set([
  'sample-mercedes-road-america',
  'sample-porsche-daytona',
  'sample-dallara-watkins-glen',
  'sample-corvette-barcelona',
  // Keep only the BMW M4 Spa demo in the LMU garage.
  'lmu-sample-bmw-m4-spa-high-df-4-5',
  'lmu-sample-mclaren-720s-spa-high-df-1-6',
  'lmu-sample-mclaren-720s-spa-high-df-3-6',
  'lmu-sample-mclaren-720s-spa-high-df-5-6',
  'lmu-sample-bmw-m-hybrid-v8-spa-low-df-4-1',
  'lmu-sample-ligier-js-p325-spa-high-df-3-1',
  'lmu-sample-bmw-m4-le-mans-mid-df-5-2',
]);

export function isRetiredSampleSetup(setup: Pick<SavedSetup, 'id' | 'source'>): boolean {
  return setup.source?.kind === 'sample' && RETIRED_SAMPLE_IDS.has(setup.id);
}

export function emptyTempReadings(): TempReadings {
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

export function cloneTempReadings(readings: TempReadings): TempReadings {
  return {
    unit: readings.unit,
    corners: {
      lf: { ...readings.corners.lf },
      rf: { ...readings.corners.rf },
      lr: { ...readings.corners.lr },
      rr: { ...readings.corners.rr },
    },
  };
}

/** Derive params and round them to the precision shown in the UI and used by limits. */
function sampleParams(fields: RawField[]) {
  const params = deriveParams(fields);
  for (const key of Object.keys(params) as (keyof typeof params)[]) {
    const value = params[key];
    if (value !== null && Number.isFinite(value)) params[key] = roundParam(key, value);
  }
  return params;
}

export function createSampleSetups(): SavedSetup[] {
  // LMU returns one demo setup. iRacing has one sample setup in samples.json.
  if (isLmu()) return createLmuSampleSetups();
  const now = Date.now();
  return SAMPLES.map((sample, index) => {
    const rawFields = sample.fields.map((field) => ({ ...field }));
    const referenceFields = sample.reference.fields.map((field) => ({ ...field }));
    const createdAt = now - (SAMPLES.length - index) * 60_000;
    return {
      schema: 1,
      id: sample.id,
      name: sample.name,
      carId: sample.carPath,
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
      stoMeta: {
        carPath: sample.carPath,
        contentVersion: sample.contentVersion,
        notes: sample.notes,
      },
      params: sampleParams(rawFields),
      reference: {
        label: sample.reference.label,
        params: sampleParams(referenceFields),
        rawFields: referenceFields,
        stoMeta: {
          carPath: sample.carPath,
          contentVersion: sample.reference.contentVersion,
          notes: sample.reference.notes,
        },
        sourceName: sample.reference.label,
      },
      tempReadings: emptyTempReadings(),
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