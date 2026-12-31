import {
  ArrowRight,
  Check,
  CheckCircle2,
  Lightbulb,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  Wrench,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { normalizeBrief } from '../lib/brief';
import { analyzePurpose, PURPOSE_PRESETS } from '../lib/purpose';
import { solveIssue, type SolverRecommendation } from '../lib/solver';
import type { AdviceFeedbackEntry, SavedSetup, SymptomId } from '../types';
import { ConfidencePill } from './BalanceVisuals';

export const QUICK_FIX_EXAMPLES: { label: string; text: string }[] = [
  { label: "Won't turn in on entry", text: "The car won't turn in on entry." },
  { label: 'Snaps on exit', text: 'The rear snaps on exit when I get on the throttle.' },
  { label: 'Fronts lock under braking', text: 'The front left locks under braking.' },
  { label: 'Spins the rears out of slow corners', text: 'It spins the rear wheels out of slow corners.' },
  { label: 'Understeer in fast corners', text: 'The car pushes in fast corners.' },
  { label: 'Understeer', text: 'My car understeers.' },
  { label: 'Bottoming over bumps', text: 'The front bottoms out over bumps.' },
  { label: 'Overheating tyres', text: 'My tyres overheat and wear too fast.' },
];

function signed(value: number): string {
  if (value > 0) return `+${value}`;
  if (value < 0) return `−${Math.abs(value)}`;
  return '0';
}

function FixCard({
  rec,
  index,
  primary,
  onApply,
  onOpenBrief,
}: {
  rec: SolverRecommendation;
  index: number;
  primary: boolean;
  onApply: (rec: SolverRecommendation) => void;
  onOpenBrief?: () => void;
}) {
  const balanceMoved = rec.balanceBefore !== rec.balanceAfter;
  return (
    <article className={`solver-fix ${primary ? 'is-primary' : ''}`}>
      <div className="rec-top">
        <span className="rec-step">
          Fix {String(index + 1).padStart(2, '0')} · {primary ? 'Start here' : 'If it persists'}
        </span>
        <ConfidencePill confidence={rec.confidence} subtle={primary} />
      </div>
      <div className="rec-for">For: {rec.addressLabels.join(' + ')}</div>
      {rec.limitNote && (
        <div className="rec-limit">
          <ShieldCheck size={14} />
          <span>
            {rec.limitNote}
            {onOpenBrief && (
              <button type="button" className="text-link" onClick={onOpenBrief}>
                Edit limits
              </button>
            )}
          </span>
        </div>
      )}
      <h4>{rec.title}</h4>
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
      {rec.purposeNote && (
        <div className={`rec-purpose ${rec.purposeTone === 'conflicts' ? 'is-conflict' : ''}`}>
          {rec.purposeTone === 'conflicts' ? <TriangleAlert size={13} /> : <Check size={13} />}
          <span>{rec.purposeNote}</span>
        </div>
      )}
      <div className="rec-watch">
        <TriangleAlert size={14} />
        <span>
          <strong>Watch for:</strong> {rec.watch}
        </span>
      </div>
      <div className="solver-fix-foot">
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
          className={`btn ${primary ? 'btn-ink' : 'btn-ghost'} btn-sm`}
          onClick={() => onApply(rec)}
        >
          <Plus size={15} />
          {primary ? 'Apply this fix' : 'Apply fix'}
        </button>
      </div>
    </article>
  );
}

export function IssueSolver({
  idPrefix = 'solver',
  setup,
  feedback,
  seed,
  onApplyRecommendation,
  onOpenFullPlan,
  onResetSetup,
  onOpenBrief,
  onSavePurpose,
}: {
  idPrefix?: string;
  setup: SavedSetup;
  feedback: AdviceFeedbackEntry[];
  seed?: { id: number; text: string } | null;
  onApplyRecommendation: (rec: SolverRecommendation) => void;
  onOpenFullPlan: (symptoms: SymptomId[]) => void;
  onResetSetup: () => void;
  onOpenBrief?: () => void;
  onSavePurpose: (purpose: string) => void;
}) {
  const savedPurpose = normalizeBrief(setup.brief).purpose;
  const [purposeDraft, setPurposeDraft] = useState(savedPurpose);
  const [text, setText] = useState(seed?.text ?? '');
  const [submitted, setSubmitted] = useState(seed?.text.trim() ?? '');
  const [appliedNote, setAppliedNote] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    setPurposeDraft(savedPurpose);
  }, [setup.id, savedPurpose]);

  useEffect(() => {
    if (!seed?.text) return;
    setText(seed.text);
    setSubmitted(seed.text.trim());
    setAppliedNote(null);
    setShowAll(false);
  }, [seed?.id, seed?.text]);

  const solution = useMemo(
    () => (submitted ? solveIssue(submitted, setup, feedback) : null),
    [submitted, setup, feedback],
  );

  const commitPurpose = (value = purposeDraft) => {
    const clean = value.trim().slice(0, 80);
    setPurposeDraft(clean);
    if (clean === savedPurpose) return;
    onSavePurpose(clean);
  };

  const runIssue = (value: string) => {
    const clean = value.trim();
    if (!clean) return;
    setText(clean);
    setSubmitted(clean);
    setAppliedNote(null);
    setShowAll(false);
  };

  const applyFix = (rec: SolverRecommendation) => {
    onApplyRecommendation(rec);
    setAppliedNote(rec.title);
  };

  const recs = solution?.plan.recommendations ?? [];
  const visibleRecs = showAll ? recs : recs.slice(0, 2);
  const applyNoteVisible =
    appliedNote !== null && !recs.some((rec) => rec.title === appliedNote);
  const inputId = `${idPrefix}-issue`;
  const purposeInputId = `${idPrefix}-purpose`;
  const activePurposeTags = analyzePurpose(savedPurpose).tags;

  return (
    <section className="solver-card" aria-label="Quick Fix">
      <div className="solver-head">
        <div>
          <span className="eyebrow eyebrow-light">
            <Sparkles size={13} />
            Quick Fix
          </span>
          <h2>Type the problem. Get the fix.</h2>
          <p>
            Describe what the car did in your own words. Stintcraft finds the handling symptom, picks the first
            setup change and shows you the value to set.
          </p>
        </div>
        <span className="solver-head-badge">
          <Wrench size={15} />
          Auto solver
        </span>
      </div>

      <div className="solver-purpose">
        <div className="solver-purpose-head">
          <label htmlFor={purposeInputId} className="solver-purpose-label">
            What is this setup for?
          </label>
          <span className="solver-purpose-hint">
            Saved with this setup. Quick Fix uses it to rank and explain every fix.
          </span>
        </div>
        <div className="solver-purpose-row">
          <input
            id={purposeInputId}
            type="text"
            value={purposeDraft}
            onChange={(event) => setPurposeDraft(event.target.value)}
            onBlur={() => commitPurpose()}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                commitPurpose();
              }
            }}
            placeholder="e.g. Qualifying, Sprint, Enduro, Wet, Aggressive, Safe (hybrid wet + dry)"
            maxLength={80}
          />
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => commitPurpose()}
            disabled={purposeDraft.trim().slice(0, 80) === savedPurpose}
          >
            Save purpose
          </button>
          {(savedPurpose || purposeDraft.trim()) && (
            <button
              type="button"
              className="text-link"
              onClick={() => {
                setPurposeDraft('');
                commitPurpose('');
              }}
            >
              Clear
            </button>
          )}
        </div>
        <div className="solver-purpose-presets" aria-label="Setup purpose examples">
          <span>Quick pick:</span>
          {PURPOSE_PRESETS.map((preset) => {
            const presetTags = analyzePurpose(preset.value).tags;
            const active = presetTags.length > 0 && presetTags.every((tag) => activePurposeTags.includes(tag));
            return (
              <button
                key={preset.value}
                type="button"
                className={active ? 'is-active' : ''}
                onClick={() => {
                  setPurposeDraft(preset.value);
                  commitPurpose(preset.value);
                }}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="solver-input-row">
        <label htmlFor={inputId} className="sr-only">
          Describe your car issue
        </label>
        <textarea
          id={inputId}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              runIssue(text);
            }
          }}
          placeholder="e.g. It won't turn in on entry and snaps on exit when I open the throttle"
          rows={2}
          maxLength={400}
        />
        <button type="button" className="btn btn-lime solver-submit" onClick={() => runIssue(text)} disabled={!text.trim()}>
          <Wrench size={16} />
          Get my fix
        </button>
      </div>

      <div className="solver-examples" aria-label="Example issues">
        <span>Try one:</span>
        {QUICK_FIX_EXAMPLES.map((example) => (
          <button
            key={example.label}
            type="button"
            className={submitted === example.text ? 'is-active' : ''}
            onClick={() => runIssue(example.text)}
          >
            {example.label}
          </button>
        ))}
      </div>

      {solution && (
        <div className="solver-result" aria-live="polite">
          <div className="solver-result-head">
            <div>
              <span className="eyebrow">Your fix</span>
              <h3>
                {solution.symptoms.length === 0
                  ? 'Tell me a little more'
                  : recs.length > 0
                    ? recs[0].title
                    : 'No automatic change left'}
              </h3>
            </div>
            {solution.symptoms.length > 0 && recs.length > 0 && (
              <ConfidencePill confidence={recs[0].confidence} />
            )}
          </div>

          <p className="solver-summary">{solution.summary}</p>

          {solution.purpose.raw && (
            <div className="solver-purpose-result">
              <div className="solver-purpose-result-head">
                <span className="solver-heard-label">Purpose kept in mind</span>
                <strong>{solution.purpose.label}</strong>
              </div>
              <p>{solution.purpose.summary}</p>
              {solution.purpose.focus.length > 0 && (
                <ul>
                  {solution.purpose.focus.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {solution.symptoms.length > 0 && (
            <div className="solver-heard">
              <span className="solver-heard-label">I heard</span>
              {solution.matches.map((match) => (
                <span className="solver-chip" key={match.symptom}>
                  <Check size={12} strokeWidth={3} />
                  {match.label}
                </span>
              ))}
            </div>
          )}

          {solution.plan.conflicts.length > 0 && (
            <div className="solver-note is-warn">
              <TriangleAlert size={15} />
              <span>
                This issue mixes opposite symptoms ({solution.plan.conflicts.map((conflict) => conflict.a.label).join(', ')}{' '}
                and {solution.plan.conflicts.map((conflict) => conflict.b.label).join(', ')}). Apply the first fix,
                re-test, then describe what is left.
              </span>
            </div>
          )}

          {applyNoteVisible && (
            <div className="solver-note is-ok" role="status">
              <CheckCircle2 size={15} />
              <span>
                <strong>Applied: {appliedNote}.</strong> Run 3–5 laps, then type the issue again if it is still there.
              </span>
            </div>
          )}

          {solution.symptoms.length === 0 && solution.tips.length === 0 && (
            <div className="solver-note">
              <Lightbulb size={15} />
              <span>
                Mention what the car does and where: entry, apex, exit, slow corners or fast corners. For example:
                “pushes in slow corners” or “wheelspin on exit”.
              </span>
            </div>
          )}

          {solution.symptoms.length > 0 && recs.length === 0 && (
            <div className="solver-note">
              {solution.plan.hiddenByApplication > 0 ? <CheckCircle2 size={15} /> : <TriangleAlert size={15} />}
              <span>
                {solution.plan.hiddenByApplication > 0
                  ? 'The matching fixes are already on this setup. Test the car before you change anything else.'
                  : solution.plan.blockedByLimit > 0
                    ? 'Every matching fix would go outside your season/BOP limits. Raise a limit in the session brief or change the value by hand in Setup Lab.'
                    : 'The needed controls are missing from this setup or already at their limit. You can reset to baseline and try again.'}
              </span>
            </div>
          )}

          {visibleRecs.length > 0 && (
            <div className="solver-fixes">
              {visibleRecs.map((rec, index) => (
                <FixCard
                  key={rec.signature}
                  rec={rec}
                  index={index}
                  primary={index === 0}
                  onApply={applyFix}
                  onOpenBrief={onOpenBrief}
                />
              ))}
            </div>
          )}

          {recs.length > 2 && (
            <button type="button" className="text-link solver-more" onClick={() => setShowAll((value) => !value)}>
              {showAll ? 'Show fewer fixes' : `Show ${recs.length - 2} more fix${recs.length - 2 === 1 ? '' : 'es'}`}
            </button>
          )}

          {solution.tips.length > 0 && (
            <div className="solver-tips">
              <span className="solver-tips-title">
                <Lightbulb size={14} />
                Extra advice
              </span>
              <ul>
                {solution.tips.map((tip) => (
                  <li key={tip.title}>
                    <strong>{tip.title}.</strong> {tip.detail}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="solver-foot">
            <span>Static estimate. Apply one change, then test it on track.</span>
            <div className="solver-foot-actions">
              {solution.symptoms.length > 0 && recs.length === 0 && solution.plan.hiddenByApplication === 0 && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={onResetSetup}>
                  <RotateCcw size={14} />
                  Reset to baseline
                </button>
              )}
              {solution.symptoms.length > 0 && (
                <button
                  type="button"
                  className="btn btn-ink btn-sm"
                  onClick={() => onOpenFullPlan(solution.symptoms)}
                >
                  Open in Race Engineer
                  <ArrowRight size={14} />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
