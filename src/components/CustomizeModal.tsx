import { Check, Moon, Palette, RotateCcw, Sun } from 'lucide-react';
import type { Dispatch, SetStateAction } from 'react';
import {
  ACCENTS,
  DEFAULT_PREFS,
  OVERVIEW_SECTION_DEFS,
  isDefaultPrefs,
  type AppPrefs,
  type Density,
  type DisplayFont,
  type ThemeMode,
  type UnitsMode,
} from '../lib/prefs';
import { Modal } from './Modal';

const THEME_OPTIONS: { id: ThemeMode; label: string; hint: string; icon: typeof Sun }[] = [
  { id: 'light', label: 'Day paddock', hint: 'Warm bone canvas', icon: Sun },
  { id: 'dark', label: 'Night stint', hint: 'Low-light carbon canvas', icon: Moon },
];

const DENSITY_OPTIONS: { id: Density; label: string; hint: string }[] = [
  { id: 'comfortable', label: 'Comfortable', hint: 'More room to breathe' },
  { id: 'compact', label: 'Compact', hint: 'More on screen at once' },
];

const UNITS_OPTIONS: { id: UnitsMode; label: string; hint: string }[] = [
  { id: 'metric', label: 'Metric', hint: 'km/h, kg, mm, °C' },
  { id: 'imperial', label: 'Imperial (non-metric)', hint: 'mph, lb, in, °F' },
];

const DISPLAY_OPTIONS: { id: DisplayFont; label: string; hint: string }[] = [
  { id: 'paddock', label: 'Paddock', hint: 'Tall condensed headlines' },
  { id: 'clean', label: 'Modern', hint: 'Calm, even headlines' },
];

