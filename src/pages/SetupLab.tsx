import {
  Activity,
  ArrowRight,
  CircleDot,
  FileCode2,
  Gauge,
  Headset,
  RotateCcw,
  Scale,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Wind,
} from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import type { ExportKind } from '../components/ExportMenu';
import { ExportMenu } from '../components/ExportMenu';
import { BalanceGauge, ConfidencePill, PhaseStrip } from '../components/BalanceVisuals';
import { BareNumberInput } from '../components/NumberInput';
import { CornerMatrix, ParamSlider } from '../components/ParamControls';
import { getParamDiffs, type BalanceResult } from '../lib/analysis';
import { conditionsAreNeutral, describeConditions } from '../lib/conditions';
import { formatParamValue, formatParamWithUnit, mappedLabelForRawName } from '../lib/params';
import { GAME_TEXT, isLmu } from '../lib/game';
import type { AppPage, ParamKey, SavedSetup } from '../types';

type LabTab = 'tune' | 'fields';

const SECTION_LINKS: { id: string; label: string }[] = [
  { id: 'section-tyres', label: 'Tyres & alignment' },
  { id: 'section-mechanical', label: 'Mechanical' },
  { id: 'section-dampers', label: 'Dampers' },
  { id: 'section-aero', label: 'Aero & ride' },
  { id: 'section-driveline', label: 'Brakes & driveline' },
];

function SectionCard({
  id,
  index,
  icon,
  title,
  subtitle,
  children,
}: {
  id: string;
  index: string;
  icon: ReactNode;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <section className="card lab-section" id={id}>
      <div className="lab-section-head">
        <span className="section-icon">{icon}</span>
        <div>
          <span className="eyebrow">Section {index}</span>
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
      </div>
      <div className="lab-section-body">{children}</div>
    </section>
  );
}

