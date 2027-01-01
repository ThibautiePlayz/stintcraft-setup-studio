import { CarFront, CloudSun, MapPin, Pencil, ShieldCheck, TriangleAlert } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import {
  PARAM_KEYS,
  type DownforceNeed,
  type ParamKey,
  type ParamLimit,
  type SavedSetup,
  type SessionBrief,
} from '../types';
import {
  activeBriefLimits,
  activeSeasonLimits,
  briefLimitChipText,
  inferDownforce,
  normalizeBrief,
  resolveDownforce,
} from '../lib/brief';
import { isKnownTrack } from '../data/cars';
import { CURRENT_SEASON, seasonLimitsFor } from '../lib/seasonLimits';
import { isLmu } from '../lib/game';
import { describeConditions } from '../lib/conditions';
import {
  PARAM_META,
  SECTION_LABELS,
  formatParamValue,
  formatParamWithUnit,
  getParamLimits,
  type ParamSection,
} from '../lib/params';
import { Modal } from './Modal';

const SECTION_ORDER: ParamSection[] = ['tyres', 'mechanical', 'dampers', 'aero', 'brakes'];

const DOWNFORCE_OPTIONS: { id: DownforceNeed | 'auto'; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
];

export function SessionBriefCard({ setup, onEdit }: { setup: SavedSetup; onEdit: () => void }) {
  const brief = normalizeBrief(setup.brief);
  const downforce = resolveDownforce(brief, setup.track);
  const trackKnown = isKnownTrack(setup.track);
  const limits = activeBriefLimits(brief);
  const season = seasonLimitsFor(setup);
  const seasonLimits = activeSeasonLimits(setup);
  const weatherNote = brief.weatherNote.trim();

  return (
    <section className="card brief-card" aria-label="Session brief">
      <div className="brief-head">
        <div>
          <span className="eyebrow">Session brief</span>
          <h3>Car, track, weather and limits</h3>
        </div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onEdit}>
          <Pencil size={14} />
          Edit brief
        </button>
      </div>
      <div className="brief-grid">
        <div className="brief-item">
          <span className="brief-label">
            <CarFront size={13} />
            Car
          </span>
          <strong>{setup.carName}</strong>
          <small>{setup.carClass}</small>
        </div>
        <div className="brief-item">
          <span className="brief-label">
            <MapPin size={13} />
            Track and downforce
          </span>
          <strong>{setup.track || 'No track set'}</strong>
          <small>
            {downforce.label} downforce needed · {downforce.source === 'auto' ? 'auto from track name' : 'set in brief'}
          </small>
          {!trackKnown && (
            <div className="solver-note is-warn" role="status">
              <TriangleAlert size={14} />
              <span>Stintcraft does not know this track. Open Details and pick a track from the list.</span>
            </div>
          )}
        </div>
        <div className="brief-item">
          <span className="brief-label">
            <CloudSun size={13} />
            Weather and track state
          </span>
          <strong>{describeConditions(setup.conditions)}</strong>
          <small>{weatherNote || 'No weather note. Add air temperature, wind or rain notes in the brief.'}</small>
        </div>
        <div className="brief-item brief-purpose-item">
          <span className="brief-label">Setup purpose</span>
          <strong>{brief.purpose || 'No purpose set'}</strong>
          <small>
            {brief.purpose
              ? 'Quick Fix ranks and explains fixes for this purpose.'
              : 'Add it in Quick Fix or Edit brief: Sprint, Enduro, Wet, Aggressive or Safe hybrid.'}
          </small>
        </div>
        <div className="brief-item">
          <span className="brief-label">
            <ShieldCheck size={13} />
            Season and BOP
          </span>
          <strong>{brief.season || (season ? `${season.season} · ${season.carClass}` : 'No season set')}</strong>
          <small>
            {brief.bopNote ||
              (season
                ? season.note
                : 'No BOP note. Add ballast, power or class notes in the brief.')}
          </small>
          {seasonLimits.length > 0 || limits.length > 0 ? (
            <div className="brief-limits">
              {seasonLimits.map((item) => (
                <span key={`season-${item.key}`} title={`Built in for ${season?.season} ${season?.carClass}`}>
                  {briefLimitChipText(item)}
                </span>
              ))}
              {limits.map((item) => (
                <span key={item.key}>{briefLimitChipText(item)}</span>
              ))}
            </div>
          ) : (
            <small className="brief-limit-empty">No limits set. Advice uses the garage range only.</small>
          )}
        </div>
      </div>
    </section>
  );
}

interface LimitDraft {
  min: string;
  max: string;
}

