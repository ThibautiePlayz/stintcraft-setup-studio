import { Check, ShieldCheck, TriangleAlert } from 'lucide-react';
import { useMemo } from 'react';
import type { BalanceResult } from '../lib/analysis';
import { explainForecast, getPreflightChecks, preflightSummary, type PreflightCheck } from '../lib/trust';
import type { SavedSetup } from '../types';
import { Modal } from './Modal';

function signed(value: number, digits = 1): string {
  const rounded = Number(value.toFixed(digits));
  if (rounded > 0) return `+${rounded.toFixed(digits)}`;
  if (rounded < 0) return `−${Math.abs(rounded).toFixed(digits)}`;
  return (0).toFixed(digits);
}

export function CheckRow({ check }: { check: PreflightCheck }) {
  return (
    <li className={`check-row check-row-${check.severity}`}>
      <span className="check-row-icon" aria-hidden="true">
        {check.severity === 'pass' ? <Check size={13} strokeWidth={3} /> : <TriangleAlert size={14} />}
      </span>
      <div>
        <strong>{check.title}</strong>
        <small>{check.detail}</small>
      </div>
    </li>
  );
}

export function ForecastModal({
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
  const explanation = useMemo(() => explainForecast(setup, balance), [setup, balance]);
  const checks = useMemo(() => getPreflightChecks(setup), [setup]);
  const summary = preflightSummary(checks);
  const maxDriver = Math.max(1, ...explanation.drivers.map((driver) => Math.abs(driver.amount)));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Why this forecast?"
      subtitle="See what drives the balance estimate, what it assumes, and what the export check found."
      size="lg"
    >
      <div className="trust-body">
        <div className="trust-hero">
          <div>
            <span className="eyebrow">Forecast</span>
            <strong>{balance.headline}</strong>
            <p>{balance.summary}</p>
          </div>
          <div className="trust-score">
            <span>Index</span>
            <strong>{signed(balance.overall, 0)}</strong>
            <small>{balance.label}</small>
          </div>
        </div>

        <p className="trust-conditions">
          <strong>Conditions:</strong> {explanation.conditionsLabel}. {explanation.conditionsNote}
        </p>

        <section className="trust-section">
          <h3>What moves this forecast</h3>
          {explanation.drivers.length ? (
            <div className="trust-drivers">
              {explanation.drivers.map((driver) => (
                <div className="trust-driver" key={driver.id}>
                  <div className="trust-driver-head">
                    <span>
                      <strong>{driver.label}</strong>
                      <small>{driver.detail}</small>
                    </span>
                    <em className={driver.amount > 0 ? 'is-over' : driver.amount < 0 ? 'is-under' : ''}>
                      {signed(driver.amount)}
                    </em>
                  </div>
                  <div className="trust-bar" aria-hidden="true">
                    <span
                      className={driver.amount >= 0 ? 'is-over' : 'is-under'}
                      style={{ width: `${Math.max(4, Math.abs(driver.amount) / maxDriver * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="trust-empty">
              No mapped control or condition moves this setup away from {setup.reference.label} yet.
            </p>
          )}
        </section>

        {explanation.changedDrivers.length > 0 && (
          <section className="trust-section">
            <h3>Effect of each changed control on its own</h3>
            <div className="trust-changes">
              {explanation.changedDrivers.map((item) => (
                <div className="trust-change" key={item.key}>
                  <span>
                    <strong>{item.label}</strong>
                    <small>{item.deltaText}</small>
                  </span>
                  <em className={item.effect > 0.4 ? 'is-over' : item.effect < -0.4 ? 'is-under' : ''}>
                    {signed(item.effect)}
                  </em>
                </div>
              ))}
            </div>
            <p className="trust-note">
              Each value is tested alone against the baseline, so the effects do not add up to the full index when
              several controls work together.
            </p>
          </section>
        )}

        <section className="trust-section">
          <h3>How the forecast is built</h3>
          <ul className="trust-assumptions">
            {explanation.assumptions.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>

        <section className="trust-section">
          <div className="trust-section-head">
            <h3>Pre-export checks</h3>
            <span className={`preflight-pill ${summary.errors ? 'is-error' : summary.warnings ? 'is-warn' : 'is-pass'}`}>
              <ShieldCheck size={12} />
              {summary.errors
                ? `${summary.errors} error${summary.errors === 1 ? '' : 's'} · ${summary.warnings} warning${summary.warnings === 1 ? '' : 's'}`
                : summary.warnings
                  ? `${summary.warnings} warning${summary.warnings === 1 ? '' : 's'}`
                  : 'All checks passed'}
            </span>
          </div>
          <ul className="check-list">
            {checks.map((check) => (
              <CheckRow check={check} key={check.id} />
            ))}
          </ul>
        </section>
      </div>

      <div className="dialog-foot">
        <span className="dialog-foot-note">Model v1.1 · static setup estimate</span>
        <button type="button" className="btn btn-ink btn-sm" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  );
}