export function CustomizeModal({
  open,
  prefs,
  onChange,
  onClose,
}: {
  open: boolean;
  prefs: AppPrefs;
  onChange: Dispatch<SetStateAction<AppPrefs>>;
  onClose: () => void;
}) {
  const patch = (value: Partial<AppPrefs>) => onChange((prev) => ({ ...prev, ...value }));
  const setTheme = (theme: ThemeMode) => patch({ theme });
  const setAccent = (accent: AppPrefs['accent']) => patch({ accent });
  const setDensity = (density: Density) => patch({ density });
  const setDisplay = (display: DisplayFont) => patch({ display });
  const setUnits = (units: UnitsMode) => patch({ units, metric: units === 'metric' });
  const setReducedMotion = (reduced: boolean) => patch({ motion: reduced ? 'reduced' : 'full' });
  const setProfileField = (key: 'driverName' | 'teamName', value: string) =>
    patch({ [key]: value.slice(0, 24) });
  const toggleSection = (key: keyof AppPrefs['overview']) =>
    onChange((prev) => ({
      ...prev,
      overview: { ...prev.overview, [key]: !prev.overview[key] },
    }));

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Make it yours"
      subtitle="Pick the look, add your name, and choose what shows on Overview. Changes apply as you click and stay in this browser."
      size="lg"
    >
      <div className="customize-grid">
        <section className="pref-block" aria-label="Theme">
          <span className="pref-label">Theme</span>
          <div className="theme-options">
            {THEME_OPTIONS.map((option) => {
              const Icon = option.icon;
              const selected = prefs.theme === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  className={`theme-option ${selected ? 'is-selected' : ''}`}
                  aria-pressed={selected}
                  onClick={() => setTheme(option.id)}
                >
                  <span className={`theme-preview theme-preview-${option.id}`} aria-hidden="true">
                    <span className="tp-side" />
                    <span className="tp-main">
                      <span className="tp-bar" />
                      <span className="tp-accent" />
                      <span className="tp-card" />
                    </span>
                  </span>
                  <span className="theme-option-name">
                    <Icon size={15} />
                    <span>
                      <strong>{option.label}</strong>
                      <small>{option.hint}</small>
                    </span>
                    {selected && <Check size={16} className="theme-check" />}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="pref-block" aria-label="Accent color">
          <span className="pref-label">Accent color</span>
          <p className="pref-help">
            Used for active tabs, main buttons and signals. Choose from eight colors. Push and loose colors stay blue
            and orange.
          </p>
          <div className="accent-options">
            {ACCENTS.map((accent) => {
              const selected = prefs.accent === accent.id;
              return (
                <button
                  key={accent.id}
                  type="button"
                  className={`accent-option ${selected ? 'is-selected' : ''}`}
                  aria-pressed={selected}
                  onClick={() => setAccent(accent.id)}
                >
                  <span className="accent-dot" style={{ background: accent.color }}>
                    {selected && <Check size={14} strokeWidth={3} />}
                  </span>
                  <span>{accent.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="pref-block" aria-label="Headline style">
          <span className="pref-label">Headline style</span>
          <div className="seg-options">
            {DISPLAY_OPTIONS.map((option) => {
              const selected = prefs.display === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  className={`seg-option ${selected ? 'is-selected' : ''}`}
                  aria-pressed={selected}
                  onClick={() => setDisplay(option.id)}
                >
                  <strong>{option.label}</strong>
                  <small>{option.hint}</small>
                </button>
              );
            })}
          </div>
        </section>

        <section className="pref-block" aria-label="Layout density">
          <span className="pref-label">Layout density</span>
          <div className="seg-options">
            {DENSITY_OPTIONS.map((option) => {
              const selected = prefs.density === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  className={`seg-option ${selected ? 'is-selected' : ''}`}
                  aria-pressed={selected}
                  onClick={() => setDensity(option.id)}
                >
                  <strong>{option.label}</strong>
                  <small>{option.hint}</small>
                </button>
              );
            })}
          </div>
        </section>

        <section className="pref-block" aria-label="Units">
          <span className="pref-label">Units</span>
          <p className="pref-help">Choose metric or non-metric (imperial) readouts.</p>
          <div className="seg-options">
            {UNITS_OPTIONS.map((option) => {
              const selected = prefs.units === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  className={`seg-option ${selected ? 'is-selected' : ''}`}
                  aria-pressed={selected}
                  onClick={() => setUnits(option.id)}
                >
                  <strong>{option.label}</strong>
                  <small>{option.hint}</small>
                </button>
              );
            })}
          </div>
        </section>

        <section className="pref-block" aria-label="Personal details">
          <span className="pref-label">Your name and team</span>
          <p className="pref-help">Shown in the sidebar and on the Overview banner. Leave it blank to hide it.</p>
          <div className="pref-name-grid">
            <label className="field pref-field">
              <span>Driver name</span>
              <input
                value={prefs.driverName}
                onChange={(event) => setProfileField('driverName', event.target.value)}
                placeholder="e.g. Alex"
                maxLength={24}
                autoComplete="off"
              />
            </label>
            <label className="field pref-field">
              <span>Team name</span>
              <input
                value={prefs.teamName}
                onChange={(event) => setProfileField('teamName', event.target.value)}
                placeholder="e.g. Apex Endurance"
                maxLength={24}
                autoComplete="off"
              />
            </label>
          </div>
        </section>

        <section className="pref-block" aria-label="Overview sections">
          <span className="pref-label">Show on Overview</span>
          <div className="toggle-list">
            {OVERVIEW_SECTION_DEFS.map((section) => {
              const checked = prefs.overview[section.key];
              return (
                <div className="toggle-row" key={section.key}>
                  <span>
                    <strong>{section.label}</strong>
                    <small>{section.desc}</small>
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    aria-label={`Show ${section.label.toLowerCase()} on Overview`}
                    className="switch"
                    onClick={() => toggleSection(section.key)}
                  >
                    <span />
                  </button>
                </div>
              );
            })}
            <div className="toggle-row">
              <span>
                <strong>Reduce motion</strong>
                <small>Turn off transitions and smooth scrolling.</small>
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.motion === 'reduced'}
                aria-label="Reduce motion"
                className="switch"
                onClick={() => setReducedMotion(prefs.motion !== 'reduced')}
              >
                <span />
              </button>
            </div>
          </div>
        </section>
      </div>

      <div className="customize-foot">
        <button
          type="button"
          className="text-link"
          onClick={() => onChange(DEFAULT_PREFS)}
          disabled={isDefaultPrefs(prefs)}
        >
          <RotateCcw size={13} />
          Reset to defaults
        </button>
        <button type="button" className="btn btn-ink" onClick={onClose}>
          <Palette size={15} />
          Looks good
        </button>
      </div>
    </Modal>
  );
}