type LimitsDraft = Partial<Record<ParamKey, LimitDraft>>;

interface Draft {
  purpose: string;
  season: string;
  bopNote: string;
  weatherNote: string;
  downforce: DownforceNeed | 'auto';
  limits: LimitsDraft;
}

function draftFromBrief(brief: SessionBrief): Draft {
  const limits: LimitsDraft = {};
  for (const key of PARAM_KEYS) {
    const limit = brief.limits[key];
    if (!limit) continue;
    limits[key] = {
      min: limit.min === null ? '' : String(limit.min),
      max: limit.max === null ? '' : String(limit.max),
    };
  }
  return {
    purpose: brief.purpose,
    season: brief.season,
    bopNote: brief.bopNote,
    weatherNote: brief.weatherNote,
    downforce: brief.downforce,
    limits,
  };
}

function readDraftNumber(value: string | undefined): number | null {
  if (value === undefined) return null;
  const text = value.trim().replace(',', '.');
  if (!text) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) ? parsed : null;
}

function readRow(row: LimitDraft | undefined): { min: number | null; max: number | null } {
  return { min: readDraftNumber(row?.min), max: readDraftNumber(row?.max) };
}

function draftToBrief(draft: Draft): SessionBrief {
  const limits: Partial<Record<ParamKey, ParamLimit>> = {};
  for (const key of PARAM_KEYS) {
    const { min, max } = readRow(draft.limits[key]);
    if (min === null && max === null) continue;
    limits[key] = { min, max };
  }
  return normalizeBrief({
    purpose: draft.purpose,
    season: draft.season,
    bopNote: draft.bopNote,
    weatherNote: draft.weatherNote,
    downforce: draft.downforce,
    limits,
  });
}

function limitError(draft: Draft, setup: SavedSetup): string | null {
  for (const key of PARAM_KEYS) {
    if (!draft.limits[key]) continue;
    const { min, max } = readRow(draft.limits[key]);
    if (min === null && max === null) continue;
    const short = PARAM_META[key].short;
    if (min !== null && max !== null && min > max) {
      return `${short}: the minimum is higher than the maximum.`;
    }
    const bounds = getParamLimits(key, setup.reference.params[key]);
    const outside = (value: number | null) => value !== null && (value < bounds.min || value > bounds.max);
    if (outside(min) || outside(max)) {
      return `${short}: keep limits inside ${formatParamValue(key, bounds.min)}–${formatParamWithUnit(key, bounds.max)}.`;
    }
  }
  return null;
}

