export const PARAM_KEYS = [
  'tirePsiLF',
  'tirePsiRF',
  'tirePsiLR',
  'tirePsiRR',
  'camberLF',
  'camberRF',
  'camberLR',
  'camberRR',
  'toeFront',
  'toeRear',
  'arbFront',
  'arbRear',
  'springFront',
  'springRear',
  'bumpFront',
  'bumpRear',
  'reboundFront',
  'reboundRear',
  'rearWing',
  'rideHeightFront',
  'rideHeightRear',
  'brakeBias',
  'fuelKg',
  'diffPreload',
  'driveRamp',
  'coastRamp',
] as const;

export type ParamKey = (typeof PARAM_KEYS)[number];

export type SetupParams = Record<ParamKey, number | null>;

export interface RawField {
  name: string;
  value: number;
  /** LMU .svm section name, for example FRONTLEFT. */
  section?: string;
  /** LMU .svm display comment, for example "-1.00 deg". */
  display?: string;
}

export interface StoMeta {
  carPath: string;
  contentVersion: string;
  notes: string;
}

export interface SvmMeta {
  vehicleClass: string;
  upgradeSetting: string;
  /** Original .svm text kept so exports preserve the layout and comments. */
  rawText: string;
}

export type CornerId = 'lf' | 'rf' | 'lr' | 'rr';

export interface TempCorner {
  outer: number | null;
  middle: number | null;
  inner: number | null;
}

export interface TempReadings {
  unit: 'C' | 'F';
  corners: Record<CornerId, TempCorner>;
}

export type SymptomId =
  | 'entry_push'
  | 'entry_lock'
  | 'entry_loose'
  | 'mid_push_slow'
  | 'mid_push_fast'
  | 'apex_no_rotation'
  | 'mid_loose_slow'
  | 'mid_loose_fast'
  | 'exit_push'
  | 'exit_wheelspin'
  | 'exit_snap'
  | 'brake_instability'
  | 'kerb_harsh'
  | 'bottoming_front'
  | 'bottoming_rear';

export type SetupSourceKind = 'sample' | 'sto' | 'svm' | 'json' | 'manual';

export interface SetupSource {
  kind: SetupSourceKind;
  fileName?: string;
  credit?: string;
}

export interface SetupReference {
  label: string;
  params: SetupParams;
  rawFields: RawField[];
  stoMeta?: StoMeta;
  svmMeta?: SvmMeta;
  sourceName?: string;
}

export type TrackState = 'dry' | 'damp' | 'wet';
export type RubberState = 'green' | 'medium' | 'rubbered';

export interface SessionConditions {
  trackTempC: number;
  trackState: TrackState;
  rubber: RubberState;
  tyreAgeLaps: number | null;
}

export type DownforceNeed = 'low' | 'medium' | 'high';

export interface ParamLimit {
  min: number | null;
  max: number | null;
}

export interface SessionBrief {
  purpose: string;
  season: string;
  bopNote: string;
  weatherNote: string;
  downforce: DownforceNeed | 'auto';
  limits: Partial<Record<ParamKey, ParamLimit>>;
}

export interface RunEntry {
  id: string;
  label: string;
  createdAt: number;
  lapTimeMs: number | null;
  laps: number | null;
  notes: string;
  params: SetupParams;
  rawFields: RawField[];
  debrief: SymptomId[];
  appliedRules: string[];
  tempReadings: TempReadings;
  conditions: SessionConditions;
  telemetryFileName: string | null;
}

export type AdviceRating = 'better' | 'same' | 'worse';

export interface AdviceFeedbackEntry {
  id: string;
  setupId: string;
  ruleId: string;
  signature: string;
  title: string;
  symptoms: SymptomId[];
  carKey: string;
  carClass: string;
  rating: AdviceRating;
  note: string;
  createdAt: number;
}

export interface TeamComment {
  id: string;
  author: string;
  text: string;
  createdAt: number;
}

export interface TelemetryLapStat {
  lap: number;
  timeMs: number | null;
  valid: boolean;
  topSpeedKmh: number;
  avgSpeedKmh: number;
  throttlePct: number;
  brakePct: number;
  steeringDeg: number;
  latG: number;
  balanceHint: number | null;
}

export interface TelemetryPhaseHint {
  entry: number;
  midLow: number;
  midHigh: number;
  exit: number;
}

export interface TelemetrySummary {
  fileName: string;
  kind: 'ibt' | 'csv';
  importedAt: number;
  sampleCount: number;
  durationS: number;
  tickRate: number;
  laps: TelemetryLapStat[];
  bestLapMs: number | null;
  avgLapMs: number | null;
  topSpeedKmh: number;
  avgSpeedKmh: number;
  avgThrottlePct: number;
  avgBrakePct: number;
  avgSteeringDeg: number;
  maxLatG: number;
  fuelUsedL: number | null;
  tyreTemps: TempReadings | null;
  tyrePressurePsi: Record<CornerId, number | null> | null;
  phaseHint: TelemetryPhaseHint | null;
  hintSummary: string;
  notes: string[];
}

export interface ForecastTuning {
  phaseBias: Record<PhaseKey, number>;
  checks: number;
  updatedAt: number;
}

export interface ForecastCheckEntry {
  id: string;
  runId: string | null;
  runLabel: string;
  telemetryFileName: string;
  createdAt: number;
  phasePredictions: Record<PhaseKey, number>;
  phaseHints: TelemetryPhaseHint | null;
  missedPhases: PhaseKey[];
  summary: string;
}

export interface SavedSetup {
  schema: 1;
  id: string;
  name: string;
  carId: string;
  carName: string;
  carClass: string;
  track: string;
  notes: string;
  source: SetupSource;
  rawFields: RawField[];
  stoMeta?: StoMeta;
  svmMeta?: SvmMeta;
  params: SetupParams;
  reference: SetupReference;
  tempReadings: TempReadings;
  debrief: SymptomId[];
  appliedRules: string[];
  createdAt: number;
  updatedAt: number;
  favorite: boolean;
  tags: string[];
  conditions: SessionConditions;
  brief: SessionBrief;
  runs: RunEntry[];
  telemetry: TelemetrySummary | null;
  forecastTuning?: ForecastTuning;
  forecastChecks?: ForecastCheckEntry[];
  teamComments: TeamComment[];
}

export type AppPage = 'garage' | 'quickfix' | 'lab' | 'engineer' | 'compare' | 'weekend';

export type PhaseKey = 'entry' | 'midLow' | 'midHigh' | 'exit';
