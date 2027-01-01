import { ShieldCheck, TriangleAlert } from 'lucide-react';
import type { PreviewCheckSummary } from './PreflightTypes';
import type { PreflightCheck } from '../lib/trust';
import { Modal } from './Modal';
import { CheckRow } from './ForecastModal';
import { GAME_TEXT, isLmu } from '../lib/game';

export function PreflightModal({
  open,
  setupName,
  checks,
  summary,
  onCancel,
  onExport,
}: {
  open: boolean;
  setupName: string;
  checks: PreflightCheck[];
  summary: PreviewCheckSummary;
  onCancel: () => void;
  onExport: () => void;
}) {
  const ext = GAME_TEXT.setupExt;
  const sim = GAME_TEXT.simName;
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title="Check before export"
      subtitle={`Review the checks for “${setupName}” before writing the ${sim} ${ext} file.`}
      size="lg"
    >
      <div className={`preflight-banner ${summary.errors ? 'is-error' : 'is-warn'}`}>
        <span className="preflight-banner-icon">
          {summary.errors ? <TriangleAlert size={20} /> : <ShieldCheck size={20} />}
        </span>
        <div>
          <strong>
            {summary.errors
              ? `${summary.errors} error${summary.errors === 1 ? '' : 's'} must be fixed before export`
              : `${summary.warnings} warning${summary.warnings === 1 ? '' : 's'} to review`}
          </strong>
          <p>
            {summary.errors
              ? 'Fix the values below in Setup Lab, or export a Stintcraft backup or CSV sheet instead.'
              : `You can still export. Check these points in the ${GAME_TEXT.garageName} before you load the setup on track.`}
          </p>
        </div>
      </div>

      <ul className="check-list check-list-modal">
        {checks.map((check) => (
          <CheckRow check={check} key={check.id} />
        ))}
      </ul>

      <div className="dialog-foot">
        <span className="dialog-foot-note">
          {summary.passed} check{summary.passed === 1 ? '' : 's'} passed
        </span>
        <div className="dialog-foot-actions">
          <button type="button" className="btn btn-ghost" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="btn btn-ink" onClick={onExport} disabled={summary.blocking}>
            {summary.blocking ? 'Fix errors first' : `Export ${isLmu() ? '.svm' : '.sto'} anyway`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