function StiffnessSplit({ setup }: { setup: SavedSetup }) {
  const { springFront, springRear, arbFront, arbRear } = setup.params;
  const hasSprings = springFront !== null && springRear !== null;
  const hasArb = arbFront !== null && arbRear !== null;
  if (!hasSprings && !hasArb) return null;
  const springTotal = hasSprings ? springFront + springRear : 1;
  const arbTotal = hasArb ? arbFront + arbRear : 1;

  return (
    <div className="split-grid">
      {hasSprings && (
        <div className="split-card">
          <div className="split-head">
            <span>Spring rate split</span>
            <span>
              F {formatParamWithUnit('springFront', springFront)} / R{' '}
              {formatParamWithUnit('springRear', springRear)}
            </span>
          </div>
          <div className="split-bar">
            <span className="split-front" style={{ width: `${(springFront / springTotal) * 100}%` }} />
            <span className="split-rear" style={{ width: `${(springRear / springTotal) * 100}%` }} />
          </div>
          <div className="split-legend">
            <span>
              Front {Math.round((springFront / springTotal) * 100)}%
            </span>
            <span>
              Rear {Math.round((springRear / springTotal) * 100)}%
            </span>
          </div>
        </div>
      )}
      {hasArb && (
        <div className="split-card">
          <div className="split-head">
            <span>ARB setting split</span>
            <span>
              F {formatParamValue('arbFront', arbFront)} / R {formatParamValue('arbRear', arbRear)}
            </span>
          </div>
          <div className="split-bar split-bar-arb">
            <span className="split-front" style={{ width: `${(arbFront / arbTotal) * 100}%` }} />
            <span className="split-rear" style={{ width: `${(arbRear / arbTotal) * 100}%` }} />
          </div>
          <div className="split-legend">
            <span>
              Front {Math.round((arbFront / arbTotal) * 100)}%
            </span>
            <span>
              Rear {Math.round((arbRear / arbTotal) * 100)}%
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

export function SetupLab({
  setup,
  balance,
  onParamChange,
  onParamReset,
  onRawChange,
  onResetSetup,
  onOpenDetails,
  onOpenForecast,
  onExport,
  onNavigate,
}: {
  setup: SavedSetup;
  balance: BalanceResult;
  onParamChange: (key: ParamKey, value: number) => void;
  onParamReset: (key: ParamKey) => void;
  onRawChange: (index: number, value: number) => void;
  onResetSetup: () => void;
  onOpenDetails: () => void;
  onOpenForecast: () => void;
  onExport: (kind: ExportKind) => void;
  onNavigate: (page: AppPage) => void;
}) {
  const [tab, setTab] = useState<LabTab>('tune');
  const [query, setQuery] = useState('');

  const diffs = useMemo(
    () => getParamDiffs(setup.params, setup.reference.params),
    [setup.params, setup.reference.params],
  );

  const seenRaw = useMemo(() => {
    const counts = new Map<string, number>();
    return setup.rawFields.map((field) => {
      const base = `${field.section ?? ''}.${field.name}`;
      const count = (counts.get(base) ?? 0) + 1;
      counts.set(base, count);
      return `${base}#${count}`;
    });
  }, [setup.rawFields]);

  const referenceOccurrences = useMemo(() => {
    const counts = new Map<string, number>();
    const map = new Map<string, number>();
    for (const field of setup.reference.rawFields) {
      const base = `${field.section ?? ''}.${field.name}`;
      const count = (counts.get(base) ?? 0) + 1;
      counts.set(base, count);
      map.set(`${base}#${count}`, field.value);
    }
    return map;
  }, [setup.reference.rawFields]);

  const filteredFields = useMemo(() => {
    const q = query.trim().toLowerCase();
    return setup.rawFields
      .map((field, index) => ({
        field,
        index,
        mapped: mappedLabelForRawName(field.name, field.section),
        key: seenRaw[index],
      }))
      .filter(({ field, mapped }) => {
        if (!q) return true;
        return (
          field.name.toLowerCase().includes(q) ||
          (field.section ?? '').toLowerCase().includes(q) ||
          (field.display ?? '').toLowerCase().includes(q) ||
          (mapped ?? '').toLowerCase().includes(q) ||
          field.value.toFixed(4).includes(q)
        );
      });
  }, [setup.rawFields, query, seenRaw]);

  const rawChangedCount = useMemo(() => {
    let count = 0;
    setup.rawFields.forEach((field, index) => {
      const ref = referenceOccurrences.get(seenRaw[index]);
      if (ref === undefined || Math.abs(ref - field.value) > Math.max(1e-6, Math.abs(ref) * 1e-9)) count += 1;
    });
    return count;
  }, [setup.rawFields, referenceOccurrences, seenRaw]);

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const mappedCount = Object.values(setup.params).filter((value) => value !== null).length;

  return (
    <div className="page lab-page">
      <header className="page-heading">
        <div>
          <div className="kicker-row">
            <span className="kicker">Setup Lab</span>
            <span className="kicker-sep">/</span>
            <span className="kicker-muted">
              {setup.carName} · {setup.track}
            </span>
          </div>
          <h1>Setup Lab</h1>
          <p className="page-sub">
            Change one control, watch the forecast move, then test it on track. Changed values show a baseline mark.
          </p>
        </div>
        <div className="page-actions">
          <button type="button" className="btn btn-ghost" onClick={onOpenForecast}>
            <ShieldCheck size={15} />
            Why this forecast?
          </button>
          <button type="button" className="btn btn-ghost" onClick={onOpenDetails}>
            Details
          </button>
          <ExportMenu setup={setup} onExport={onExport} />
        </div>
      </header>

      <div className="lab-toolbar">
        <div className="tab-group" role="tablist" aria-label="Setup Lab views">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'tune'}
            className={`tab-btn ${tab === 'tune' ? 'is-active' : ''}`}
            onClick={() => setTab('tune')}
          >
            <SlidersHorizontal size={15} />
            Tuning
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'fields'}
            className={`tab-btn ${tab === 'fields' ? 'is-active' : ''}`}
            onClick={() => setTab('fields')}
          >
            <FileCode2 size={15} />
            File fields
            <span className="tab-count">{setup.rawFields.length}</span>
          </button>
        </div>
        {tab === 'tune' ? (
          <div className="jump-chips" aria-label="Jump to section">
            {SECTION_LINKS.map((link) => (
              <button key={link.id} type="button" className="jump-chip" onClick={() => scrollToSection(link.id)}>
                {link.label}
              </button>
            ))}
          </div>
        ) : (
          <span className="toolbar-note">
            {mappedCount} garage controls mapped · {rawChangedCount} raw field{rawChangedCount === 1 ? '' : 's'} changed
          </span>
        )}
      </div>

      <div className="lab-layout">
        <aside className="lab-aside">
          <div className="lab-live">
            <div className="lab-live-head">
              <span className="eyebrow eyebrow-light">Live forecast</span>
              <ConfidencePill confidence={balance.confidence} subtle />
            </div>
            <BalanceGauge result={balance} variant="dark" size="sm" showIndex />
            <h3>{balance.headline}</h3>
            {!conditionsAreNeutral(setup.conditions) && (
              <div className="lab-cond-note">
                <span>
                  Conditions: <b>{describeConditions(setup.conditions)}</b>
                </span>
                <button type="button" className="text-link" onClick={() => onNavigate('weekend')}>
                  Change
                </button>
              </div>
            )}
            <PhaseStrip phases={balance.phases} variant="dark" compact />
            <div className="lab-change-block">
              <div className="lab-change-head">
                <span>Changes from baseline</span>
                <span className="lab-change-count">{diffs.length}</span>
              </div>
              {diffs.length > 0 ? (
                <ul className="change-list">
                  {diffs.slice(0, 5).map((diff) => (
                    <li key={diff.key}>
                      <span className="change-name">{diff.short}</span>
                      <span className="change-values">
                        {diff.beforeText}
                        <ArrowRight size={12} />
                        {diff.afterText}
                      </span>
                      <span className="change-delta">{diff.deltaText}</span>
                    </li>
                  ))}
                  {diffs.length > 5 && <li className="change-more">+ {diffs.length - 5} more changes</li>}
                </ul>
              ) : (
                <p className="change-empty">No changes yet. You are looking at {setup.reference.label}.</p>
              )}
            </div>
            <div className="lab-live-actions">
              {diffs.length > 0 && (
                <button type="button" className="btn btn-on-dark btn-block" onClick={onResetSetup}>
                  <RotateCcw size={14} />
                  Reset to baseline
                </button>
              )}
              <button type="button" className="btn btn-lime btn-block" onClick={() => onNavigate('engineer')}>
                <Headset size={15} />
                Build a plan in Race Engineer
              </button>
            </div>
          </div>
        </aside>

        <div className="lab-main">
          {tab === 'tune' ? (
            <>
              <SectionCard
                id="section-tyres"
                index="01"
                icon={<CircleDot size={19} />}
                title="Tyres & alignment"
                subtitle="Cold pressures, camber and toe. Small changes here move grip quickly."
              >
                <CornerMatrix
                  title="Cold pressures"
                  subtitle="Starting pressures saved in the setup file."
                  setup={setup}
                  paramKeys={['tirePsiLF', 'tirePsiRF', 'tirePsiLR', 'tirePsiRR']}
                  onChange={onParamChange}
                  onReset={onParamReset}
                />
                <CornerMatrix
                  title="Camber"
                  subtitle="Negative values lean the top of each tire inward."
                  setup={setup}
                  paramKeys={['camberLF', 'camberRF', 'camberLR', 'camberRR']}
                  onChange={onParamChange}
                  onReset={onParamReset}
                />
                <div className="param-list">
                  <ParamSlider setup={setup} paramKey="toeFront" onChange={onParamChange} onReset={onParamReset} />
                  <ParamSlider setup={setup} paramKey="toeRear" onChange={onParamChange} onReset={onParamReset} />
                </div>
              </SectionCard>

              <SectionCard
                id="section-mechanical"
                index="02"
                icon={<Scale size={19} />}
                title="Mechanical balance"
                subtitle="Anti-roll bars and springs set how load moves across each axle."
              >
                <StiffnessSplit setup={setup} />
                <div className="param-list">
                  <ParamSlider setup={setup} paramKey="arbFront" onChange={onParamChange} onReset={onParamReset} />
                  <ParamSlider setup={setup} paramKey="arbRear" onChange={onParamChange} onReset={onParamReset} />
                </div>
                <div className="param-divider" />
                <div className="param-list">
                  <ParamSlider setup={setup} paramKey="springFront" onChange={onParamChange} onReset={onParamReset} />
                  <ParamSlider setup={setup} paramKey="springRear" onChange={onParamChange} onReset={onParamReset} />
                </div>
              </SectionCard>

              <SectionCard
                id="section-dampers"
                index="03"
                icon={<Activity size={19} />}
                title="Dampers"
                subtitle="Low-speed bump and rebound. Higher is firmer; softer absorbs kerbs better."
              >
                <div className="param-list">
                  <ParamSlider setup={setup} paramKey="bumpFront" onChange={onParamChange} onReset={onParamReset} />
                  <ParamSlider setup={setup} paramKey="bumpRear" onChange={onParamChange} onReset={onParamReset} />
                </div>
                <div className="param-divider" />
                <div className="param-list">
                  <ParamSlider setup={setup} paramKey="reboundFront" onChange={onParamChange} onReset={onParamReset} />
                  <ParamSlider setup={setup} paramKey="reboundRear" onChange={onParamChange} onReset={onParamReset} />
                </div>
              </SectionCard>

              <SectionCard
                id="section-aero"
                index="04"
                icon={<Wind size={19} />}
                title="Aero & ride height"
                subtitle="Wing angle and ride height set downforce at speed and how the car sits."
              >
                <div className="param-list">
                  <ParamSlider setup={setup} paramKey="rearWing" onChange={onParamChange} onReset={onParamReset} />
                  <ParamSlider
                    setup={setup}
                    paramKey="rideHeightFront"
                    onChange={onParamChange}
                    onReset={onParamReset}
                  />
                  <ParamSlider setup={setup} paramKey="rideHeightRear" onChange={onParamChange} onReset={onParamReset} />
                </div>
                <div className="inline-note">
                  Ride heights here are the target values saved in the file. After changing them, confirm the real
                  value and clearance in the {GAME_TEXT.garageName}.
                </div>
              </SectionCard>

              <SectionCard
                id="section-driveline"
                index="05"
                icon={<Gauge size={19} />}
                title="Brakes, fuel & driveline"
                subtitle="Brake balance, fuel load and differential settings shape entry and exit."
              >
                <div className="param-list">
                  <ParamSlider setup={setup} paramKey="brakeBias" onChange={onParamChange} onReset={onParamReset} />
                  <ParamSlider setup={setup} paramKey="fuelKg" onChange={onParamChange} onReset={onParamReset} />
                </div>
                <div className="param-divider" />
                <div className="param-list">
                  <ParamSlider setup={setup} paramKey="diffPreload" onChange={onParamChange} onReset={onParamReset} />
                  <ParamSlider setup={setup} paramKey="driveRamp" onChange={onParamChange} onReset={onParamReset} />
                  <ParamSlider setup={setup} paramKey="coastRamp" onChange={onParamChange} onReset={onParamReset} />
                </div>
              </SectionCard>
            </>
          ) : (
            <section className="card raw-card">
              <div className="raw-head">
                <div>
                  <span className="eyebrow">{GAME_TEXT.setupExtUpper} file fields</span>
                  <h2>Raw setup values</h2>
                  <p>
                    Every {GAME_TEXT.setupExt} value written to the setup file. Editing a mapped field updates its
                    garage control and stays inside its Season/BOP limits. File-only fields stay untouched unless you
                    change them here.
                  </p>
                </div>
                <label className="search-field">
                  <Search size={15} />
                  <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search fields or values"
                    aria-label="Search file fields"
                  />
                </label>
              </div>
              <div className="raw-table-wrap">
                <table className="raw-table">
                  <thead>
                    <tr>
                      <th>File field</th>
                      <th>Garage control</th>
                      <th>Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredFields.map(({ field, index, mapped, key }) => {
                      const ref = referenceOccurrences.get(key);
                      const changed =
                        ref !== undefined && Math.abs(ref - field.value) > Math.max(1e-6, Math.abs(ref) * 1e-9);
                      return (
                        <tr key={`${key}-${index}`} className={changed ? 'is-changed' : ''}>
                          <td>
                            <code>{field.section && isLmu() ? `${field.section}/` : ''}{field.name}</code>
                            {isLmu() && field.display ? <small className="raw-display"> · {field.display}</small> : null}
                          </td>
                          <td>
                            {mapped ? (
                              <span className="mapped-chip">{mapped}</span>
                            ) : (
                              <span className="file-only">File only</span>
                            )}
                          </td>
                          <td>
                            <div className="raw-value">
                              <BareNumberInput
                                value={field.value}
                                precision={6}
                                min={-1e9}
                                max={1e9}
                                ariaLabel={`Value of ${field.name}`}
                                onCommit={(value) => onRawChange(index, value)}
                              />
                              {changed && <span className="changed-dot" title="Changed from baseline" />}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {filteredFields.length === 0 && (
                  <div className="raw-empty">No fields match “{query}”. Try a different search.</div>
                )}
              </div>
              <div className="raw-foot">
                <span>{filteredFields.length} of {setup.rawFields.length} fields shown</span>
                <span>
                  {isLmu()
                    ? 'Values are setting indexes from the .svm file. Check LMU garage values after edits.'
                    : 'Values are written to six decimal places, like the source file.'}
                </span>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
