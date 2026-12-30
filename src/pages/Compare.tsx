import {
  ArrowLeftRight,
  ArrowRight,
  GitCompareArrows,
  SlidersHorizontal,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { BalanceMap } from '../components/BalanceMap';
import { PhaseStrip } from '../components/BalanceVisuals';
import { getParamDiffs, getRawDiffs, computeBalance } from '../lib/analysis';
import { PARAM_KEYS, type AppPage, type RawField, type SavedSetup, type SetupParams } from '../types';

interface ResolvedOption {
  key: string;
  name: string;
  carName: string;
  track: string;
  params: SetupParams;
  rawFields: RawField[];
  isBaseline: boolean;
  setupId: string;
  referenceLabel: string;
}

function signed(value: number): string {
  if (value > 0) return `+${value}`;
  if (value < 0) return `−${Math.abs(value)}`;
  return '0';
}

function resolveOption(key: string, setups: SavedSetup[]): ResolvedOption | null {
  if (key.startsWith('baseline:')) {
    const id = key.slice('baseline:'.length);
    const setup = setups.find((item) => item.id === id);
    if (!setup) return null;
    return {
      key,
      name: `${setup.name} · ${setup.reference.label}`,
      carName: setup.carName,
      track: setup.track,
      params: setup.reference.params,
      rawFields: setup.reference.rawFields,
      isBaseline: true,
      setupId: setup.id,
      referenceLabel: setup.reference.label,
    };
  }
  const setup = setups.find((item) => item.id === key);
  if (!setup) return null;
  return {
    key,
    name: setup.name,
    carName: setup.carName,
    track: setup.track,
    params: setup.params,
    rawFields: setup.rawFields,
    isBaseline: false,
    setupId: setup.id,
    referenceLabel: setup.reference.label,
  };
}

function formatRawValue(value: number | null): string {
  if (value === null) return '—';
  return Math.abs(value) >= 1000 ? value.toFixed(2) : value.toFixed(4);
}

function CompareSelect({
  label,
  tag,
  value,
  setups,
  onChange,
}: {
  label: string;
  tag: string;
  value: string;
  setups: SavedSetup[];
  onChange: (value: string) => void;
}) {
  return (
    <label className="compare-side">
      <span className="compare-tag">{tag}</span>
      <span className="compare-label">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)} aria-label={label}>
        <optgroup label="Saved setups">
          {setups.map((setup) => (
            <option key={setup.id} value={setup.id}>
              {setup.name} · {setup.carName}
            </option>
          ))}
        </optgroup>
        <optgroup label="Baselines">
          {setups.map((setup) => (
            <option key={`baseline:${setup.id}`} value={`baseline:${setup.id}`}>
              {setup.name} · {setup.reference.label}
            </option>
          ))}
        </optgroup>
      </select>
    </label>
  );
}

