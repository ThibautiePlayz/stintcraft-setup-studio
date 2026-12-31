import { RefreshCw, SlidersHorizontal, Wrench } from 'lucide-react';
import { IssueSolver } from '../components/IssueSolver';
import { SessionBriefCard } from '../components/SessionBrief';
import type { Recommendation } from '../lib/advice';
import type { AdviceFeedbackEntry, SavedSetup, SymptomId } from '../types';

const STEPS: { icon: typeof Wrench; title: string; detail: string }[] = [
  {
    icon: Wrench,
    title: 'Describe the problem',
    detail: 'Use your own words. Include the corner phase when you can: entry, apex or exit.',
  },
  {
    icon: SlidersHorizontal,
    title: 'Apply one fix',
    detail: 'Stintcraft shows the exact control, the new value and the reason behind the change.',
  },
  {
    icon: RefreshCw,
    title: 'Re-test and repeat',
    detail: 'Run 3–5 laps. If the issue is still there, type it again for the next fix.',
  },
];

export function QuickFix({
  setup,
  feedback,
  seed,
  onApplyRecommendation,
  onOpenFullPlan,
  onResetSetup,
  onOpenDetails,
  onOpenPrint,
  onOpenBrief,
  onSavePurpose,
}: {
  setup: SavedSetup;
  feedback: AdviceFeedbackEntry[];
  seed: { id: number; text: string } | null;
  onApplyRecommendation: (rec: Recommendation) => void;
  onOpenFullPlan: (symptoms: SymptomId[]) => void;
  onResetSetup: () => void;
  onOpenDetails: () => void;
  onOpenPrint: () => void;
  onOpenBrief: () => void;
  onSavePurpose: (purpose: string) => void;
}) {
  return (
    <div className="page quickfix-page">
      <header className="page-heading">
        <div>
          <div className="kicker-row">
            <span className="kicker">Stintcraft Setup Studio</span>
            <span className="kicker-sep">/</span>
            <span className="kicker-muted">Quick Fix</span>
          </div>
          <h1>Quick Fix</h1>
          <p className="page-sub">
            Type the issue in your own words. Get a setup change to try, with the reason and the value to set.
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-ghost" onClick={onOpenPrint}>
            Print sheet
          </button>
          <button type="button" className="btn btn-ghost" onClick={onOpenDetails}>
            Details
          </button>
        </div>
      </header>

      <SessionBriefCard setup={setup} onEdit={onOpenBrief} />

      <IssueSolver
        idPrefix="quickfix-page"
        setup={setup}
        feedback={feedback}
        seed={seed}
        onApplyRecommendation={onApplyRecommendation}
        onOpenFullPlan={onOpenFullPlan}
        onResetSetup={onResetSetup}
        onOpenBrief={onOpenBrief}
        onSavePurpose={onSavePurpose}
      />

      <section className="quickfix-steps" aria-label="How Quick Fix works">
        {STEPS.map((step, index) => {
          const Icon = step.icon;
          return (
            <article key={step.title} className="quickfix-step">
              <span className="quickfix-step-num">
                <Icon size={16} />
                {String(index + 1).padStart(2, '0')}
              </span>
              <strong>{step.title}</strong>
              <p>{step.detail}</p>
            </article>
          );
        })}
      </section>
    </div>
  );
}
