import {
  ArrowRight,
  Check,
  CheckCircle2,
  CircleDot,
  Ear,
  Plus,
  Printer,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  Wind,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { ExportKind } from '../components/ExportMenu';
import { ExportMenu } from '../components/ExportMenu';
import { BalanceMap } from '../components/BalanceMap';
import { ConfidencePill, ToneIcon } from '../components/BalanceVisuals';
import { OptionalNumberInput } from '../components/NumberInput';
import {
  analyzeTyreTemps,
  type BalanceResult,
  type Insight,
  type PhaseSummary,
} from '../lib/analysis';
import {
  SYMPTOM_GROUPS,
  SYMPTOM_MAP,
  buildPlan,
  type Recommendation,
} from '../lib/advice';
import { matchDebriefText, type DebriefTextResult } from '../lib/nlp';
import { emptyTempReadings } from '../data/samples';
import type {
  AdviceFeedbackEntry,
  AdviceRating,
  CornerId,
  SavedSetup,
  SymptomId,
  TempCorner,
  TempReadings,
} from '../types';

function signed(value: number): string {
  if (value > 0) return `+${value}`;
  if (value < 0) return `−${Math.abs(value)}`;
  return '0';
}

function suggestedSymptom(phase: PhaseSummary): SymptomId | null {
  if (Math.abs(phase.value) < 8) return null;
  const positive = phase.value > 0;
  switch (phase.key) {
    case 'entry':
      return positive ? 'entry_loose' : 'entry_push';
    case 'midLow':
      return positive ? 'mid_loose_slow' : 'mid_push_slow';
    case 'midHigh':
      return positive ? 'mid_loose_fast' : 'mid_push_fast';
    case 'exit':
      return positive ? 'exit_wheelspin' : 'exit_push';
    default:
      return null;
  }
}

function RecommendationCard({
  rec,
  index,
  primary,
  rating,
  onApply,
  onRate,
}: {
  rec: Recommendation;
  index: number;
  primary: boolean;
  rating: AdviceRating | null;
  onApply: (rec: Recommendation) => void;
  onRate: (rec: Recommendation, rating: AdviceRating) => void;
}) {
  const stepLabel = primary ? 'Start here' : index === 1 ? 'If it persists' : 'Also consider';
  const balanceMoved = rec.balanceBefore !== rec.balanceAfter;
  const stats = rec.feedbackStats;

  return (
    <article className={`rec-card ${primary ? 'rec-card-primary' : 'rec-card-secondary'}`}>
      <div className="rec-top">
        <span className="rec-step">
          {String(index + 1).padStart(2, '0')} · {stepLabel}
        </span>
        <ConfidencePill confidence={rec.confidence} subtle={primary} />
      </div>
      <div className="rec-for">
        For: {rec.addressLabels.join(' + ')}
      </div>
      {rec.limitNote && (
        <div className="rec-limit">
          <ShieldCheck size={14} />
          <span>{rec.limitNote}</span>
        </div>
      )}
      <h3>{rec.title}</h3>
      <div className="rec-changes">
        {rec.changeDetails.map((detail) => (
          <span className="rec-change-chip" key={detail.key}>
            <span>{detail.short}</span>
            <strong>
              {detail.beforeText}
              <ArrowRight size={12} />
              {detail.afterText}
            </strong>
            <em>{detail.unit === '%' ? '%' : detail.unit}</em>
          </span>
        ))}
      </div>
      <p className="rec-why">{rec.why}</p>
      <div className="rec-watch">
        <TriangleAlert size={14} />
        <span>
          <strong>Watch for:</strong> {rec.watch}
        </span>
      </div>
      <div className="rec-foot">
        <span className="rec-balance">
          Balance
          <strong>{signed(rec.balanceBefore)}</strong>
          {balanceMoved ? (
            <>
              <ArrowRight size={13} />
              <strong className={rec.balanceAfter > rec.balanceBefore ? 'is-over' : 'is-under'}>
                {signed(rec.balanceAfter)}
              </strong>
            </>
          ) : (
            <em>holds</em>
          )}
        </span>
        <button
          type="button"
          className={`btn ${primary ? 'btn-lime' : 'btn-ghost'} btn-sm`}
          onClick={() => onApply(rec)}
        >
          <Plus size={15} />
          {primary ? 'Apply this change' : 'Apply change'}
        </button>
      </div>
      <div className="rec-feedback">
        <div className="rec-rate" role="group" aria-label={`Did this change help on ${rec.title}?`}>
          <span>Did it help on track?</span>
          {(['better', 'same', 'worse'] as AdviceRating[]).map((option) => (
            <button
              key={option}
              type="button"
              className={`rec-rate-btn is-${option} ${rating === option ? 'is-active' : ''}`}
              aria-pressed={rating === option}
              onClick={() => onRate(rec, option)}
            >
              {option === 'better' ? 'Better' : option === 'same' ? 'No change' : 'Worse'}
            </button>
          ))}
        </div>
        {stats && stats.attempts > 0 && (
          <span className="rec-feedback-stats" title="Ratings saved on this device and shared with team sync">
            {stats.attempts} rating{stats.attempts === 1 ? '' : 's'} for this car · {stats.better} better · {stats.same} no change ·{' '}
            {stats.worse} worse · {stats.hitRate}% helped
          </span>
        )}
      </div>
    </article>
  );
}

const CORNER_ORDER: { id: CornerId; tag: string; name: string }[] = [
  { id: 'lf', tag: 'LF', name: 'Left front' },
  { id: 'rf', tag: 'RF', name: 'Right front' },
  { id: 'lr', tag: 'LR', name: 'Left rear' },
  { id: 'rr', tag: 'RR', name: 'Right rear' },
];

function convertTemp(value: number | null, from: 'C' | 'F', to: 'C' | 'F'): number | null {
  if (value === null) return null;
  if (from === to) return value;
  const converted = from === 'C' ? (value * 9) / 5 + 32 : ((value - 32) * 5) / 9;
  return Math.round(converted);
}

export function Engineer({
  setup,
  balance,
  feedback,
  onToggleSymptom,
  onSetDebrief,
  onClearDebrief,
  onApplyRecommendation,
  onRateAdvice,
  onResetSetup,
  onTempChange,
  onOpenDetails,
  onOpenPrint,
  onExport,
}: {
  setup: SavedSetup;
  balance: BalanceResult;
  feedback: AdviceFeedbackEntry[];
  onToggleSymptom: (symptom: SymptomId) => void;
  onSetDebrief: (symptoms: SymptomId[]) => void;
  onClearDebrief: () => void;
  onApplyRecommendation: (rec: Recommendation) => void;
  onRateAdvice: (rec: Recommendation, rating: AdviceRating) => void;
  onResetSetup: () => void;
  onTempChange: (readings: TempReadings) => void;
  onOpenDetails: () => void;
  onOpenPrint: () => void;
  onExport: (kind: ExportKind) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  const [nlpText, setNlpText] = useState('');
  const [nlpResult, setNlpResult] = useState<DebriefTextResult | null>(null);
  const plan = useMemo(() => buildPlan(setup, setup.debrief, feedback), [setup, feedback]);
  const latestRatingBySignature = useMemo(() => {
    const map = new Map<string, AdviceRating>();
    const relevant = feedback
      .filter((entry) => entry.setupId === setup.id)
      .sort((a, b) => a.createdAt - b.createdAt);
    for (const entry of relevant) map.set(entry.signature, entry.rating);
    return map;
  }, [feedback, setup.id]);

  useEffect(() => {
    setNlpText('');
    setNlpResult(null);
  }, [setup.id]);

  const analyzeDebrief = () => {
    if (!nlpText.trim()) return;
    const result = matchDebriefText(nlpText);
    setNlpResult(result);
    if (result.matches.length > 0) {
      onSetDebrief(result.matches.map((match) => match.symptom));
    }
  };
  const tyreAnalysis = useMemo(() => analyzeTyreTemps(setup.tempReadings), [setup.tempReadings]);
  const selected = setup.debrief;
  const selectedSet = new Set(selected);
  const recs = plan.recommendations;
  const visibleRecs = showAll ? recs : recs.slice(0, 4);
  const suggestion = !selected.length ? suggestedSymptom(balance.topPhase) : null;

  const completeByCorner = new Map(tyreAnalysis.completeCorners.map((item) => [item.corner, item]));

  const updateCorner = (corner: CornerId, field: keyof TempCorner, value: number | null) => {
    onTempChange({
      ...setup.tempReadings,
      corners: {
        ...setup.tempReadings.corners,
        [corner]: {
          ...setup.tempReadings.corners[corner],
          [field]: value,
        },
      },
    });
  };

  const changeUnit = (unit: 'C' | 'F') => {
    if (unit === setup.tempReadings.unit) return;
    const from = setup.tempReadings.unit;
    const corners = { ...setup.tempReadings.corners };
    for (const corner of CORNER_ORDER) {
      const current = corners[corner.id];
      corners[corner.id] = {
        outer: convertTemp(current.outer, from, unit),
        middle: convertTemp(current.middle, from, unit),
        inner: convertTemp(current.inner, from, unit),
      };
    }
    onTempChange({ unit, corners });
  };

  const clearTyreReadings = () => onTempChange(emptyTempReadings());

  const displayTemp = (celsius: number) =>
    setup.tempReadings.unit === 'C' ? celsius : (celsius * 9) / 5 + 32;
  const displaySpread = (celsius: number) =>
    setup.tempReadings.unit === 'C' ? celsius : (celsius * 9) / 5;

  return (
    <div className="page engineer-page">
      <header className="page-heading">
        <div>
          <div className="kicker-row">
            <span className="kicker">Race Engineer</span>
            <span className="kicker-sep">/</span>
            <span className="kicker-muted">
              {setup.carName} · {setup.track}
            </span>
          </div>
          <h1>Race Engineer</h1>
          <p className="page-sub">
            Describe what the car did. Get an ordered plan with the reason, the trade-off and the exact value to
            change.
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-ghost" onClick={onOpenPrint}>
            <Printer size={15} />
            Print sheet
          </button>
          <button type="button" className="btn btn-ghost" onClick={onOpenDetails}>
            Details
          </button>
          <ExportMenu setup={setup} onExport={onExport} />
        </div>
      </header>

      {plan.conflicts.length > 0 && (
        <div className="callout callout-warn" role="status">
          <span className="callout-icon">
            <TriangleAlert size={19} />
          </span>
          <div>
            <strong>Your debrief asks for two opposite things.</strong>
            <p>
              {plan.conflicts
                .map((conflict) => `“${conflict.a.label}” and “${conflict.b.label}”`)
                .join(' · ')}
              . That can happen when the car is inconsistent between corners. Change one thing, re-test, and keep the
              symptom that matches the corner where it happens most.
            </p>
          </div>
        </div>
      )}

      <div className="engineer-grid">
        <section className="card debrief-card" aria-label="Driver debrief">
          <div className="debrief-head">
            <div>
              <span className="eyebrow">Driver debrief</span>
              <h2>What did the car do?</h2>
            </div>
            <span className={`count-badge ${selected.length ? 'has-items' : ''}`}>
              {selected.length} selected
            </span>
          </div>
          <p className="debrief-sub">Tick only what you felt in the last run. One or two items is plenty.</p>

          <div className="nlp-box">
            <div className="nlp-head">
              <span>
                <Sparkles size={14} />
                Type the issue. Get a fix.
              </span>
              <small>Stintcraft fills your debrief and builds the plan. You stay in control.</small>
            </div>
            <div className="nlp-row">
              <input
                value={nlpText}
                onChange={(event) => setNlpText(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    analyzeDebrief();
                  }
                }}
                placeholder="e.g. It pushes on entry and snaps on exit over the kerbs"
                aria-label="Describe how the car handled"
                maxLength={320}
              />
              <button type="button" className="btn btn-ink btn-sm" onClick={analyzeDebrief} disabled={!nlpText.trim()}>
                Get my fix
              </button>
            </div>
            {nlpResult && (
              <div className="nlp-result" role="status">
                {nlpResult.matches.length > 0 ? (
                  <>
                    <p>{nlpResult.advice}</p>
                    <div className="nlp-matches">
                      {nlpResult.matches.map((match) => {
                        const active = selectedSet.has(match.symptom);
                        return (
                          <button
                            key={match.symptom}
                            type="button"
                            className={`nlp-chip ${active ? 'is-added' : ''}`}
                            aria-pressed={active}
                            title={`Matched phrase: “${match.phrase}”`}
                            onClick={() => {
                              if (!active) onToggleSymptom(match.symptom);
                            }}
                          >
                            {active ? <Check size={12} /> : <Plus size={12} />}
                            {match.label}
                          </button>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <p className="nlp-none">{nlpResult.advice}</p>
                )}
              </div>
            )}
          </div>

          {SYMPTOM_GROUPS.map((group, groupIndex) => (
            <div className="symptom-group" key={group.id}>
              <div className="symptom-group-head">
                <span className="group-num">{String(groupIndex + 1).padStart(2, '0')}</span>
                <strong>{group.title}</strong>
                <small>{group.hint}</small>
              </div>
              <div className="symptom-grid">
                {group.symptoms.map((symptom) => {
                  const active = selectedSet.has(symptom.id);
                  return (
                    <button
                      key={symptom.id}
                      type="button"
                      className={`symptom-tile ${active ? 'is-selected' : ''}`}
                      aria-pressed={active}
                      onClick={() => onToggleSymptom(symptom.id)}
                    >
                      <span className="symptom-check">{active && <Check size={12} strokeWidth={3} />}</span>
                      <span className="symptom-text">
                        <strong>{symptom.label}</strong>
                        <small>{symptom.desc}</small>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <div className="debrief-foot">
            <span>{selected.length ? 'The plan updates as you apply changes.' : 'Nothing selected yet.'}</span>
            <button type="button" className="text-link" onClick={onClearDebrief} disabled={!selected.length}>
              Clear debrief
            </button>
          </div>
        </section>

        <section className="plan-panel" aria-label="Engineer's plan">
          <div className="plan-head">
            <div>
              <span className="eyebrow">Engineer's plan</span>
              <h2>{selected.length ? 'One change at a time' : 'Start with what you feel'}</h2>
              <p>
                {selected.length
                  ? 'Apply the first change, run three to five laps, then come back and update your debrief.'
                  : 'Stintcraft turns your feedback into a short, ordered list of setup changes.'}
              </p>
            </div>
            {selected.length > 0 && (
              <span className="plan-count">
                {recs.length} suggestion{recs.length === 1 ? '' : 's'}
              </span>
            )}
          </div>

          {selected.length === 0 && (
            <div className="plan-empty card">
              <span className="plan-empty-icon">
                <Ear size={28} />
              </span>
              <span className="eyebrow">No feedback yet</span>
              <h3>Tell me what the car did.</h3>
              <p>
                Pick the symptoms on the left. You will get the first change to try, why it should help, and what to
                watch for.
              </p>
              <ol className="how-list">
                <li>
                  <span>1</span>
                  <div>
                    <strong>Pick the phase</strong>
                    <small>Entry, apex, exit, or ride and brakes.</small>
                  </div>
                </li>
                <li>
                  <span>2</span>
                  <div>
                    <strong>Apply one change</strong>
                    <small>The list reorders so you never stack the same change twice.</small>
                  </div>
                </li>
                <li>
                  <span>3</span>
                  <div>
                    <strong>Re-test and update</strong>
                    <small>Clear a symptom when it is gone, or add what is left.</small>
                  </div>
                </li>
              </ol>
              {suggestion && (
                <div className="plan-suggest">
                  <div>
                    <span className="eyebrow">From your balance sheet</span>
                    <p>
                      The setup forecast leans toward <strong>{balance.topPhase.word.toLowerCase()}</strong>{' '}
                      {balance.topPhase.key === 'entry'
                        ? 'on corner entry'
                        : balance.topPhase.key === 'midLow'
                          ? 'in slow corners'
                          : balance.topPhase.key === 'midHigh'
                            ? 'in fast corners'
                            : 'on corner exit'}
                      . If that matches the car, add it to your debrief.
                    </p>
                  </div>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => onToggleSymptom(suggestion)}>
                    <Plus size={14} />
                    Add “{SYMPTOM_MAP[suggestion].label}”
                  </button>
                </div>
              )}
            </div>
          )}

          {selected.length > 0 && recs.length === 0 && (
            <div className="plan-empty card">
              <span className="plan-empty-icon is-done">
                <CheckCircle2 size={28} />
              </span>
              <span className="eyebrow">Plan complete</span>
              <h3>
                {plan.hiddenByApplication > 0
                  ? 'You have applied the changes for this debrief.'
                  : 'No automatic change is available.'}
              </h3>
              <p>
                {plan.hiddenByApplication > 0
                  ? 'Re-test the car now. If the issue is still there, reset to baseline and try a different starting point.'
                  : 'The relevant controls are missing from this file or already at their limit. Adjust them by hand in Setup Lab, or reset to baseline and start again.'}
              </p>
              <div className="plan-empty-actions">
                <button type="button" className="btn btn-ink btn-sm" onClick={onResetSetup}>
                  <RotateCcw size={14} />
                  Reset to baseline
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={onClearDebrief}>
                  Clear debrief
                </button>
              </div>
            </div>
          )}

          {selected.length > 0 && recs.length > 0 && (
            <>
              <div className="rec-list">
                {visibleRecs.map((rec, index) => (
                  <RecommendationCard
                    key={rec.signature}
                    rec={rec}
                    index={index}
                    primary={index === 0}
                    rating={latestRatingBySignature.get(rec.signature) ?? null}
                    onApply={onApplyRecommendation}
                    onRate={onRateAdvice}
                  />
                ))}
              </div>
              {recs.length > 4 && (
                <button type="button" className="btn btn-ghost btn-block show-all-btn" onClick={() => setShowAll((value) => !value)}>
                  {showAll ? 'Show fewer suggestions' : `Show all ${recs.length} suggestions`}
                </button>
              )}
              {setup.appliedRules.length > 0 && (
                <p className="plan-applied-note">
                  {setup.appliedRules.length} change{setup.appliedRules.length === 1 ? '' : 's'} applied from plans.
                  Use Undo in the notification if a change does not feel right on track.
                </p>
              )}
            </>
          )}
        </section>
      </div>

      <div className="engineer-lower">
        <section className="card map-card">
          <div className="card-head">
            <div>
              <span className="eyebrow">Handling map</span>
              <h2>Where the balance sits</h2>
              <p>{balance.summary}</p>
            </div>
            <div className="map-key" aria-hidden="true">
              <span>
                <i className="mini-dot mini-dot-understeer" /> Push
              </span>
              <span>
                <i className="mini-dot mini-dot-balanced" /> Neutral
              </span>
              <span>
                <i className="mini-dot mini-dot-oversteer" /> Loose
              </span>
            </div>
          </div>
          <BalanceMap result={balance} />
        </section>

        <section className="card tyre-card">
          <div className="tyre-head">
            <div>
              <span className="eyebrow">Tyre readings</span>
              <h2>Read the tread</h2>
              <p>Optional. Enter outer, middle and inner tread temps after a run. Guidance thresholds use °C.</p>
            </div>
            <div className="unit-toggle" role="group" aria-label="Temperature unit">
              <button
                type="button"
                className={setup.tempReadings.unit === 'C' ? 'is-active' : ''}
                aria-pressed={setup.tempReadings.unit === 'C'}
                onClick={() => changeUnit('C')}
              >
                °C
              </button>
              <button
                type="button"
                className={setup.tempReadings.unit === 'F' ? 'is-active' : ''}
                aria-pressed={setup.tempReadings.unit === 'F'}
                onClick={() => changeUnit('F')}
              >
                °F
              </button>
            </div>
          </div>

          <div className="tyre-grid">
            {CORNER_ORDER.map((corner) => {
              const values = setup.tempReadings.corners[corner.id];
              const summary = completeByCorner.get(corner.id);
              return (
                <div className={`tyre-corner ${summary ? 'is-complete' : ''}`} key={corner.id}>
                  <div className="tyre-corner-head">
                    <span className="corner-tag corner-tag-lg">{corner.tag}</span>
                    <span className="tyre-corner-name">{corner.name}</span>
                    {summary && (
                      <span className="tyre-corner-avg">
                        avg {Math.round(displayTemp(summary.avg))}°{setup.tempReadings.unit}
                      </span>
                    )}
                  </div>
                  <div className="tyre-inputs">
                    {(['outer', 'middle', 'inner'] as (keyof TempCorner)[]).map((field) => (
                      <label key={field}>
                        <span>{field === 'outer' ? 'OUT' : field === 'middle' ? 'MID' : 'IN'}</span>
                        <OptionalNumberInput
                          value={values[field]}
                          ariaLabel={`${corner.name} ${field} temperature`}
                          onCommit={(value) => updateCorner(corner.id, field, value)}
                        />
                      </label>
                    ))}
                  </div>
                  <div className="tyre-corner-foot">
                    {summary ? (
                      <>
                        <span>Spread {Math.round(displaySpread(summary.spread))}°</span>
                        <span>
                          In−out {summary.innerMinusOuter >= 0 ? '+' : '−'}
                          {Math.abs(Math.round(displaySpread(summary.innerMinusOuter)))}°
                        </span>
                      </>
                    ) : (
                      <span className="tyre-needs">Enter all three readings</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {tyreAnalysis.hasData ? (
            <div className="tyre-insights">
              {tyreAnalysis.insights.map((insight: Insight) => (
                <div className={`tyre-insight tyre-insight-${insight.tone}`} key={insight.id}>
                  <ToneIcon tone={insight.tone} />
                  <div>
                    <strong>{insight.title}</strong>
                    <small>{insight.detail}</small>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="tyre-empty">
              <CircleDot size={18} />
              <span>Enter all three readings for at least one corner to unlock pressure and camber hints.</span>
            </div>
          )}

          <div className="tyre-foot">
            <span>
              <Wind size={13} />
              Readings are saved with this setup and stay on this device.
            </span>
            {tyreAnalysis.hasData && (
              <button type="button" className="text-link" onClick={clearTyreReadings}>
                Clear readings
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
