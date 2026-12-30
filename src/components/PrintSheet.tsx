import { Printer } from 'lucide-react';
import { useMemo } from 'react';
import type { BalanceResult } from '../lib/analysis';
import { buildPlan } from '../lib/advice';
import { describeConditions } from '../lib/conditions';
import { PARAM_KEYS, type CornerId, type SavedSetup } from '../types';
import { formatParamValue, PARAM_META } from '../lib/params';
import { formatLapTime } from '../lib/runs';
import { computeConditionEffect } from '../lib/conditions';
import { Modal } from './Modal';

const CORNERS: { id: CornerId; name: string }[] = [
  { id: 'lf', name: 'LF' },
  { id: 'rf', name: 'RF' },
  { id: 'lr', name: 'LR' },
  { id: 'rr', name: 'RR' },
];

function signed(value: number): string {
  const rounded = Math.round(value);
  if (rounded > 0) return `+${rounded}`;
  if (rounded < 0) return `−${Math.abs(rounded)}`;
  return '0';
}

function signedDecimal(value: number): string {
  const rounded = Number(value.toFixed(1));
  if (rounded > 0) return `+${rounded.toFixed(1)}`;
  if (rounded < 0) return `−${Math.abs(rounded).toFixed(1)}`;
  return '0.0';
}

function formatDate(time: number): string {
  return new Date(time).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function PrintSheet({
  open,
  setup,
  balance,
  onClose,
}: {
  open: boolean;
  setup: SavedSetup;
  balance: BalanceResult;
  onClose: () => void;
}) {
  const plan = useMemo(() => buildPlan(setup), [setup]);
  const conditions = useMemo(() => computeConditionEffect(setup.conditions), [setup.conditions]);
  const changed = useMemo(() => {
    const out: Record<string, boolean> = {};
    for (const key of PARAM_KEYS) {
      const value = setup.params[key];
      const ref = setup.reference.params[key];
      if (value === null || ref === null) continue;
      out[key] = Math.abs(value - ref) > 10 ** -PARAM_META[key].precision / 2;
    }
    return out;
  }, [setup.params, setup.reference.params]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Race engineer sheet"
      subtitle="Print or save as PDF. Use it at the rig or on the pit wall."
      size="lg"
      className="print-modal"
    >
      <div className="print-sheet" id="print-sheet">
        <header className="ps-head">
          <div>
            <span className="ps-brand">STINTCRAFT · SETUP STUDIO</span>
            <h1>{setup.name}</h1>
            <p>
              {setup.carName} · {setup.carClass} · {setup.track}
            </p>
          </div>
          <div className="ps-meta">
            <strong>{setup.reference.label}</strong>
            <span>{formatDate(Date.now())}</span>
          </div>
        </header>

        <section className="ps-grid ps-grid-top">
          <div className="ps-card ps-balance">
            <span className="ps-label">Balance forecast</span>
            <div className="ps-balance-row">
              <strong className={`ps-index tone-${balance.tone}`}>{signed(balance.overall)}</strong>
              <div>
                <strong>{balance.label}</strong>
                <small>{balance.headline}</small>
              </div>
            </div>
            <div className="ps-phases">
              {balance.phases.map((phase) => (
                <div key={phase.key}>
                  <span>{phase.short}</span>
                  <strong>{signed(phase.value)}</strong>
                  <small>{phase.word}</small>
                </div>
              ))}
            </div>
            <p className="ps-small">
              Conditions: {describeConditions(setup.conditions)}
              {conditions.applied && Math.abs(conditions.overallDelta) >= 0.05
                ? ` · forecast shift ${signedDecimal(conditions.overallDelta)}`
                : ''}
            </p>
          </div>

          <div className="ps-card">
            <span className="ps-label">Engineer plan</span>
            {plan.recommendations.length ? (
              <ol className="ps-plan">
                {plan.recommendations.slice(0, 3).map((rec) => (
                  <li key={rec.signature}>
                    <strong>{rec.title}</strong>
                    <small>
                      {rec.changeDetails.map((detail) => `${detail.short} ${detail.beforeText} → ${detail.afterText}`).join(' · ')}
                    </small>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="ps-small ps-muted">
                {setup.debrief.length
                  ? 'All suggested changes for this debrief are applied, or no rule is available.'
                  : 'No debrief selected in Race Engineer.'}
              </p>
            )}
          </div>
        </section>

        <section className="ps-card">
          <span className="ps-label">Setup values</span>
          <div className="ps-params">
            {PARAM_KEYS.map((key) => {
              const value = setup.params[key];
              if (value === null) return null;
              return (
                <div key={key} className={changed[key] ? 'is-changed' : ''}>
                  <span>{PARAM_META[key].label}</span>
                  <strong>
                    {formatParamValue(key, value)} {PARAM_META[key].unit === '%' ? '%' : PARAM_META[key].unit}
                  </strong>
                </div>
              );
            })}
          </div>
        </section>

        <section className="ps-grid">
          <div className="ps-card">
            <span className="ps-label">Tyre readings · °{setup.tempReadings.unit}</span>
            <div className="ps-tyres">
              {CORNERS.map((corner) => {
                const c = setup.tempReadings.corners[corner.id];
                return (
                  <div key={corner.id} className="ps-tyre">
                    <strong>{corner.name}</strong>
                    <div>
                      <span>OUT {c.outer ?? '—'}</span>
                      <span>MID {c.middle ?? '—'}</span>
                      <span>IN {c.inner ?? '—'}</span>
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="ps-small ps-muted">Leave blank for the garage. Write hot tread temperatures after the run.</p>
          </div>

          <div className="ps-card">
            <span className="ps-label">Recent runs</span>
            {setup.runs.length ? (
              <table className="ps-table">
                <thead>
                  <tr>
                    <th>Run</th>
                    <th>Lap</th>
                    <th>Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {setup.runs.slice(0, 6).map((run) => (
                    <tr key={run.id}>
                      <td>{run.label}</td>
                      <td>{formatLapTime(run.lapTimeMs)}</td>
                      <td>{run.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="ps-small ps-muted">No runs logged yet. Add runs on the Weekend page.</p>
            )}
          </div>
        </section>

        {setup.notes.trim() && (
          <section className="ps-card">
            <span className="ps-label">Setup notes</span>
            <p className="ps-notes">{setup.notes.trim().slice(0, 900)}</p>
          </section>
        )}

        <footer className="ps-foot">
          Stintcraft static estimate. Test every change on track. Exported from Stintcraft Setup Studio.
        </footer>
      </div>

      <div className="print-actions dialog-foot">
        <span className="dialog-foot-note">Tip: choose “Save as PDF” in the print dialog.</span>
        <div className="dialog-foot-actions">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Close
          </button>
          <button type="button" className="btn btn-ink" onClick={() => window.print()}>
            <Printer size={15} />
            Print / Save PDF
          </button>
        </div>
      </div>
    </Modal>
  );
}
