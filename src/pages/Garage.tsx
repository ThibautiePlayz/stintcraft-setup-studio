import {
  ArrowLeftRight,
  ArrowRight,
  CalendarRange,
  Check,
  CircleDot,
  Copy,
  FileCog,
  Headset,
  Layers,
  MapPin,
  Package,
  Palette,
  Plus,
  Printer,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Users,
  Wrench,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ExportKind } from '../components/ExportMenu';
import { ExportMenu } from '../components/ExportMenu';
import { QUICK_FIX_EXAMPLES } from '../components/IssueSolver';
import { computeBalance, getParamDiffs } from '../lib/analysis';
import type { AppPrefs } from '../lib/prefs';
import { GAME_TEXT, isLmu } from '../lib/game';
import type { AppPage, SavedSetup } from '../types';

function signedInt(value: number): string {
  const rounded = Math.round(value);
  if (rounded > 0) return `+${rounded}`;
  if (rounded < 0) return `−${Math.abs(rounded)}`;
  return '0';
}

function nameIsTrack(setup: SavedSetup): boolean {
  const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
  return normalize(setup.name) === normalize(setup.track);
}

function SetupCard({
  setup,
  active,
  onSelect,
  onToggleFavorite,
  onDuplicate,
  onDelete,
}: {
  setup: SavedSetup;
  active: boolean;
  onSelect: () => void;
  onToggleFavorite: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const balance = useMemo(
    () =>
      computeBalance(
        setup.params,
        setup.reference.params,
        setup.reference.label,
        setup.conditions,
        setup.forecastTuning,
      ),
    [setup.params, setup.reference, setup.conditions, setup.forecastTuning],
  );
  const diffs = useMemo(
    () => getParamDiffs(setup.params, setup.reference.params),
    [setup.params, setup.reference.params],
  );
  const sourceLabel =
    setup.source.kind === 'sample'
      ? 'DEMO'
      : setup.source.kind === 'sto'
        ? 'STO'
        : setup.source.kind === 'svm'
          ? 'SVM'
        : setup.source.kind === 'manual'
          ? 'NEW'
          : 'BACKUP';

  return (
    <article className={`setup-card ${active ? 'is-active' : ''}`}>
      <button
        type="button"
        className="setup-card-main"
        onClick={onSelect}
        aria-pressed={active}
        title={active ? 'Active setup' : 'Set as active setup'}
      >
        <div className="setup-card-top">
          <span className="tag">{setup.carClass}</span>
          <span className="setup-card-source">{sourceLabel}</span>
          {setup.favorite && (
            <span className="fav-flag">
              <Star size={11} fill="currentColor" />
              Favourite
            </span>
          )}
          {active && <span className="active-flag">In the pit</span>}
        </div>
        <h3>{setup.name}</h3>
        <p className="setup-card-car">{setup.carName}</p>
        {!nameIsTrack(setup) && (
          <p className="setup-card-track">
            <MapPin size={13} />
            {setup.track}
          </p>
        )}
        {setup.tags.length > 0 && (
          <div className="setup-card-tags">
            {setup.tags.slice(0, 3).map((tag) => (
              <span key={tag}>{tag}</span>
            ))}
            {setup.tags.length > 3 && <span>+{setup.tags.length - 3}</span>}
          </div>
        )}
        <div className="setup-card-foot">
          <span className="setup-card-balance">
            <i className={`mini-dot mini-dot-${balance.tone}`} />
            {balance.label}
            <em>{signedInt(balance.overall)}</em>
          </span>
          <span className="setup-card-changes">
            {diffs.length ? `${diffs.length} change${diffs.length === 1 ? '' : 's'}` : 'At baseline'}
          </span>
        </div>
      </button>
      <div className="setup-card-actions">
        <button
          type="button"
          className={setup.favorite ? 'is-favorite' : ''}
          onClick={onToggleFavorite}
          aria-label={setup.favorite ? `Remove ${setup.name} from favourites` : `Add ${setup.name} to favourites`}
          aria-pressed={setup.favorite}
          title={setup.favorite ? 'Remove from favourites' : 'Add to favourites'}
        >
          <Star size={14} fill={setup.favorite ? 'currentColor' : 'none'} />
        </button>
        <button type="button" onClick={onDuplicate} aria-label={`Duplicate ${setup.name}`} title="Duplicate setup">
          <Copy size={14} />
        </button>
        <button type="button" onClick={onDelete} aria-label={`Delete ${setup.name}`} title="Delete setup">
          <Trash2 size={14} />
        </button>
      </div>
    </article>
  );
}

export function Garage({
  setup,
  setups,
  balance,
  prefs,
  onNavigate,
  onSelectSetup,
  onOpenImport,
  onOpenCreate,
  onOpenCustomize,
  onOpenTeam,
  onOpenPrint,
  onQuickFix,
  onExport,
  onExportGarage,
  onToggleFavorite,
  onDuplicate,
  onDelete,
}: {
  setup: SavedSetup;
  setups: SavedSetup[];
  balance: NonNullable<ReturnType<typeof computeBalance>>;
  prefs: AppPrefs;
  onNavigate: (page: AppPage) => void;
  onSelectSetup: (id: string) => void;
  onOpenImport: () => void;
  onOpenCreate: () => void;
  onOpenCustomize: () => void;
  onOpenTeam: () => void;
  onOpenPrint: () => void;
  onQuickFix: (text: string) => void;
  onExport: (kind: ExportKind) => void;
  onExportGarage: () => void;
  onToggleFavorite: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'favorites'>('all');
  const [tagFilter, setTagFilter] = useState('');
  const [sort, setSort] = useState<'recent' | 'name' | 'changes'>('recent');
  const [quickFixText, setQuickFixText] = useState('');

  const stats = useMemo(() => {
    let tuned = 0;
    let totalDiffs = 0;
    let plans = 0;
    let symptoms = 0;
    let tyreSetups = 0;
    let tyreCorners = 0;
    const carKeys = new Set<string>();
    const trackKeys = new Set<string>();

    for (const item of setups) {
      const diffs = getParamDiffs(item.params, item.reference.params);
      if (diffs.length > 0 || item.appliedRules.length > 0) tuned += 1;
      totalDiffs += diffs.length;
      if (item.debrief.length > 0) {
        plans += 1;
        symptoms += item.debrief.length;
      }
      let corners = 0;
      for (const corner of ['lf', 'rf', 'lr', 'rr'] as const) {
        const temp = item.tempReadings.corners[corner];
        if (temp.outer !== null && temp.middle !== null && temp.inner !== null) corners += 1;
      }
      if (corners > 0) {
        tyreSetups += 1;
        tyreCorners += corners;
      }
      carKeys.add(item.carId || item.carName);
      if (item.track.trim()) trackKeys.add(item.track.trim().toLowerCase());
    }

    return { tuned, totalDiffs, plans, symptoms, tyreSetups, tyreCorners, cars: carKeys.size, tracks: trackKeys.size };
  }, [setups]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const item of setups) for (const tag of item.tags) set.add(tag);
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [setups]);

  const filteredSetups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = setups.filter((item) => {
      if (filter === 'favorites' && !item.favorite) return false;
      if (tagFilter && !item.tags.includes(tagFilter)) return false;
      if (!q) return true;
      return [item.name, item.carName, item.track, item.carClass, item.reference.label, item.notes, ...item.tags]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
    if (sort === 'name') return [...list].sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'changes') {
      return [...list].sort(
        (a, b) =>
          getParamDiffs(b.params, b.reference.params).length - getParamDiffs(a.params, a.reference.params).length,
      );
    }
    return [...list].sort((a, b) => b.updatedAt - a.updatedAt);
  }, [setups, query, filter, tagFilter, sort]);

  const filtersActive = query.trim() !== '' || filter !== 'all' || tagFilter !== '';
  const clearFilters = () => {
    setQuery('');
    setFilter('all');
    setTagFilter('');
  };

  const activeDiffs = useMemo(
    () => getParamDiffs(setup.params, setup.reference.params),
    [setup.params, setup.reference.params],
  );
  const activeDebrief = setup.debrief.length;
  const showNotes = prefs.overview.showNotes && setup.notes.trim().length > 0;
  const showAny =
    prefs.overview.showQuickFix ||
    prefs.overview.showStats ||
    prefs.overview.showTools ||
    prefs.overview.showGarage ||
    showNotes;

  return (
    <div className="page overview-page">
      <header className="overview-hero">
        <div className="overview-hero-top">
          <div className="kicker-row">
            <span className="kicker">
              <span className="kicker-square" />
              Stintcraft Setup Studio
            </span>
            <span className="kicker-sep">/</span>
            <span className="kicker-muted">
              Overview
              {prefs.teamName ? ` · ${prefs.teamName}` : prefs.driverName ? ` · for ${prefs.driverName}` : ''}
            </span>
          </div>
          <div className="overview-hero-actions">
            <button type="button" className="btn btn-on-dark btn-sm" onClick={onOpenPrint}>
              <Printer size={14} />
              Print sheet
            </button>
            <button type="button" className="btn btn-on-dark btn-sm" onClick={onOpenTeam}>
              <Users size={14} />
              Team &amp; backup
            </button>
            <button type="button" className="btn btn-on-dark btn-sm" onClick={onOpenCustomize}>
              <Palette size={14} />
              Customize
            </button>
          </div>
        </div>

        <div className="overview-hero-grid">
          <div className="overview-hero-copy">
            <h1>
              Shape the car.
              <span>Own the stint.</span>
            </h1>
            <p className="overview-lead">
              Import {isLmu() ? 'a Le Mans Ultimate .svm' : 'an iRacing'} setup, see what it wants to do in every corner, type the problem to get a fix, and
              compare every version. No telemetry needed.
            </p>
            <div className="overview-hero-cta">
              <button type="button" className="btn btn-lime" onClick={() => onNavigate('lab')}>
                <SlidersHorizontal size={16} />
                Open Setup Lab
                <ArrowRight size={15} />
              </button>
              <button type="button" className="btn btn-outline-light" onClick={() => onQuickFix('')}>
                <Wrench size={15} />
                Get a quick fix
              </button>
              <button type="button" className="btn btn-outline-light" onClick={onOpenImport}>
                <Upload size={15} />
                Import a setup
              </button>
            </div>
            <div className="overview-hero-points">
              <span>
                <Check size={13} />
                Files stay on this device
              </span>
              <span>
                <Check size={13} />
                {isLmu() ? 'Reads real .svm files with LMU BoP limits' : 'Reads real .sto v3 files'}
              </span>
              <span>
                <Check size={13} />
                Works with or without telemetry
              </span>
              <span>
                <Check size={13} />
                Type a problem, get a fix
              </span>
            </div>
          </div>

          <aside className="pit-now-card" aria-label="Active setup">
            <div className="pit-now-top">
              <span className="eyebrow eyebrow-light">In the pit now</span>
              <span className="pit-now-tag">{setup.carClass}</span>
            </div>
            <strong className="pit-now-name">{setup.name}</strong>
            <span className="pit-now-car">{setup.carName}</span>
            {!nameIsTrack(setup) && (
              <span className="pit-now-track">
                <MapPin size={12} />
                {setup.track}
              </span>
            )}
            <div className="pit-now-balance">
              <span className={`balance-pill balance-pill-${balance.tone}`}>
                <i className={`mini-dot mini-dot-${balance.tone}`} />
                {balance.label}
                <em>{signedInt(balance.overall)}</em>
              </span>
            </div>
            <button type="button" className="btn btn-lime btn-sm btn-block" onClick={() => onNavigate('lab')}>
              Open active setup
              <ArrowRight size={14} />
            </button>
            <span className="pit-now-foot">
              {activeDiffs.length
                ? `${activeDiffs.length} change${activeDiffs.length === 1 ? '' : 's'} vs ${setup.reference.label}`
                : `At baseline · ${setup.reference.label}`}
            </span>
          </aside>
        </div>
      </header>

      {prefs.overview.showQuickFix && (
        <section className="quickfix-teaser" aria-label="Quick Fix">
          <div className="quickfix-teaser-copy">
            <span className="eyebrow eyebrow-light">
              <Sparkles size={13} />
              Quick Fix
            </span>
            <h2>Type the problem. Get the fix.</h2>
            <p>
              Say what the car did in your own words. Stintcraft finds the handling issue and gives you the first
              setup change to try.
            </p>
          </div>
          <form
            className="quickfix-teaser-form"
            onSubmit={(event) => {
              event.preventDefault();
              const clean = quickFixText.trim();
              if (!clean) return;
              onQuickFix(clean);
              setQuickFixText('');
            }}
          >
            <label htmlFor="overview-quickfix" className="sr-only">
              Describe your car issue
            </label>
            <div className="quickfix-teaser-row">
              <input
                id="overview-quickfix"
                value={quickFixText}
                onChange={(event) => setQuickFixText(event.target.value)}
                placeholder="e.g. It won't turn in on entry and snaps on exit"
                maxLength={400}
                autoComplete="off"
              />
              <button type="submit" className="btn btn-lime" disabled={!quickFixText.trim()}>
                <Wrench size={15} />
                Get my fix
                <ArrowRight size={14} />
              </button>
            </div>
            <div className="quickfix-teaser-examples">
              <span>Try:</span>
              {QUICK_FIX_EXAMPLES.slice(0, 4).map((example) => (
                <button
                  key={example.label}
                  type="button"
                  onClick={() => {
                    onQuickFix(example.text);
                    setQuickFixText('');
                  }}
                >
                  {example.label}
                </button>
              ))}
            </div>
          </form>
        </section>
      )}

      {prefs.overview.showStats && (
        <section className="overview-stats" aria-label="Garage summary">
          <div className="ov-stat">
            <div className="ov-stat-top">
              <span className="ov-stat-icon">
                <Layers size={16} />
              </span>
              <span className="eyebrow">Setups saved</span>
            </div>
            <strong>{setups.length}</strong>
            <small>
              {stats.cars} car{stats.cars === 1 ? '' : 's'} · {stats.tracks} track{stats.tracks === 1 ? '' : 's'}
            </small>
          </div>
          <div className="ov-stat">
            <div className="ov-stat-top">
              <span className="ov-stat-icon">
                <SlidersHorizontal size={16} />
              </span>
              <span className="eyebrow">Tuned setups</span>
            </div>
            <strong>{stats.tuned}</strong>
            <small>
              {stats.totalDiffs
                ? `${stats.totalDiffs} control change${stats.totalDiffs === 1 ? '' : 's'} vs baselines`
                : 'No changes from baselines yet'}
            </small>
          </div>
          <div className="ov-stat">
            <div className="ov-stat-top">
              <span className="ov-stat-icon">
                <Headset size={16} />
              </span>
              <span className="eyebrow">Open race plans</span>
            </div>
            <strong>{stats.plans}</strong>
            <small>
              {stats.plans
                ? `${stats.symptoms} symptom${stats.symptoms === 1 ? '' : 's'} selected in debriefs`
                : 'No driver debriefs yet'}
            </small>
          </div>
          <div className="ov-stat">
            <div className="ov-stat-top">
              <span className="ov-stat-icon">
                <CircleDot size={16} />
              </span>
              <span className="eyebrow">Tyre sheets</span>
            </div>
            <strong>{stats.tyreSetups}</strong>
            <small>
              {stats.tyreCorners
                ? `${stats.tyreCorners} corner${stats.tyreCorners === 1 ? '' : 's'} with full readings`
                : 'No tyre readings logged yet'}
            </small>
          </div>
        </section>
      )}

      {prefs.overview.showTools && (
        <section className="workbench-section" aria-label="Workbench tools">
          <div className="section-head">
            <div>
              <span className="eyebrow">Workbench</span>
              <h2>Everything you can do</h2>
              <p className="section-note">
                Five tools work on the setup in the pit, and Quick Fix sits above. Pick what you need now.
              </p>
            </div>
          </div>

          <div className="workbench-grid">
            <article className="tool-card">
              <div className="tool-card-top">
                <span className="tool-icon">
                  <SlidersHorizontal size={20} />
                </span>
                <span className="tool-num">01</span>
              </div>
              <span className="eyebrow">Setup Lab</span>
              <h3>Tune the car and watch the forecast</h3>
              <p>
                Change control values, then see the balance move in each corner phase. Edit every raw {GAME_TEXT.setupExt} field
                when you need to go deeper.
              </p>
              <ul className="tool-points">
                <li>
                  <Check size={13} /> 26 mapped controls and raw file fields
                </li>
                <li>
                  <Check size={13} /> Live gauge, handling map and change list
                </li>
                <li>
                  <Check size={13} /> Reset one value or the whole setup
                </li>
              </ul>
              <div className="tool-card-foot">
                <span className="tool-context">
                  <i className={`mini-dot mini-dot-${balance.tone}`} />
                  <span>
                    {setup.name} · {balance.label} {signedInt(balance.overall)}
                  </span>
                </span>
                <div className="tool-actions">
                  <button type="button" className="btn btn-ink btn-sm" onClick={() => onNavigate('lab')}>
                    Open Setup Lab
                    <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            </article>

            <article className="tool-card">
              <div className="tool-card-top">
                <span className="tool-icon">
                  <Headset size={20} />
                </span>
                <span className="tool-num">02</span>
              </div>
              <span className="eyebrow">Race Engineer</span>
              <h3>Turn driver feedback into a plan</h3>
              <p>
                Pick what the car did in the last run. Get a ranked list of single changes with the reason, the
                trade-off and the exact value to set.
              </p>
              <ul className="tool-points">
                <li>
                  <Check size={13} /> 15 symptoms across entry, apex, exit and kerbs
                </li>
                <li>
                  <Check size={13} /> One change at a time, with Undo
                </li>
                <li>
                  <Check size={13} /> Tyre readings with pressure and camber hints
                </li>
              </ul>
              <div className="tool-card-foot">
                <span className="tool-context">
                  <i className={`mini-dot mini-dot-${activeDebrief ? 'oversteer' : 'balanced'}`} />
                  <span>
                    {activeDebrief
                      ? `${activeDebrief} symptom${activeDebrief === 1 ? '' : 's'} selected on ${setup.name}`
                      : 'No symptoms selected yet'}
                  </span>
                </span>
                <div className="tool-actions">
                  <button type="button" className="btn btn-ink btn-sm" onClick={() => onNavigate('engineer')}>
                    Open Race Engineer
                    <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            </article>

            <article className="tool-card">
              <div className="tool-card-top">
                <span className="tool-icon">
                  <CalendarRange size={20} />
                </span>
                <span className="tool-num">03</span>
              </div>
              <span className="eyebrow">Weekend</span>
              <h3>Log runs, telemetry and track conditions</h3>
              <p>
                {isLmu() ? 'Import a telemetry CSV log' : 'Import an iRacing .ibt file or a CSV log'}, set the track state and save a snapshot after every stint.
                The forecast and the run book update together.
              </p>
              <ul className="tool-points">
                <li>
                  <Check size={13} /> .ibt and CSV telemetry import
                </li>
                <li>
                  <Check size={13} /> Conditions feed the balance forecast
                </li>
                <li>
                  <Check size={13} /> Run book snapshots and run comparison
                </li>
              </ul>
              <div className="tool-card-foot">
                <span className="tool-context">
                  <i className={`mini-dot mini-dot-${balance.tone}`} />
                  <span>
                    {setup.runs.length
                      ? `${setup.runs.length} run${setup.runs.length === 1 ? '' : 's'} logged · ${setup.telemetry ? 'telemetry linked' : 'no telemetry yet'}`
                      : setup.telemetry
                        ? 'Telemetry linked · no runs yet'
                        : 'No runs or telemetry yet'}
                  </span>
                </span>
                <div className="tool-actions">
                  <button type="button" className="btn btn-ink btn-sm" onClick={() => onNavigate('weekend')}>
                    Open Weekend
                    <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            </article>

            <article className="tool-card">
              <div className="tool-card-top">
                <span className="tool-icon">
                  <ArrowLeftRight size={20} />
                </span>
                <span className="tool-num">04</span>
              </div>
              <span className="eyebrow">Compare</span>
              <h3>Stack two setups side by side</h3>
              <p>
                Use any setup or saved baseline as the anchor. See every value that changed and which way the
                balance moved from A to B.
              </p>
              <ul className="tool-points">
                <li>
                  <Check size={13} /> Mapped control diff with balance effect
                </li>
                <li>
                  <Check size={13} /> Raw file changes in one click
                </li>
                <li>
                  <Check size={13} /> Swap A and B, or open setup B in Setup Lab
                </li>
              </ul>
              <div className="tool-card-foot">
                <span className="tool-context">
                  <i className="mini-dot mini-dot-balanced" />
                  <span>
                    {setups.length} setup{setups.length === 1 ? '' : 's'} ready to compare
                  </span>
                </span>
                <div className="tool-actions">
                  <button type="button" className="btn btn-ink btn-sm" onClick={() => onNavigate('compare')}>
                    Compare setups
                    <ArrowRight size={14} />
                  </button>
                </div>
              </div>
            </article>

            <article className="tool-card">
              <div className="tool-card-top">
                <span className="tool-icon">
                  <FileCog size={20} />
                </span>
                <span className="tool-num">05</span>
              </div>
              <span className="eyebrow">Import &amp; export</span>
              <h3>Bring setups in and take them out</h3>
              <p>
                Open real {isLmu() ? 'Le Mans Ultimate .svm' : 'iRacing .sto'} setup files and Stintcraft backups. Send your work back to the sim, or share a
                clean setup sheet with your team.
              </p>
              <ul className="tool-points">
                <li>
                  <Check size={13} /> Reads {isLmu() ? '.svm' : '.sto v3'}, .stintcraft packets and .json backups
                </li>
                <li>
                  <Check size={13} /> Exports {GAME_TEXT.setupExt}, .stintcraft, .json backup and .csv sheet
                </li>
                <li>
                  <Check size={13} /> Notes and baselines travel with the setup
                </li>
              </ul>
              <div className="tool-card-foot">
                <span className="tool-context">
                  <i className={`mini-dot mini-dot-balanced`} />
                  <span>
                    {(isLmu() ? setup.svmMeta : setup.stoMeta)
                      ? `${setup.name} can export as a ${GAME_TEXT.setupExt} file`
                      : `Open a ${GAME_TEXT.setupExt} file to turn on ${GAME_TEXT.setupExt} export`}
                  </span>
                </span>
                <div className="tool-actions">
                  <ExportMenu setup={setup} onExport={onExport} variant="ghost" />
                  <button type="button" className="btn btn-ink btn-sm" onClick={onOpenImport}>
                    <Upload size={14} />
                    Import
                  </button>
                </div>
              </div>
            </article>
          </div>
        </section>
      )}

      {prefs.overview.showGarage && (
        <section className="garage-library" aria-label="Saved setups">
          <div className="section-head">
            <div>
              <span className="eyebrow">Your garage</span>
              <h2>Saved setups</h2>
              <p className="section-note">
                Select a setup card to put it in the pit. Use the star to pin favourites, or filter by tag.
              </p>
            </div>
            <div className="section-head-actions">
              <span className="count-note">
                {filtersActive ? `${filteredSetups.length} of ${setups.length} shown` : `${setups.length} in the garage`}
              </span>
              <button type="button" className="btn btn-ghost btn-sm" onClick={onExportGarage} title="Download all setups, runs and ratings as a .stintcraft packet">
                <Package size={14} />
                Export garage
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenCreate}>
                <Plus size={14} />
                Create setup
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenImport}>
                <Upload size={14} />
                Import setup
              </button>
            </div>
          </div>

          <div className="garage-toolbar">
            <label className="garage-search">
              <Search size={15} />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search setups, cars, tracks or tags…"
                aria-label="Search garage"
                maxLength={80}
              />
            </label>
            <div className="garage-filter-row">
              <div className="garage-filter-chips" role="group" aria-label="Filter garage">
                <button
                  type="button"
                  className={filter === 'all' ? 'is-active' : ''}
                  aria-pressed={filter === 'all'}
                  onClick={() => setFilter('all')}
                >
                  All setups
                </button>
                <button
                  type="button"
                  className={filter === 'favorites' ? 'is-active' : ''}
                  aria-pressed={filter === 'favorites'}
                  onClick={() => setFilter('favorites')}
                >
                  <Star size={13} fill={filter === 'favorites' ? 'currentColor' : 'none'} />
                  Favourites
                </button>
              </div>
              {allTags.length > 0 && (
                <select
                  className="garage-select"
                  value={tagFilter}
                  onChange={(event) => setTagFilter(event.target.value)}
                  aria-label="Filter by tag"
                >
                  <option value="">All tags</option>
                  {allTags.map((tag) => (
                    <option key={tag} value={tag}>
                      #{tag}
                    </option>
                  ))}
                </select>
              )}
              <select
                className="garage-select"
                value={sort}
                onChange={(event) => setSort(event.target.value as 'recent' | 'name' | 'changes')}
                aria-label="Sort garage"
              >
                <option value="recent">Recently updated</option>
                <option value="name">Name A–Z</option>
                <option value="changes">Most changes</option>
              </select>
            </div>
          </div>

          <div className="library-grid">
            {filteredSetups.length === 0 && (
              <div className="library-empty">
                <strong>No setups match these filters.</strong>
                <p>Try a different search word, tag or filter.</p>
                <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
                  Clear filters
                </button>
              </div>
            )}
            {filteredSetups.map((item) => (
              <SetupCard
                key={item.id}
                setup={item}
                active={item.id === setup.id}
                onSelect={() => onSelectSetup(item.id)}
                onToggleFavorite={() => onToggleFavorite(item.id)}
                onDuplicate={() => onDuplicate(item.id)}
                onDelete={() => onDelete(item.id)}
              />
            ))}
            <button type="button" className="setup-card setup-card-add" onClick={onOpenCreate}>
              <span className="add-icon">
                <Plus size={20} />
              </span>
              <strong>Create a setup</strong>
              <small>Pick car and track, tune from scratch</small>
            </button>
            <button type="button" className="setup-card setup-card-add" onClick={onOpenImport}>
              <span className="add-icon">
                <Upload size={20} />
              </span>
              <strong>Import a setup</strong>
              <small>{isLmu() ? '.svm, .json or .stintcraft' : '.sto v3, .json or .stintcraft'}</small>
            </button>
          </div>
          <p className="library-credit">
            {isLmu()
              ? 'The demo setup is a real Le Mans Ultimate .svm file. Everything is stored on this device.'
              : 'The demo setup is a shared community file from Pavlo Ivanichenko (MIT licence). Everything is stored on this device.'}
          </p>
        </section>
      )}

      {showNotes && (
        <details className="card notes-card">
          <summary>
            <span>
              <span className="eyebrow">From the file · {setup.name}</span>
              <strong>Active setup notes</strong>
            </span>
            <span className="notes-meta">{setup.notes.length.toLocaleString()} characters · click to open</span>
          </summary>
          <pre>{setup.notes}</pre>
        </details>
      )}

      {!showAny && (
        <div className="overview-empty card">
          <span className="overview-empty-icon">
            <Palette size={22} />
          </span>
          <div>
            <strong>Your Overview is clear.</strong>
            <p>All sections are hidden. Turn them back on in Customize whenever you want them.</p>
          </div>
          <button type="button" className="btn btn-ink btn-sm" onClick={onOpenCustomize}>
            <Palette size={14} />
            Open Customize
          </button>
        </div>
      )}
    </div>
  );
}