export function BriefModal({
  open,
  setup,
  onClose,
  onSave,
}: {
  open: boolean;
  setup: SavedSetup;
  onClose: () => void;
  onSave: (brief: SessionBrief) => void;
}) {
  const [draft, setDraft] = useState<Draft>(() => draftFromBrief(normalizeBrief(setup.brief)));

  useEffect(() => {
    if (!open) return;
    setDraft(draftFromBrief(normalizeBrief(setup.brief)));
  }, [open, setup.id]);

  const autoDownforce = inferDownforce(setup.track);
  const error = limitError(draft, setup);
  const hasLimits = PARAM_KEYS.some((key) => {
    const { min, max } = readRow(draft.limits[key]);
    return min !== null || max !== null;
  });

  const setField = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((previous) => ({ ...previous, [key]: value }));
  };

  const setLimit = (key: ParamKey, side: 'min' | 'max', value: string) => {
    setDraft((previous) => ({
      ...previous,
      limits: {
        ...previous.limits,
        [key]: {
          min: previous.limits[key]?.min ?? '',
          max: previous.limits[key]?.max ?? '',
          [side]: value,
        },
      },
    }));
  };

  const clearLimits = () => setDraft((previous) => ({ ...previous, limits: {} }));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (error) return;
    onSave(draftToBrief(draft));
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Session brief"
      subtitle={`Save the car, track, downforce need, weather notes and your own season/BOP limits. Built-in ${CURRENT_SEASON.label} limits apply to every setup, and Quick Fix and Setup Lab keep every change inside the limits.`}
      size="xl"
    >
      <form className="brief-form" onSubmit={submit}>
        <div className="field-row">
          <label className="field">
            <span>Season</span>
            <input
              value={draft.season}
              onChange={(event) => setField('season', event.target.value)}
              placeholder={`e.g. ${CURRENT_SEASON.label} · GT3 Sprint`}
              maxLength={60}
            />
          </label>
          <label className="field">
            <span>BOP note</span>
            <input
              value={draft.bopNote}
              onChange={(event) => setField('bopNote', event.target.value)}
              placeholder="e.g. +10 kg ballast, −2% power"
              maxLength={240}
            />
          </label>
        </div>

        <div className="brief-block">
          <span className="field-label">Downforce need at {setup.track || 'this track'}</span>
          <div className="seg-control" role="group" aria-label="Downforce need">
            {DOWNFORCE_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                className={draft.downforce === option.id ? 'is-active' : ''}
                aria-pressed={draft.downforce === option.id}
                onClick={() => setField('downforce', option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <small className="brief-help">
            Auto reads the track name: {autoDownforce.label} downforce for {setup.track || 'this track'}. Pick Low,
            Medium or High to set it yourself.
          </small>
        </div>

        <label className="field">
          <span>Setup purpose</span>
          <input
            value={draft.purpose}
            onChange={(event) => setField('purpose', event.target.value)}
            placeholder="e.g. Enduro, Sprint, Wet, Aggressive, Safe (hybrid wet + dry)"
            maxLength={80}
          />
          <small>Saved with this setup. Quick Fix uses it to rank and explain fixes. You can also set it in Quick Fix.</small>
        </label>

        <label className="field">
          <span>Weather note</span>
          <input
            value={draft.weatherNote}
            onChange={(event) => setField('weatherNote', event.target.value)}
            placeholder="e.g. Air 24°C, light wind, track drying after rain"
            maxLength={240}
          />
          <small>Track state, track temperature, rubber and tyre age are set on Weekend → Session conditions.</small>
        </label>

        <section className="brief-limits-section" aria-label="Season and BOP limits">
          <div className="brief-limits-head">
            <div>
              <span className="eyebrow">Season / BOP limits</span>
              <h3>Allowed minimum and maximum</h3>
              <p>
                Leave a box empty for no limit. Saving the brief moves current setup values inside the limits.
                Quick Fix and Setup Lab never set a value below the minimum or above the maximum.
                {isLmu() && ' LMU wing, ride height and setting units follow the .svm file. BoP wing angles are converted to wing setting limits.'}
              </p>
              {(() => {
                const season = seasonLimitsFor(setup);
                if (!season) return null;
                const chips = activeSeasonLimits(setup);
                return (
                  <p className="brief-built-in">
                    <b>
                      Built in for {season.carClass} · {season.season}:
                    </b>{' '}
                    {chips.length
                      ? `${chips.map((item) => briefLimitChipText(item)).join('; ')}.`
                      : 'No setup slider limits. See the BoP note above.'}{' '}
                    These apply to every setup, including imported setups. The boxes below add tighter limits.
                  </p>
                );
              })()}
            </div>
            <button
              type="button"
              className="text-link"
              onClick={clearLimits}
              disabled={!hasLimits}
            >
              Clear all limits
            </button>
          </div>

          {SECTION_ORDER.map((section) => {
            const keys = PARAM_KEYS.filter((key) => PARAM_META[key].section === section);
            return (
              <div className="brief-limit-group" key={section}>
                <h4>{SECTION_LABELS[section]}</h4>
                <div className="brief-limit-row brief-limit-row-head" aria-hidden="true">
                  <span>Control</span>
                  <span>Min</span>
                  <span>Max</span>
                </div>
                {keys.map((key) => {
                  const meta = PARAM_META[key];
                  const row = draft.limits[key];
                  const { min: rowMin, max: rowMax } = readRow(row);
                  const rowError = rowMin !== null && rowMax !== null && rowMin > rowMax;
                  return (
                    <div className={`brief-limit-row ${rowError ? 'has-error' : ''}`} key={key}>
                      <span className="brief-limit-name">
                        {meta.short}
                        <em>{meta.unit === '%' ? '%' : meta.unit}</em>
                      </span>
                      <input
                        type="number"
                        inputMode="decimal"
                        step={meta.step}
                        placeholder="—"
                        value={row?.min ?? ''}
                        aria-label={`${meta.label} minimum`}
                        onChange={(event) => setLimit(key, 'min', event.target.value)}
                      />
                      <input
                        type="number"
                        inputMode="decimal"
                        step={meta.step}
                        placeholder="—"
                        value={row?.max ?? ''}
                        aria-label={`${meta.label} maximum`}
                        onChange={(event) => setLimit(key, 'max', event.target.value)}
                      />
                    </div>
                  );
                })}
              </div>
            );
          })}
        </section>

        {error && (
          <p className="brief-error" role="alert">
            {error}
          </p>
        )}

        <div className="details-actions">
          <span className="brief-help">Saved with this setup, and included in backups, packets and team sync.</span>
          <div className="details-actions-right">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-accent" disabled={Boolean(error)}>
              Save brief
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}