export function Compare({
  setup,
  setups,
  onSelectSetup,
  onNavigate,
}: {
  setup: SavedSetup;
  setups: SavedSetup[];
  onSelectSetup: (id: string) => void;
  onNavigate: (page: AppPage) => void;
}) {
  const [leftKey, setLeftKey] = useState(`baseline:${setup.id}`);
  const [rightKey, setRightKey] = useState(setup.id);

  useEffect(() => {
    setLeftKey(`baseline:${setup.id}`);
    setRightKey(setup.id);
  }, [setup.id]);

  const validKeys = useMemo(() => {
    const keys = new Set<string>();
    for (const item of setups) {
      keys.add(item.id);
      keys.add(`baseline:${item.id}`);
    }
    return keys;
  }, [setups]);

  useEffect(() => {
    const fallback = setups[0];
    if (!fallback) return;
    if (!validKeys.has(leftKey)) setLeftKey(`baseline:${fallback.id}`);
    if (!validKeys.has(rightKey)) setRightKey(fallback.id);
  }, [validKeys, leftKey, rightKey, setups]);

  const fallback = setups[0];
  const left =
    resolveOption(leftKey, setups) ??
    resolveOption(`baseline:${fallback.id}`, setups) ??
    resolveOption(fallback.id, setups);
  const right =
    resolveOption(rightKey, setups) ?? resolveOption(fallback.id, setups) ?? left;

  if (!left || !right) return null;

  const balanceShift = computeBalance(right.params, left.params, left.name);
  const diffs = getParamDiffs(right.params, left.params);
  const raw = getRawDiffs(right.rawFields, left.rawFields);

  const commonKeys = PARAM_KEYS.filter(
    (key) => left.params[key] !== null && right.params[key] !== null,
  );
  const identicalCount = commonKeys.length - diffs.length;
  const rawUnion = new Set<string>();
  left.rawFields.forEach((field) => rawUnion.add(field.name));
  right.rawFields.forEach((field) => rawUnion.add(field.name));
  const similarity =
    commonKeys.length > 0
      ? (Math.max(0, identicalCount) / commonKeys.length) * 100
      : rawUnion.size > 0
        ? Math.max(0, 1 - raw.changed.length / rawUnion.size) * 100
        : 100;

  const shift = balanceShift.overall;
  const shiftLabel = shift > 0 ? 'Toward oversteer' : shift < 0 ? 'Toward understeer' : 'No overall shift';
  const shiftTone = shift > 0 ? 'over' : shift < 0 ? 'under' : 'balanced';
  const shiftCopy =
    shift > 0
      ? 'Setup B moves the balance toward more rotation.'
      : shift < 0
        ? 'Setup B moves the balance toward more stability.'
        : 'Setup B keeps the same overall balance as A.';

  const canOpenRight = !right.isBaseline;

  return (
    <div className="page compare-page">
      <header className="page-heading">
        <div>
          <div className="kicker-row">
            <span className="kicker">Compare</span>
            <span className="kicker-sep">/</span>
            <span className="kicker-muted">A/B setup diff</span>
          </div>
          <h1>Compare setups</h1>
          <p className="page-sub">
            Put two setups side by side. See every value that changed, how far the balance moved and what drives
            the difference.
          </p>
        </div>
        <div className="page-actions">
          {canOpenRight && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                onSelectSetup(right.setupId);
                onNavigate('lab');
              }}
            >
              <SlidersHorizontal size={15} />
              Open B in Setup Lab
            </button>
          )}
        </div>
      </header>

      <section className="compare-selectors card" aria-label="Choose setups to compare">
        <CompareSelect label="Setup A · anchor" tag="A" value={leftKey} setups={setups} onChange={setLeftKey} />
        <button
          type="button"
          className="swap-btn"
          onClick={() => {
            setLeftKey(rightKey);
            setRightKey(leftKey);
          }}
          aria-label="Swap setup A and setup B"
          title="Swap A and B"
        >
          <ArrowLeftRight size={17} />
        </button>
        <CompareSelect label="Setup B · compared" tag="B" value={rightKey} setups={setups} onChange={setRightKey} />
        <div className="compare-meta">
          <div>
            <span className="eyebrow">A</span>
            <strong>{left.name}</strong>
            <small>
              {left.carName} · {left.track} · {left.isBaseline ? 'saved baseline' : 'working setup'}
            </small>
          </div>
          <div>
            <span className="eyebrow">B</span>
            <strong>{right.name}</strong>
            <small>
              {right.carName} · {right.track} · {right.isBaseline ? 'saved baseline' : 'working setup'}
            </small>
          </div>
        </div>
      </section>

      <section className="compare-stats" aria-label="Comparison summary">
        <div className="compare-stat compare-stat-main">
          <div className="compare-stat-head">
            <span className="eyebrow eyebrow-light">Balance shift · B vs A</span>
            <span className="compare-anchor-note">A sits on the centre line</span>
          </div>
          <div className="stat-main-row">
            <span className={`stat-big stat-tone-${shiftTone}`}>{signed(shift)}</span>
            <div>
              <strong>{shiftLabel}</strong>
              <small>{shiftCopy}</small>
            </div>
          </div>
          <PhaseStrip phases={balanceShift.phases} variant="dark" compact />
        </div>

        <div className="compare-stat card">
          <span className="eyebrow">Mapped controls</span>
          <div className="stat-value">
            {diffs.length}
            <small> changed</small>
          </div>
          <p>
            {commonKeys.length} shared control{commonKeys.length === 1 ? '' : 's'} compared
            {raw.otherChanged.length > 0
              ? ` · ${raw.otherChanged.length} file-only change${raw.otherChanged.length === 1 ? '' : 's'}`
              : ''}
            .
          </p>
        </div>

        <div className="compare-stat card">
          <span className="eyebrow">Setup match</span>
          <div className="stat-value">
            {Math.round(similarity)}
            <small>%</small>
          </div>
          <div className="stat-meter" aria-hidden="true">
            <span style={{ width: `${Math.max(2, Math.min(100, similarity))}%` }} />
          </div>
          <p>
            {commonKeys.length > 0
              ? `${Math.max(0, identicalCount)} of ${commonKeys.length} shared controls are identical.`
              : 'Similarity is based on raw file fields.'}
          </p>
        </div>
      </section>

      <div className="compare-grid">
        <section className="card diff-card">
          <div className="card-head">
            <div>
              <span className="eyebrow">Control differences</span>
              <h2>What changed from A to B</h2>
              <p>Mapped garage controls only. The effect tag shows which way each change pulls the balance.</p>
            </div>
            <span className="diff-count-pill">
              {diffs.length} change{diffs.length === 1 ? '' : 's'}
            </span>
          </div>

          {diffs.length > 0 ? (
            <div className="diff-table">
              <div className="diff-table-head">
                <span>Control</span>
                <span>Value · A to B</span>
                <span>Delta</span>
              </div>
              {diffs.map((diff) => {
                const effectClass =
                  diff.effect > 0.4 ? 'is-over' : diff.effect < -0.4 ? 'is-under' : 'is-neutral';
                return (
                  <div className="diff-row" key={diff.key}>
                    <div className="diff-name">
                      <strong>{diff.label}</strong>
                      <span className={`effect-tag ${effectClass}`}>{diff.effectLabel}</span>
                    </div>
                    <div className="diff-values">
                      <span className="diff-from">{diff.beforeText}</span>
                      <ArrowRight size={13} />
                      <span className="diff-to">{diff.afterText}</span>
                      <em>{diff.unit === '%' ? '%' : diff.unit}</em>
                    </div>
                    <div className={`diff-delta ${diff.direction === 'up' ? 'is-up' : 'is-down'}`}>
                      {diff.deltaText}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="compare-empty">
              <span className="compare-empty-icon">
                <GitCompareArrows size={24} />
              </span>
              <strong>No mapped control differs between A and B.</strong>
              <p>
                {raw.otherChanged.length > 0
                  ? 'There are still file-only changes, listed below.'
                  : 'Pick another setup or baseline above, or make a change in Setup Lab.'}
              </p>
            </div>
          )}

          {raw.otherChanged.length > 0 && (
            <details className="raw-diff">
              <summary>
                <span>Other file fields changed</span>
                <span className="raw-diff-count">{raw.otherChanged.length}</span>
              </summary>
              <div className="raw-diff-list">
                {raw.otherChanged.map((item) => (
                  <div className="raw-diff-row" key={item.name}>
                    <code>{item.name}</code>
                    <span>
                      {formatRawValue(item.before)}
                      <ArrowRight size={12} />
                      {formatRawValue(item.after)}
                    </span>
                  </div>
                ))}
              </div>
              <p className="raw-diff-note">
                These values are stored in the file but do not map to a Setup Lab control. Change them in Setup Lab
                → File fields.
              </p>
            </details>
          )}
        </section>

        <div className="compare-side-col">
          <section className="card map-card">
            <div className="card-head">
              <div>
                <span className="eyebrow">Balance of B vs A</span>
                <h2>Where B moves the balance</h2>
                <p>Setup A is the neutral centre. Points show where setup B shifts each phase.</p>
              </div>
            </div>
            <BalanceMap result={balanceShift} title={`Balance shift from ${left.name} to ${right.name}`} />
          </section>

          <section className="card compare-levers">
            <div className="card-head">
              <div>
                <span className="eyebrow">Biggest movers</span>
                <h2>What drives the shift</h2>
              </div>
            </div>
            {balanceShift.drivers.length > 0 ? (
              <div className="lever-list lever-list-compare">
                {balanceShift.drivers.slice(0, 4).map((driver) => (
                  <div className="lever-row" key={driver.id}>
                    <span
                      className={`lever-amount ${
                        driver.amount > 0 ? 'is-over' : driver.amount < 0 ? 'is-under' : 'is-neutral'
                      }`}
                    >
                      {driver.amount > 0 ? '+' : driver.amount < 0 ? '−' : '±'}
                      {Math.abs(driver.amount).toFixed(1)}
                    </span>
                    <span className="lever-text">
                      <strong>{driver.label}</strong>
                      <small>{driver.detail}</small>
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="compare-levers-empty">
                No balance movement. The two setups match on every mapped control that drives the forecast.
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
