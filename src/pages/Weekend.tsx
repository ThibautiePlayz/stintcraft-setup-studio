import {
  Activity,
  Check,
  Download,
  Flag,
  LoaderCircle,
  Printer,
  RotateCcw,
  Trash2,
  TriangleAlert,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { BalanceGauge, PhaseStrip } from '../components/BalanceVisuals';
import { SessionBriefCard } from '../components/SessionBrief';
import { BareNumberInput, OptionalNumberInput } from '../components/NumberInput';
import { getParamDiffs, type BalanceResult } from '../lib/analysis';
import { SYMPTOM_MAP } from '../lib/advice';
import {
  DEFAULT_CONDITIONS,
  RUBBER_LABELS,
  TRACK_STATE_LABELS,
  cloneConditions,
  describeConditions,
} from '../lib/conditions';
import {
  compareRunEntries,
  formatLapTime,
  formatSignedLap,
  parseLapTime,
  runBalance,
  type RunDraft,
} from '../lib/runs';
import { compareForecastToTelemetry } from '../lib/forecastCheck';
import { downloadBlob } from '../lib/setupOps';
import { TELEMETRY_CSV_HEADERS, buildExampleTelemetryCsv, parseTelemetryFile } from '../lib/telemetry';
import type {
  CornerId,
  PhaseKey,
  RubberState,
  RunEntry,
  SavedSetup,
  TelemetrySummary,
  TrackState,
} from '../types';

const CORNERS: { id: CornerId; name: string }[] = [
  { id: 'lf', name: 'Front left' },
  { id: 'rf', name: 'Front right' },
  { id: 'lr', name: 'Rear left' },
  { id: 'rr', name: 'Rear right' },
];

const PHASE_ROWS: { key: PhaseKey; label: string }[] = [
  { key: 'entry', label: 'Entry' },
  { key: 'midLow', label: 'Mid · slow' },
  { key: 'midHigh', label: 'Mid · fast' },
  { key: 'exit', label: 'Exit' },
];

function signed(value: number, digits = 1): string {
  const rounded = Number(value.toFixed(digits));
  if (rounded > 0) return `+${rounded.toFixed(digits)}`;
  if (rounded < 0) return `−${Math.abs(rounded).toFixed(digits)}`;
  return (0).toFixed(digits);
}

function formatWhen(time: number): string {
  return new Date(time).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function hintAgreement(forecast: number, hint: number): { label: string; tone: 'agree' | 'conflict' | 'unclear' } {
  const forecastStrong = Math.abs(forecast) >= 12;
  const hintStrong = Math.abs(hint) >= 0.4;
  if (!forecastStrong) {
    return {
      label: hintStrong ? (hint > 0 ? 'Rotation clue · forecast neutral' : 'Push clue · forecast neutral') : 'Unclear',
      tone: 'unclear',
    };
  }
  if (!hintStrong) return { label: 'No clear telemetry clue', tone: 'unclear' };
  if (forecast > 0 && hint > 0) return { label: 'Agrees · oversteer sign', tone: 'agree' };
  if (forecast < 0 && hint < 0) return { label: 'Agrees · understeer sign', tone: 'agree' };
  return { label: 'Conflicts with forecast', tone: 'conflict' };
}

function formatHint(value: number): string {
  if (Math.abs(value) < 0.005) return '0.00';
  return `${value > 0 ? '+' : '−'}${Math.abs(value).toFixed(2)}`;
}

function formatIndex(value: number): string {
  const rounded = Math.round(value);
  if (rounded > 0) return `+${rounded}`;
  if (rounded < 0) return `−${Math.abs(rounded)}`;
  return '0';
}

const CHECK_PHASE_ROWS: { key: PhaseKey; label: string }[] = [
  { key: 'entry', label: 'Entry' },
  { key: 'midLow', label: 'Mid slow' },
  { key: 'midHigh', label: 'Mid fast' },
  { key: 'exit', label: 'Exit' },
];

function clueWord(hint: number): string {
  if (hint >= 0.4) return 'rotation clue';
  if (hint <= -0.4) return 'push clue';
  return 'no clear clue';
}

export function Weekend({
  setup,
  balance,
  onConditionsChange,
  onTelemetryChange,
  onTelemetryClear,
  onAddRun,
  onDeleteRun,
  onRestoreRun,
  onTuneForecast,
  onResetForecastTuning,
  onOpenPrint,
  onGoToEngineer,
  onOpenBrief,
}: {
  setup: SavedSetup;
  balance: BalanceResult;
  onConditionsChange: (conditions: SavedSetup['conditions']) => void;
  onTelemetryChange: (summary: TelemetrySummary) => void;
  onTelemetryClear: () => void;
  onAddRun: (draft: RunDraft) => void;
  onDeleteRun: (runId: string) => void;
  onRestoreRun: (run: RunEntry) => void;
  onTuneForecast: (run: RunEntry | null, prediction: BalanceResult) => void;
  onResetForecastTuning: () => void;
  onOpenPrint: () => void;
  onGoToEngineer: () => void;
  onOpenBrief: () => void;
}) {
  const conditions = setup.conditions;
  const conditionEffect = balance.conditionEffect;
  const telemetry = setup.telemetry;
  const runs = setup.runs;

  const [tlmBusy, setTlmBusy] = useState(false);
  const [tlmError, setTlmError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [runLabel, setRunLabel] = useState('');
  const [runLap, setRunLap] = useState('');
  const [runLaps, setRunLaps] = useState('');
  const [runNotes, setRunNotes] = useState('');
  const [runError, setRunError] = useState<string | null>(null);
  const [runSaved, setRunSaved] = useState(false);

  const [runAId, setRunAId] = useState('');
  const [runBId, setRunBId] = useState('');
  const [checkRunId, setCheckRunId] = useState('');

  useEffect(() => {
    setTlmError(null);
    setRunError(null);
    setRunSaved(false);
    setRunAId('');
    setRunBId('');
    setCheckRunId('');
  }, [setup.id]);

  const updateConditions = (patch: Partial<SavedSetup['conditions']>) => {
    onConditionsChange({ ...cloneConditions(conditions), ...patch });
  };

  const handleTelemetryFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || tlmBusy) return;
    setTlmBusy(true);
    setTlmError(null);
    const result = await parseTelemetryFile(file);
    setTlmBusy(false);
    if (!result.ok) {
      setTlmError(result.error);
      return;
    }
    onTelemetryChange(result.summary);
  };

  const addRun = () => {
    setRunSaved(false);
    let lapTimeMs: number | null = null;
    if (runLap.trim()) {
      lapTimeMs = parseLapTime(runLap);
      if (lapTimeMs === null) {
        setRunError('Enter the lap time as m:ss.sss (for example 1:23.456) or as seconds.');
        return;
      }
    }
    let laps: number | null = null;
    if (runLaps.trim()) {
      const parsed = Number(runLaps.trim().replace(',', '.'));
      if (!Number.isFinite(parsed) || parsed < 0) {
        setRunError('Laps must be a positive number.');
        return;
      }
      laps = Math.round(parsed);
    }
    setRunError(null);
    onAddRun({ label: runLabel, lapTimeMs, laps, notes: runNotes, telemetry });
    setRunLabel('');
    setRunLap('');
    setRunLaps('');
    setRunNotes('');
    setRunSaved(true);
  };

  const resolvedA = runs.find((run) => run.id === runAId) ?? runs[1] ?? null;
  const resolvedB = runs.find((run) => run.id === runBId) ?? runs[0] ?? null;
  const comparison = useMemo(
    () => (resolvedA && resolvedB && resolvedA.id !== resolvedB.id ? compareRunEntries(setup, resolvedA, resolvedB) : null),
    [setup, resolvedA, resolvedB],
  );

  const forecastByPhase = useMemo(() => {
    const out: Partial<Record<PhaseKey, number>> = {};
    for (const phase of balance.phases) out[phase.key] = phase.value;
    return out;
  }, [balance.phases]);

  const selectedCheckRun = runs.find((run) => run.id === checkRunId) ?? null;
  const checkPrediction = useMemo(
    () => (selectedCheckRun ? runBalance(setup, selectedCheckRun) : balance),
    [setup, selectedCheckRun, balance],
  );
  const checkComparison = useMemo(
    () => compareForecastToTelemetry(checkPrediction, telemetry),
    [checkPrediction, telemetry],
  );
  const tuning = setup.forecastTuning;
  const tuningActive = !!tuning && tuning.checks > 0;

  return (
    <div className="page weekend-page">
      <header className="page-head">
        <div>
          <span className="eyebrow">Weekend</span>
          <h2>Run book &amp; conditions</h2>
          <p>Log track conditions, import telemetry and save a snapshot after each run. Set the conditions first so the forecast matches the session.</p>
        </div>
        <div className="page-head-actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenPrint}>
            <Printer size={15} />
            Print sheet
          </button>
        </div>
      </header>

      <SessionBriefCard setup={setup} onEdit={onOpenBrief} />

      <section className="wk-card cond-card">
        <div className="wk-card-head">
          <div>
            <span className="eyebrow">Session conditions</span>
            <h3>Tell the forecast what the track is like</h3>
          </div>
          <button
            type="button"
            className="text-link"
            onClick={() => onConditionsChange(cloneConditions(DEFAULT_CONDITIONS))}
            disabled={describeConditions(conditions) === describeConditions(DEFAULT_CONDITIONS)}
          >
            <RotateCcw size={13} />
            Reset to dry baseline
          </button>
        </div>
        <div className="cond-layout">
          <div className="cond-controls">
            <label className="cond-field">
              <span>Track temperature</span>
              <div className="cond-number">
                <BareNumberInput
                  value={conditions.trackTempC}
                  precision={0}
                  min={-5}
                  max={70}
                  ariaLabel="Track temperature in Celsius"
                  onCommit={(value) => updateConditions({ trackTempC: value })}
                />
                <em>°C</em>
              </div>
            </label>
            <label className="cond-field">
              <span>Tyre age</span>
              <div className="cond-number">
                <OptionalNumberInput
                  value={conditions.tyreAgeLaps}
                  ariaLabel="Tyre age in laps"
                  placeholder="Fresh"
                  onCommit={(value) => updateConditions({ tyreAgeLaps: value })}
                />
                <em>laps</em>
              </div>
            </label>
            <div className="cond-field">
              <span>Track state</span>
              <div className="seg-control" role="group" aria-label="Track state">
                {(Object.keys(TRACK_STATE_LABELS) as TrackState[]).map((state) => (
                  <button
                    key={state}
                    type="button"
                    className={conditions.trackState === state ? 'is-active' : ''}
                    aria-pressed={conditions.trackState === state}
                    onClick={() => updateConditions({ trackState: state })}
                  >
                    {TRACK_STATE_LABELS[state]}
                  </button>
                ))}
              </div>
            </div>
            <div className="cond-field">
              <span>Rubber on track</span>
              <div className="seg-control" role="group" aria-label="Rubber on track">
                {(Object.keys(RUBBER_LABELS) as RubberState[]).map((rubber) => (
                  <button
                    key={rubber}
                    type="button"
                    className={conditions.rubber === rubber ? 'is-active' : ''}
                    aria-pressed={conditions.rubber === rubber}
                    title={RUBBER_LABELS[rubber]}
                    onClick={() => updateConditions({ rubber })}
                  >
                    {rubber === 'medium' ? 'Medium' : RUBBER_LABELS[rubber]}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="cond-forecast">
            <div className="cond-gauge">
              <BalanceGauge result={balance} variant="dark" size="sm" showIndex />
            </div>
            <div className="cond-readout">
              <span className="eyebrow">Forecast with these conditions</span>
              <strong>{balance.headline}</strong>
              <p>{describeConditions(conditions)}.</p>
              {conditionEffect.applied ? (
                <>
                  <p className="cond-delta">
                    Conditions shift the index by <b>{signed(conditionEffect.overallDelta)}</b> from the dry baseline.
                  </p>
                  <div className="cond-chips">
                    {conditionEffect.factors.map((factor) => (
                      <span key={factor.id} title={factor.detail}>
                        {factor.label} <b>{signed(factor.amount)}</b>
                      </span>
                    ))}
                  </div>
                </>
              ) : (
                <p className="cond-delta is-neutral">
                  Dry baseline. The forecast uses no condition adjustment. Change the sliders or presets to model the session.
                </p>
              )}
              <PhaseStrip phases={balance.phases} variant="dark" compact />
            </div>
          </div>
        </div>
      </section>

      <section className="wk-card telemetry-card">
        <div className="wk-card-head">
          <div>
            <span className="eyebrow">Telemetry</span>
            <h3>Measure the car against the forecast</h3>
          </div>
          <div className="wk-card-actions">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => downloadBlob('stintcraft-example-telemetry.csv', new Blob([buildExampleTelemetryCsv()], { type: 'text/csv' }))}
            >
              <Download size={14} />
              Example CSV
            </button>
            <button
              type="button"
              className="btn btn-ink btn-sm"
              onClick={() => fileRef.current?.click()}
              disabled={tlmBusy}
            >
              {tlmBusy ? <LoaderCircle size={14} className="spin" /> : <Upload size={14} />}
              {telemetry ? 'Replace telemetry' : 'Import telemetry'}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".ibt,.csv,application/octet-stream,text/csv"
              className="sr-only"
              aria-label="Import telemetry file"
              onChange={(event) => void handleTelemetryFile(event)}
            />
          </div>
        </div>

        {tlmError && (
          <div className="inline-alert is-error" role="alert">
            <TriangleAlert size={15} />
            <span>{tlmError}</span>
          </div>
        )}

        {!telemetry ? (
          <div className="tlm-empty">
            <span className="tlm-empty-icon">
              <Activity size={22} />
            </span>
            <div>
              <strong>No telemetry for this setup yet</strong>
              <p>
                Import an iRacing <code>.ibt</code> file or a CSV log. Stintcraft reads lap times, speed, throttle, brake,
                steering, lateral G and tyre channels. It fills the tyre readings and adds measured feedback to the plan.
              </p>
              <details className="tlm-template">
                <summary>CSV columns and supported channels</summary>
                <p>
                  First row = headers. One row per sample. Times in seconds; distance in percent (0–1); speed in km/h or
                  m/s; steering in degrees. Supported headers include:
                </p>
                <code>{TELEMETRY_CSV_HEADERS.join(', ')}</code>
              </details>
            </div>
          </div>
        ) : (
          <div className="tlm-content">
            <div className="tlm-file-row">
              <div>
                <span className={`tlm-badge is-${telemetry.kind}`}>{telemetry.kind.toUpperCase()}</span>
                <strong>{telemetry.fileName}</strong>
                <small>
                  Imported {formatWhen(telemetry.importedAt)} · {telemetry.sampleCount.toLocaleString()} samples ·{' '}
                  {telemetry.durationS.toFixed(0)} s · {telemetry.tickRate.toFixed(0)} Hz
                </small>
              </div>
              <button type="button" className="text-link is-danger" onClick={onTelemetryClear}>
                <Trash2 size={13} />
                Remove telemetry
              </button>
            </div>

            <div className="tlm-stats">
              <div>
                <span>Laps</span>
                <strong>{telemetry.laps.length}</strong>
              </div>
              <div>
                <span>Best lap</span>
                <strong>{formatLapTime(telemetry.bestLapMs)}</strong>
              </div>
              <div>
                <span>Average lap</span>
                <strong>{formatLapTime(telemetry.avgLapMs)}</strong>
              </div>
              <div>
                <span>Top speed</span>
                <strong>{telemetry.topSpeedKmh.toFixed(0)} <small>km/h</small></strong>
              </div>
              <div>
                <span>Top lateral G</span>
                <strong>{telemetry.maxLatG.toFixed(2)} <small>g</small></strong>
              </div>
              <div>
                <span>Average throttle</span>
                <strong>{telemetry.avgThrottlePct.toFixed(0)} <small>%</small></strong>
              </div>
              <div>
                <span>Average steering</span>
                <strong>{telemetry.avgSteeringDeg.toFixed(0)} <small>°</small></strong>
              </div>
              <div>
                <span>Fuel used</span>
                <strong>{telemetry.fuelUsedL !== null ? `${telemetry.fuelUsedL.toFixed(2)} L` : '—'}</strong>
              </div>
            </div>

            <div className="tlm-grid">
              <div className="tlm-hint-card">
                <span className="eyebrow">Measured feedback</span>
                <h4>What the steering trace says</h4>
                <p>{telemetry.hintSummary}</p>
                {telemetry.phaseHint ? (
                  <div className="tlm-hints">
                    {PHASE_ROWS.map((row) => {
                      const hint = telemetry.phaseHint?.[row.key] ?? 0;
                      const agreement = hintAgreement(forecastByPhase[row.key] ?? 0, hint);
                      return (
                        <div className="tlm-hint-row" key={row.key}>
                          <span className="tlm-hint-phase">{row.label}</span>
                          <span className="tlm-hint-value" title="Positive = less steering lock per g (rotation clue). Negative = more lock per g (push clue).">
                            {formatHint(hint)}
                          </span>
                          <span className={`tlm-hint-verdict is-${agreement.tone}`}>
                            {agreement.tone === 'agree' && <Check size={12} />}
                            {agreement.tone === 'conflict' && <TriangleAlert size={12} />}
                            {agreement.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="tlm-muted">Not enough cornering samples for a phase hint. Import a longer run or more corners.</p>
                )}
                <p className="tlm-note">
                  Positive means the driver used less steering lock per g (a rotation clue). Negative means more lock
                  per g (a push clue). The sign matches the forecast scale: both positive is oversteer, both negative
                  is understeer. Use it as a guide, not a verdict.
                </p>
                {telemetry.notes.length > 0 && (
                  <ul className="tlm-notes">
                    {telemetry.notes.map((note) => (
                      <li key={note}>{note}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="tlm-tyre-card">
                <span className="eyebrow">Tyres</span>
                <h4>Temperatures and pressures</h4>
                {telemetry.tyreTemps || telemetry.tyrePressurePsi ? (
                  <div className="tlm-tyre-table">
                    <div className="tlm-tyre-head">
                      <span>Corner</span>
                      <span>Outer</span>
                      <span>Middle</span>
                      <span>Inner</span>
                      <span>Pressure</span>
                    </div>
                    {CORNERS.map((corner) => {
                      const temps = telemetry.tyreTemps?.corners[corner.id];
                      const pressure = telemetry.tyrePressurePsi?.[corner.id];
                      return (
                        <div className="tlm-tyre-row" key={corner.id}>
                          <strong>{corner.name}</strong>
                          <span>{temps?.outer !== null && temps?.outer !== undefined ? `${Math.round(temps.outer)}°` : '—'}</span>
                          <span>{temps?.middle !== null && temps?.middle !== undefined ? `${Math.round(temps.middle)}°` : '—'}</span>
                          <span>{temps?.inner !== null && temps?.inner !== undefined ? `${Math.round(temps.inner)}°` : '—'}</span>
                          <span>{pressure !== null && pressure !== undefined ? `${pressure.toFixed(1)} psi` : '—'}</span>
                        </div>
                      );
                    })}
                    <p className="tlm-tyre-foot">
                      Temperatures are in °{telemetry.tyreTemps?.unit ?? 'C'}. Outer means the outside edge of the tyre.
                      {telemetry.tyreTemps ? ' Values were copied to Race Engineer tyre readings.' : ''}
                    </p>
                  </div>
                ) : (
                  <p className="tlm-muted">This file has no tyre temperature or pressure channels.</p>
                )}
                <button type="button" className="btn btn-ghost btn-sm" onClick={onGoToEngineer}>
                  Open tyre readings
                </button>
              </div>
            </div>

            <div className="tlm-lap-wrap">
              <span className="eyebrow">Lap by lap</span>
              {telemetry.laps.length ? (
                <div className="tlm-lap-scroll">
                  <table className="tlm-lap-table">
                    <thead>
                      <tr>
                        <th>Lap</th>
                        <th>Time</th>
                        <th>Top km/h</th>
                        <th>Avg km/h</th>
                        <th>Throttle</th>
                        <th>Brake</th>
                        <th>Steer</th>
                        <th>Lat G</th>
                        <th>Balance hint</th>
                      </tr>
                    </thead>
                    <tbody>
                      {telemetry.laps.slice(0, 80).map((lap) => (
                        <tr key={lap.lap} className={!lap.valid ? 'is-partial' : ''}>
                          <td>{lap.lap}</td>
                          <td>{formatLapTime(lap.timeMs)}{!lap.valid ? ' *' : ''}</td>
                          <td>{lap.topSpeedKmh.toFixed(0)}</td>
                          <td>{lap.avgSpeedKmh.toFixed(0)}</td>
                          <td>{lap.throttlePct.toFixed(0)}%</td>
                          <td>{lap.brakePct.toFixed(0)}%</td>
                          <td>{lap.steeringDeg.toFixed(0)}°</td>
                          <td>{lap.latG.toFixed(2)}</td>
                          <td>
                            {lap.balanceHint === null ? (
                              '—'
                            ) : (
                              <span className={lap.balanceHint > 0.1 ? 'is-under' : lap.balanceHint < -0.1 ? 'is-over' : ''}>
                                {signed(lap.balanceHint, 2)}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="tlm-muted">No complete laps found. Check that the file has lap distance or lap counter channels.</p>
              )}
              {telemetry.laps.length > 80 && <p className="tlm-note">Showing the first 80 laps.</p>}
              {telemetry.laps.some((lap) => !lap.valid) && (
                <p className="tlm-note">* Partial lap. It is listed for reference and left out of the best and average lap.</p>
              )}
            </div>
          </div>
        )}
      </section>

      <section className="wk-card forecast-check-card">
        <div className="wk-card-head">
          <div>
            <span className="eyebrow">Forecast check</span>
            <h3>Compare the forecast with the car</h3>
          </div>
          {telemetry && (
            <label className="forecast-check-select">
              <span>Check against</span>
              <select value={checkRunId} onChange={(event) => setCheckRunId(event.target.value)}>
                <option value="">Current setup</option>
                {runs.map((run) => (
                  <option key={run.id} value={run.id}>
                    {run.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {!telemetry ? (
          <div className="run-empty">
            <p>
              Import telemetry for this setup to compare the predicted balance with what the car did. Saved runs appear
              here as check targets.
            </p>
          </div>
        ) : !telemetry.phaseHint || !checkComparison ? (
          <div className="run-empty">
            <p>This telemetry file has no clear balance clue yet. Import a longer run with corners and try again.</p>
          </div>
        ) : (
          <>
            <p className="forecast-check-summary">{checkComparison.summary}</p>
            {selectedCheckRun?.telemetryFileName && selectedCheckRun.telemetryFileName !== telemetry.fileName && (
              <p className="tlm-note">
                This run logged {selectedCheckRun.telemetryFileName}. The check uses the current telemetry file{' '}
                {telemetry.fileName}.
              </p>
            )}
            <div className="forecast-check-table">
              <div className="forecast-check-row forecast-check-head-row">
                <span>Phase</span>
                <span>Forecast</span>
                <span>Telemetry clue</span>
                <span>Verdict</span>
              </div>
              {checkComparison.phases.map((phase) => (
                <div className={`forecast-check-row is-${phase.verdict}`} key={phase.key}>
                  <span className="forecast-check-phase">{phase.label}</span>
                  <span className="forecast-check-pred">{formatIndex(phase.predicted)}</span>
                  <span className="forecast-check-actual">
                    {formatHint(phase.hint)} <em>{clueWord(phase.hint)}</em>
                  </span>
                  <span className={`forecast-check-verdict is-${phase.verdict}`}>
                    {phase.verdict === 'match' && <Check size={12} />}
                    {phase.verdict === 'miss' && <TriangleAlert size={12} />}
                    {phase.verdictLabel}
                  </span>
                </div>
              ))}
            </div>
            <div className="forecast-check-actions">
              <button
                type="button"
                className="btn btn-ink btn-sm"
                onClick={() => onTuneForecast(selectedCheckRun, checkPrediction)}
              >
                <Check size={14} />
                Save check &amp; tune forecast
              </button>
              {tuningActive && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={onResetForecastTuning}>
                  <RotateCcw size={14} />
                  Reset tuning
                </button>
              )}
            </div>
            {tuningActive && tuning ? (
              <div className="forecast-check-tuning">
                <span className="forecast-check-label">
                  Phase bias from {tuning.checks} check{tuning.checks === 1 ? '' : 's'} (max ±25)
                </span>
                <div className="forecast-check-chips">
                  {CHECK_PHASE_ROWS.map((row) => (
                    <span key={row.key}>
                      {row.label} <b>{signed(tuning.phaseBias[row.key], 1)}</b>
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
            <p className="tlm-note">
              Saving a check records where the forecast missed. A clear telemetry clue that conflicts with a strong
              forecast moves that phase bias toward the clue by 35% of the gap, capped at ±25 points. Close phases settle
              back slowly. Undo or Reset tuning can remove it.
            </p>
            {setup.forecastChecks && setup.forecastChecks.length > 0 && (
              <div className="forecast-check-history">
                <span className="forecast-check-label">Saved checks</span>
                <ul>
                  {setup.forecastChecks.slice(0, 3).map((check) => (
                    <li key={check.id}>
                      <div>
                        <strong>{check.runLabel}</strong>
                        <span>
                          {formatWhen(check.createdAt)} · {check.telemetryFileName}
                        </span>
                      </div>
                      <em>{check.summary}</em>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </section>

      <section className="wk-card runbook-card">
        <div className="wk-card-head">
          <div>
            <span className="eyebrow">Weekend run book</span>
            <h3>Save a snapshot after every run</h3>
          </div>
          <span className="run-count">
            <Flag size={14} />
            {runs.length} run{runs.length === 1 ? '' : 's'} logged
          </span>
        </div>

        <div className="run-form">
          <label className="field">
            <span>Run label</span>
            <input
              value={runLabel}
              onChange={(event) => setRunLabel(event.target.value)}
              placeholder={`Run ${runs.length + 1} · qualifying`}
              maxLength={80}
            />
          </label>
          <label className="field">
            <span>Lap time</span>
            <input
              value={runLap}
              onChange={(event) => setRunLap(event.target.value)}
              placeholder="1:23.456"
              inputMode="decimal"
            />
          </label>
          <label className="field field-narrow">
            <span>Laps</span>
            <input
              value={runLaps}
              onChange={(event) => setRunLaps(event.target.value)}
              placeholder="0"
              inputMode="numeric"
            />
          </label>
          <label className="field field-grow">
            <span>Run notes</span>
            <input
              value={runNotes}
              onChange={(event) => setRunNotes(event.target.value)}
              placeholder="Track grip, traffic, balance feel…"
              maxLength={400}
            />
          </label>
          <button type="button" className="btn btn-ink run-add-btn" onClick={addRun}>
            <Flag size={15} />
            Save run
          </button>
        </div>
        {runError && (
          <div className="inline-alert is-error" role="alert">
            <TriangleAlert size={15} />
            <span>{runError}</span>
          </div>
        )}
        {runSaved && (
          <div className="inline-alert is-ok" role="status">
            <Check size={15} />
            <span>Run saved with a snapshot of the current setup, tyres and conditions.</span>
          </div>
        )}

        {runs.length === 0 ? (
          <div className="run-empty">
            <p>
              No runs yet. Saving a run stores the full setup snapshot, tyre readings, conditions, debrief and
              telemetry file name. Restore any snapshot later to compare or return to it.
            </p>
          </div>
        ) : (
          <>
            <div className="run-compare">
              <div className="run-compare-head">
                <div>
                  <span className="eyebrow">Run comparison</span>
                  <h4>Compare two snapshots</h4>
                </div>
                {runs.length >= 2 && (
                  <div className="run-compare-selects">
                    <label>
                      <span>From</span>
                      <select value={resolvedA?.id ?? ''} onChange={(event) => setRunAId(event.target.value)}>
                        {runs.map((run) => (
                          <option key={run.id} value={run.id}>
                            {run.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <span>To</span>
                      <select value={resolvedB?.id ?? ''} onChange={(event) => setRunBId(event.target.value)}>
                        {runs.map((run) => (
                          <option key={run.id} value={run.id}>
                            {run.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}
              </div>
              {runs.length < 2 ? (
                <p className="run-compare-empty">Save at least two runs to compare lap time, balance and setup changes.</p>
              ) : !comparison ? (
                <p className="run-compare-empty">Choose two different runs to compare them.</p>
              ) : (
                <div className="run-compare-body">
                  <div className="run-compare-stat">
                    <span>Balance shift</span>
                    <strong className={comparison.balanceShift.overall > 4 ? 'is-over' : comparison.balanceShift.overall < -4 ? 'is-under' : ''}>
                      {comparison.balanceDelta > 0 ? '+' : comparison.balanceDelta < 0 ? '−' : '±'}
                      {Math.abs(Math.round(comparison.balanceDelta))}
                    </strong>
                    <small>
                      {resolvedA?.label} → {resolvedB?.label}. {comparison.balanceShift.headline}
                    </small>
                  </div>
                  <div className="run-compare-stat">
                    <span>Lap time change</span>
                    <strong
                      className={
                        comparison.lapDeltaMs === null
                          ? ''
                          : comparison.lapDeltaMs < 0
                            ? 'is-good'
                            : comparison.lapDeltaMs > 0
                              ? 'is-bad'
                              : ''
                      }
                    >
                      {comparison.lapDeltaMs === null ? '—' : formatSignedLap(comparison.lapDeltaMs)}
                    </strong>
                    <small>
                      {comparison.lapDeltaMs === null
                        ? 'Add lap times to both runs to see the lap delta.'
                        : comparison.lapDeltaMs < 0
                          ? 'Faster than the previous run.'
                          : comparison.lapDeltaMs > 0
                            ? 'Slower than the previous run.'
                            : 'Same lap time.'}
                    </small>
                  </div>
                  <div className="run-compare-diffs">
                    <span className="eyebrow">Setup changes · {comparison.diffs.length}</span>
                    {comparison.diffs.length ? (
                      <ul>
                        {comparison.diffs.slice(0, 5).map((diff) => (
                          <li key={diff.key}>
                            <span>{diff.label}</span>
                            <strong>
                              {diff.beforeText} → {diff.afterText}
                            </strong>
                          </li>
                        ))}
                        {comparison.diffs.length > 5 && <li className="is-more">+{comparison.diffs.length - 5} more changes</li>}
                      </ul>
                    ) : (
                      <p className="run-compare-empty">The two snapshots have the same setup values.</p>
                    )}
                  </div>
                </div>
              )}
            </div>

            <ul className="run-list">
              {runs.map((run) => {
                const rb = runBalance(setup, run);
                const changedCount = getParamDiffs(run.params, setup.reference.params).length;
                return (
                  <li key={run.id} className="run-item">
                    <div className="run-item-main">
                      <div className="run-item-title">
                        <strong>{run.label}</strong>
                        <span>{formatWhen(run.createdAt)}</span>
                      </div>
                      <div className="run-item-meta">
                        <span className="run-chip">
                          Lap <b>{formatLapTime(run.lapTimeMs)}</b>
                        </span>
                        {run.laps !== null && (
                          <span className="run-chip">
                            <b>{run.laps}</b> lap{run.laps === 1 ? '' : 's'}
                          </span>
                        )}
                        <span className={`run-chip run-chip-tone tone-${rb.tone}`}>
                          Balance <b>{signed(rb.overall, 0)}</b> · {rb.label}
                        </span>
                        <span className="run-chip">
                          <b>{changedCount}</b> changed vs baseline
                        </span>
                        {run.telemetryFileName && <span className="run-chip">Telemetry · {run.telemetryFileName}</span>}
                      </div>
                      <p className="run-item-conditions">
                        {describeConditions(run.conditions)}
                        {run.notes ? ` · ${run.notes}` : ''}
                      </p>
                      {run.debrief.length > 0 && (
                        <p className="run-item-conditions">
                          Debrief: {run.debrief.map((id) => SYMPTOM_MAP[id]?.label ?? id).join(', ')}
                        </p>
                      )}
                    </div>
                    <div className="run-item-actions">
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => onRestoreRun(run)}>
                        <RotateCcw size={13} />
                        Restore
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn-danger"
                        aria-label={`Delete ${run.label}`}
                        title="Delete run"
                        onClick={() => onDeleteRun(run.id)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
