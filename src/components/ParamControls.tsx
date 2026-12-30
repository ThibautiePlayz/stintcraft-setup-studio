import { RotateCcw } from 'lucide-react';
import type { CSSProperties } from 'react';
import type { ParamKey, SavedSetup } from '../types';
import {
  PARAM_META,
  formatParamValue,
} from '../lib/params';
import { formatBriefLimitText, getBriefLimit, getEffectiveLimits } from '../lib/brief';
import { seasonLimitsFor } from '../lib/seasonLimits';
import { StepperInput } from './NumberInput';

function percentOf(value: number, min: number, max: number): number {
  if (max <= min) return 50;
  return Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100));
}

function isChanged(value: number | null, baseline: number | null, precision: number): boolean {
  if (value === null || baseline === null) return false;
  return Math.abs(value - baseline) > 10 ** -precision / 2;
}

export function ParamSlider({
  setup,
  paramKey,
  onChange,
  onReset,
}: {
  setup: SavedSetup;
  paramKey: ParamKey;
  onChange: (key: ParamKey, value: number) => void;
  onReset: (key: ParamKey) => void;
}) {
  const meta = PARAM_META[paramKey];
  const value = setup.params[paramKey];
  const baseline = setup.reference.params[paramKey];
  const changed = isChanged(value, baseline, meta.precision);

  if (value === null) {
    return (
      <div className="param-row param-row-disabled">
        <div className="param-info">
          <div className="param-label">{meta.label}</div>
          <div className="param-help">{meta.help}</div>
        </div>
        <div className="param-control param-unavailable">
          <span>Not available in this file</span>
        </div>
      </div>
    );
  }

  const limits = getEffectiveLimits(paramKey, baseline, setup.brief, setup);
  const briefLimit = getBriefLimit(setup.brief, paramKey);
  const seasonLimit = seasonLimitsFor(setup)?.limits[paramKey] ?? null;
  const shownLimit = briefLimit ?? seasonLimit;
  const limitSource = briefLimit ? 'Season/BOP limit' : `${seasonLimitsFor(setup)?.season ?? 'Season'} limit`;
  const min = limits.min;
  const max = limits.max;
  const pct = percentOf(value, min, max);
  const basePct = baseline === null ? null : percentOf(baseline, min, max);
  const rangeStyle = {
    '--pct': `${pct}%`,
  } as CSSProperties;

  return (
    <div className={`param-row ${changed ? 'param-row-changed' : ''}`}>
      <div className="param-info">
        <div className="param-label">
          {meta.label}
          {changed && <span className="changed-dot" aria-label="Changed from baseline" />}
        </div>
        <div className="param-help" title={meta.help}>
          {meta.help}
        </div>
        {shownLimit && (
          <div className="param-brief-limit">
            {limitSource}: {formatBriefLimitText(paramKey, shownLimit)}
          </div>
        )}
      </div>
      <div className="param-control">
        <StepperInput
          value={value}
          min={limits.min}
          max={limits.max}
          step={meta.step}
          precision={meta.precision}
          unit={meta.unit === '%' ? '%' : meta.unit}
          ariaLabel={meta.label}
          onChange={(next) => onChange(paramKey, next)}
        />
        <div className="param-slider-wrap">
          <input
            type="range"
            className="range"
            min={min}
            max={max}
            step={meta.step}
            value={value}
            style={rangeStyle}
            aria-label={`${meta.label} slider`}
            onChange={(event) => onChange(paramKey, Number(event.target.value))}
          />
          {changed && basePct !== null && (
            <span
              className="baseline-tick"
              style={{ left: `${basePct}%` }}
              title={`Baseline: ${formatParamValue(paramKey, baseline as number)} ${meta.unit}`}
            />
          )}
        </div>
        {changed ? (
          <button
            type="button"
            className="icon-btn param-reset"
            onClick={() => onReset(paramKey)}
            title={`Reset ${meta.short} to baseline (${formatParamValue(paramKey, baseline as number)} ${meta.unit})`}
            aria-label={`Reset ${meta.label} to baseline`}
          >
            <RotateCcw size={14} />
          </button>
        ) : (
          <span className="param-reset-spacer" aria-hidden="true" />
        )}
      </div>
    </div>
  );
}

const CORNER_LABELS = ['LF', 'RF', 'LR', 'RR'];

export function CornerMatrix({
  title,
  subtitle,
  setup,
  paramKeys,
  onChange,
  onReset,
}: {
  title: string;
  subtitle: string;
  setup: SavedSetup;
  paramKeys: ParamKey[];
  onChange: (key: ParamKey, value: number) => void;
  onReset: (key: ParamKey) => void;
}) {
  const firstMeta = PARAM_META[paramKeys[0]];
  const allMissing = paramKeys.every((key) => setup.params[key] === null);

  return (
    <div className="matrix-card">
      <div className="matrix-head">
        <div>
          <h3>{title}</h3>
          <p>{subtitle}</p>
        </div>
        <span className="unit-chip">{firstMeta.unit}</span>
      </div>
      {allMissing ? (
        <div className="matrix-empty">This setup does not use {title.toLowerCase()} fields that Stintcraft can map.</div>
      ) : (
        <div className="matrix-grid">
          {paramKeys.map((key, index) => {
            const meta = PARAM_META[key];
            const value = setup.params[key];
            const baseline = setup.reference.params[key];
            const changed = isChanged(value, baseline, meta.precision);
            if (value === null) {
              return (
                <div className="corner-cell corner-cell-empty" key={key}>
                  <span className="corner-tag">{CORNER_LABELS[index]}</span>
                  <span className="corner-missing">Not in file</span>
                </div>
              );
            }
            const limits = getEffectiveLimits(key, baseline, setup.brief, setup);
            const briefLimit = getBriefLimit(setup.brief, key);
            const seasonLimit = seasonLimitsFor(setup)?.limits[key] ?? null;
            const shownLimit = briefLimit ?? seasonLimit;
            const limitSource = briefLimit ? 'Season/BOP limit' : `${seasonLimitsFor(setup)?.season ?? 'Season'} limit`;
            const min = limits.min;
            const max = limits.max;
            const pct = percentOf(value, min, max);
            const basePct = baseline === null ? null : percentOf(baseline, min, max);
            return (
              <div className={`corner-cell ${changed ? 'corner-cell-changed' : ''}`} key={key}>
                <div className="corner-cell-head">
                  <span className="corner-tag">{CORNER_LABELS[index]}</span>
                  {changed && (
                    <button
                      type="button"
                      className="icon-btn icon-btn-tiny"
                      onClick={() => onReset(key)}
                      title={`Reset ${CORNER_LABELS[index]} to baseline`}
                      aria-label={`Reset ${meta.label} to baseline`}
                    >
                      <RotateCcw size={12} />
                    </button>
                  )}
                </div>
                <StepperInput
                  value={value}
                  min={limits.min}
                  max={limits.max}
                  step={meta.step}
                  precision={meta.precision}
                  unit={meta.unit === '°' ? '°' : ''}
                  size="sm"
                  ariaLabel={meta.label}
                  onChange={(next) => onChange(key, next)}
                />
                <div className="cell-slider">
                  <input
                    type="range"
                    className="range range-sm"
                    min={min}
                    max={max}
                    step={meta.step}
                    value={value}
                    style={{ '--pct': `${pct}%` } as CSSProperties}
                    aria-label={`${meta.label} slider`}
                    onChange={(event) => onChange(key, Number(event.target.value))}
                  />
                  {changed && basePct !== null && (
                    <span
                      className="baseline-tick"
                      style={{ left: `${basePct}%` }}
                      title={`Baseline: ${formatParamValue(key, baseline as number)}`}
                    />
                  )}
                </div>
                {shownLimit && (
                  <div className="param-brief-limit corner-brief-limit">
                    {limitSource}: {formatBriefLimitText(key, shownLimit)}
                  </div>
                )}
                <div className="corner-cell-foot">
                  {changed && baseline !== null
                    ? `Base ${formatParamValue(key, baseline)}${meta.unit === '°' ? '°' : ` ${meta.unit}`}`
                    : '\u00a0'}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
