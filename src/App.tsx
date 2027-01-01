import { Menu, Plus, Upload } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CustomizeModal } from './components/CustomizeModal';
import { CreateSetupModal } from './components/CreateSetupModal';
import { SetupDetailsModal } from './components/DetailsModal';
import type { ExportKind } from './components/ExportMenu';
import { ForecastModal } from './components/ForecastModal';
import { ImportModal } from './components/ImportModal';
import { PreflightModal } from './components/PreflightModal';
import { PrintSheet } from './components/PrintSheet';
import { BriefModal } from './components/SessionBrief';
import { BrandMark } from './components/BrandMark';
import { GameSwitchButton } from './components/GameSwitchButton';
import { Sidebar } from './components/Sidebar';
import { TeamModal, type BackupPanelState } from './components/TeamModal';
import { Toast, type ToastData } from './components/Toast';
import { createSampleSetups } from './data/samples';
import { computeBalance, type BalanceResult } from './lib/analysis';
import { applyRecommendation, carFeedbackKey, type Recommendation } from './lib/advice';
import { importSetupFolder, type BatchImportResult } from './lib/batchImport';
import { createForecastCheckRecord, tuneForecastFromCheck } from './lib/forecastCheck';
import { saveSetupToIracingFolder } from './lib/iracingFolder';
import { saveSetupToLmuFolder } from './lib/lmuFolder';
import { GAME_TEXT, isLmu, type GameId } from './lib/game';
import {
  buildGarageBackup,
  connectedBackupFolder,
  forgetBackupFolder,
  loadBackupSettings,
  pickBackupFolder,
  saveBackupSettings,
  supportsFolderBackup,
  writeBackupToFolder,
} from './lib/backup';
import {
  buildGaragePacket,
  buildPackageFileName,
  mergeGarages,
  normalizeGarageBundle,
  parseGaragePacket,
  type GarageBundle,
  type MergeResult,
} from './lib/packet';
import { createRunEntry, restoreSetupFromRun, type RunDraft } from './lib/runs';
import {
  buildCsvExport,
  buildJsonExport,
  buildStoExport,
  deleteSetupFromList,
  downloadBlob,
  duplicateSetup,
  exportBaseName,
  importSetupFile,
  loadPersistedState,
  newId,
  persistState,
  resetParam,
  resetSetupToBaseline,
  setDebrief,
  setParam,
  createBlankSetup,
  uniqueName,
  updateBrief,
  updateMeta,
  updateRawField,
} from './lib/setupOps';
import { PARAM_META } from './lib/params';
import {
  applyPrefsToDocument,
  loadPrefs,
  savePrefs,
  type AppPrefs,
} from './lib/prefs';
import { getPreflightChecks, preflightSummary, type PreflightCheck } from './lib/trust';
import type { PreviewCheckSummary } from './components/PreflightTypes';
import { Compare } from './pages/Compare';
import { Engineer } from './pages/Engineer';
import { Garage } from './pages/Garage';
import { QuickFix } from './pages/QuickFix';
import { SetupLab } from './pages/SetupLab';
import { Weekend } from './pages/Weekend';
import type {
  AdviceFeedbackEntry,
  AdviceRating,
  AppPage,
  ParamKey,
  RunEntry,
  SavedSetup,
  SessionBrief,
  SessionConditions,
  SymptomId,
  TelemetrySummary,
  TempReadings,
} from './types';

type HistoryEntry =
  | { kind: 'setup'; setup: SavedSetup }
  | { kind: 'delete'; setup: SavedSetup; index: number };

interface InitialState {
  setups: SavedSetup[];
  activeId: string;
  feedback: AdviceFeedbackEntry[];
}

function createInitialState(): InitialState {
  const saved = loadPersistedState();
  if (saved && saved.setups.length) {
    return { setups: saved.setups, activeId: saved.activeId, feedback: saved.feedback };
  }
  const samples = createSampleSetups();
  return {
    setups: samples,
    activeId: samples[0]?.id ?? '',
    feedback: [],
  };
}

function currentTeamAuthor(): string {
  try {
    const raw =
      localStorage.getItem('stintcraft.team.profile.v1') ?? localStorage.getItem('pitwall.team.profile.v1');
    if (raw) {
      const parsed = JSON.parse(raw) as { author?: unknown };
      if (typeof parsed.author === 'string' && parsed.author.trim()) {
        return parsed.author.trim().slice(0, 40);
      }
    }
  } catch {
    // Ignore malformed team profile.
  }
  return 'Driver';
}

function stampDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export default function App({
  game,
  onSwitchGame,
}: {
  game: GameId;
  onSwitchGame: (game: GameId) => void;
}) {
  const initialRef = useRef<InitialState | null>(null);
  if (!initialRef.current) initialRef.current = createInitialState();

  const [setups, setSetups] = useState<SavedSetup[]>(initialRef.current.setups);
  const [feedback, setFeedback] = useState<AdviceFeedbackEntry[]>(initialRef.current.feedback);
  const [activeId, setActiveId] = useState<string>(initialRef.current.activeId);
  const [page, setPage] = useState<AppPage>('garage');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [briefOpen, setBriefOpen] = useState(false);
  const [forecastOpen, setForecastOpen] = useState(false);
  const [preflight, setPreflight] = useState<{
    checks: PreflightCheck[];
    summary: PreviewCheckSummary;
    kind: 'sto' | 'iracing';
  } | null>(null);
  const [printOpen, setPrintOpen] = useState(false);
  const [teamOpen, setTeamOpen] = useState(false);
  const [prefs, setPrefs] = useState<AppPrefs>(() => loadPrefs());
  const [solverSeed, setSolverSeed] = useState<{ id: number; text: string } | null>(null);
  const [toast, setToast] = useState<ToastData | null>(null);
  const toastIdRef = useRef(0);
  const solverSeedIdRef = useRef(0);
  const historyRef = useRef<HistoryEntry[]>([]);

  const [backupSettings, setBackupSettings] = useState(() => loadBackupSettings());
  const [folderConnected, setFolderConnected] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupAutoError, setBackupAutoError] = useState<string | null>(null);

  const activeSetup = setups.find((setup) => setup.id === activeId) ?? setups[0];
  const activeSetupId = activeSetup?.id ?? '';

  const handleSwitchGame = useCallback(
    (next: GameId) => {
      if (next === game) return;
      // Flush the current sim's garage before the new sim loads.
      if (activeSetupId) persistState({ version: 1, activeId: activeSetupId, setups, feedback });
      onSwitchGame(next);
    },
    [activeSetupId, feedback, game, onSwitchGame, setups],
  );

  useLayoutEffect(() => {
    applyPrefsToDocument(prefs);
  }, [prefs]);

  useEffect(() => {
    savePrefs(prefs);
  }, [prefs]);

  useEffect(() => {
    if (!activeSetupId) return;
    const timer = window.setTimeout(() => {
      persistState({ version: 1, activeId: activeSetupId, setups, feedback });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [setups, feedback, activeSetupId]);

  useEffect(() => {
    saveBackupSettings(backupSettings);
  }, [backupSettings]);

  useEffect(() => {
    if (!supportsFolderBackup()) return;
    let cancelled = false;
    void connectedBackupFolder().then((name) => {
      if (cancelled || !name) return;
      setFolderConnected(true);
      setBackupSettings((prev) => (prev.folderName === name ? prev : { ...prev, folderName: name }));
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const showToast = useCallback(
    (
      message: string,
      options?: { tone?: ToastData['tone']; actionLabel?: string; onAction?: () => void },
    ) => {
      toastIdRef.current += 1;
      setToast({ id: toastIdRef.current, message, ...options });
    },
    [],
  );

  const dismissToast = useCallback(() => setToast(null), []);

  const pushHistory = useCallback((entry: HistoryEntry) => {
    historyRef.current = [...historyRef.current.slice(-39), entry];
  }, []);

  const undoLast = useCallback(() => {
    const entry = historyRef.current.pop();
    if (!entry) return;
    if (entry.kind === 'delete') {
      setSetups((list) => {
        if (list.some((setup) => setup.id === entry.setup.id)) return list;
        const next = [...list];
        next.splice(Math.min(entry.index, next.length), 0, entry.setup);
        return next;
      });
      setActiveId(entry.setup.id);
      showToast(`Restored “${entry.setup.name}”`, { tone: 'success' });
    } else {
      setSetups((list) => list.map((setup) => (setup.id === entry.setup.id ? entry.setup : setup)));
      setActiveId(entry.setup.id);
      showToast('Change undone', { tone: 'success' });
    }
  }, [showToast]);

  const setActiveSnapshot = useCallback((previous: SavedSetup, updated: SavedSetup) => {
    pushHistory({ kind: 'setup', setup: previous });
    setSetups((list) => list.map((setup) => (setup.id === updated.id ? updated : setup)));
  }, [pushHistory]);

  const mutateActive = useCallback(
    (updater: (setup: SavedSetup) => SavedSetup) => {
      setSetups((list) =>
        list.map((setup) => (setup.id === activeId ? updater(setup) : setup)),
      );
    },
    [activeId],
  );

  const handleNavigate = useCallback((next: AppPage) => {
    if (next === 'quickfix') setSolverSeed(null);
    setPage(next);
    setSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleOpenQuickFix = useCallback((text: string) => {
    solverSeedIdRef.current += 1;
    setSolverSeed({ id: solverSeedIdRef.current, text });
    setPage('quickfix');
    setSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleOpenFullPlan = useCallback(
    (symptoms: SymptomId[]) => {
      mutateActive((setup) => setDebrief(setup, symptoms));
      setPage('engineer');
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [mutateActive],
  );

  const handleSelectSetup = useCallback((id: string) => {
    setActiveId(id);
    setSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleParamChange = useCallback(
    (key: ParamKey, value: number) => {
      mutateActive((setup) => setParam(setup, key, value));
    },
    [mutateActive],
  );

  const handleParamReset = useCallback(
    (key: ParamKey) => {
      if (!activeSetup) return;
      const updated = resetParam(activeSetup, key);
      if (updated === activeSetup) return;
      setActiveSnapshot(activeSetup, updated);
      const baseline = activeSetup.reference.params[key];
      const clamped = baseline !== null && updated.params[key] !== baseline;
      showToast(
        clamped
          ? `Reset ${PARAM_META[key].short} to the season/BOP limit`
          : `Reset ${PARAM_META[key].short} to baseline`,
        {
          actionLabel: 'Undo',
          onAction: undoLast,
        },
      );
    },
    [activeSetup, setActiveSnapshot, showToast, undoLast],
  );

  const handleResetSetup = useCallback(() => {
    if (!activeSetup) return;
    const updated = resetSetupToBaseline(activeSetup);
    const changed =
      updated.rawFields.length !== activeSetup.rawFields.length ||
      updated.rawFields.some((field, index) => field.value !== activeSetup.rawFields[index]?.value) ||
      activeSetup.appliedRules.length > 0;
    if (!changed) {
      showToast('This setup already matches its baseline.');
      return;
    }
    setActiveSnapshot(activeSetup, updated);
    const clampedByLimit = (Object.keys(updated.params) as ParamKey[]).some((key) => {
      const baseline = activeSetup.reference.params[key];
      const next = updated.params[key];
      return baseline !== null && next !== null && Math.abs(baseline - next) > 1e-6;
    });
    showToast(
      clampedByLimit
        ? 'Reset to baseline inside the season/BOP limits'
        : `Restored “${activeSetup.reference.label}”`,
      {
        tone: 'success',
        actionLabel: 'Undo',
        onAction: undoLast,
      },
    );
  }, [activeSetup, setActiveSnapshot, showToast, undoLast]);

  const handleToggleSymptom = useCallback(
    (symptom: SymptomId) => {
      mutateActive((setup) =>
        setDebrief(
          setup,
          setup.debrief.includes(symptom)
            ? setup.debrief.filter((item) => item !== symptom)
            : [...setup.debrief, symptom],
        ),
      );
    },
    [mutateActive],
  );

  const handleSetDebrief = useCallback(
    (symptoms: SymptomId[]) => {
      mutateActive((setup) => setDebrief(setup, symptoms));
    },
    [mutateActive],
  );

  const handleClearDebrief = useCallback(() => {
    mutateActive((setup) => setDebrief(setup, []));
  }, [mutateActive]);

  const handleApplyRecommendation = useCallback(
    (rec: Recommendation) => {
      if (!activeSetup) return;
      const updated = applyRecommendation(activeSetup, rec);
      setActiveSnapshot(activeSetup, updated);
      showToast(`Applied: ${rec.title}`, {
        tone: 'success',
        actionLabel: 'Undo',
        onAction: undoLast,
      });
    },
    [activeSetup, setActiveSnapshot, showToast, undoLast],
  );

  const handleRateAdvice = useCallback(
    (rec: Recommendation, rating: AdviceRating) => {
      if (!activeSetup) return;
      const latest = feedback
        .filter((entry) => entry.setupId === activeSetup.id && entry.signature === rec.signature)
        .sort((a, b) => b.createdAt - a.createdAt)[0];
      if (latest && latest.rating === rating) {
        setFeedback((list) => list.filter((entry) => entry.id !== latest.id));
        showToast('Rating removed');
        return;
      }
      const entry: AdviceFeedbackEntry = {
        id: newId('fb'),
        setupId: activeSetup.id,
        ruleId: rec.id,
        signature: rec.signature,
        title: rec.title,
        symptoms: [...rec.addresses],
        carKey: carFeedbackKey(activeSetup),
        carClass: activeSetup.carClass,
        rating,
        note: '',
        createdAt: Date.now(),
      };
      setFeedback((list) => [entry, ...list]);
      showToast(
        rating === 'better'
          ? 'Marked as better. This change ranks higher in future plans for this car.'
          : rating === 'same'
            ? 'Marked as no change.'
            : 'Marked as worse. This change ranks lower in future plans for this car.',
        {
          tone: 'success',
          actionLabel: 'Undo',
          onAction: () => {
            setFeedback((list) => list.filter((item) => item.id !== entry.id));
            showToast('Rating removed');
          },
        },
      );
    },
    [activeSetup, feedback, showToast],
  );

  const handleTempChange = useCallback(
    (readings: TempReadings) => {
      mutateActive((setup) => ({ ...setup, tempReadings: readings, updatedAt: Date.now() }));
    },
    [mutateActive],
  );

  const handleRawChange = useCallback(
    (index: number, value: number) => {
      mutateActive((setup) => updateRawField(setup, index, value));
    },
    [mutateActive],
  );

  const handleConditionsChange = useCallback(
    (conditions: SessionConditions) => {
      mutateActive((setup) => ({ ...setup, conditions, updatedAt: Date.now() }));
    },
    [mutateActive],
  );

  const handleSaveBrief = useCallback(
    (brief: SessionBrief) => {
      if (!activeSetup) return;
      const updated = updateBrief(activeSetup, brief);
      const adjusted = (Object.keys(updated.params) as ParamKey[]).some(
        (key) => updated.params[key] !== activeSetup.params[key],
      );
      setActiveSnapshot(activeSetup, updated);
      showToast(
        adjusted ? 'Session brief saved. Setup values moved inside the limits.' : 'Session brief saved',
        {
          tone: 'success',
          actionLabel: 'Undo',
          onAction: undoLast,
        },
      );
    },
    [activeSetup, setActiveSnapshot, showToast, undoLast],
  );

  const handleSavePurpose = useCallback(
    (purpose: string) => {
      if (!activeSetup) return;
      const current = activeSetup.brief?.purpose ?? '';
      const clean = purpose.trim().slice(0, 80);
      if (clean === current) return;
      const updated = updateBrief(activeSetup, { ...activeSetup.brief, purpose: clean });
      setActiveSnapshot(activeSetup, updated);
      showToast(clean ? `Setup purpose saved: ${clean}` : 'Setup purpose cleared', {
        tone: 'success',
        actionLabel: 'Undo',
        onAction: undoLast,
      });
    },
    [activeSetup, setActiveSnapshot, showToast, undoLast],
  );

  const handleTelemetryChange = useCallback(
    (summary: TelemetrySummary) => {
      if (!activeSetup) return;
      pushHistory({ kind: 'setup', setup: activeSetup });
      mutateActive((setup) => ({
        ...setup,
        telemetry: summary,
        tempReadings: summary.tyreTemps ?? setup.tempReadings,
        updatedAt: Date.now(),
      }));
      showToast(
        summary.tyreTemps
          ? 'Telemetry imported. Tyre temperatures copied to Race Engineer.'
          : 'Telemetry imported. Measured feedback is ready on the Weekend page.',
        { tone: 'success', actionLabel: 'Undo', onAction: undoLast },
      );
    },
    [activeSetup, mutateActive, pushHistory, showToast, undoLast],
  );

  const handleTelemetryClear = useCallback(() => {
    if (!activeSetup?.telemetry) return;
    pushHistory({ kind: 'setup', setup: activeSetup });
    mutateActive((setup) => ({ ...setup, telemetry: null, updatedAt: Date.now() }));
    showToast('Telemetry removed from this setup', { actionLabel: 'Undo', onAction: undoLast });
  }, [activeSetup, mutateActive, pushHistory, showToast, undoLast]);

  const handleAddRun = useCallback(
    (draft: RunDraft) => {
      if (!activeSetup) return;
      const run = createRunEntry(activeSetup, draft);
      pushHistory({ kind: 'setup', setup: activeSetup });
      mutateActive((setup) => ({
        ...setup,
        runs: [run, ...setup.runs].slice(0, 80),
        updatedAt: Date.now(),
      }));
      showToast(`Saved run “${run.label}”`, {
        tone: 'success',
        actionLabel: 'Undo',
        onAction: undoLast,
      });
    },
    [activeSetup, mutateActive, pushHistory, showToast, undoLast],
  );

  const handleDeleteRun = useCallback(
    (runId: string) => {
      if (!activeSetup) return;
      const run = activeSetup.runs.find((item) => item.id === runId);
      if (!run) return;
      pushHistory({ kind: 'setup', setup: activeSetup });
      mutateActive((setup) => ({
        ...setup,
        runs: setup.runs.filter((item) => item.id !== runId),
        updatedAt: Date.now(),
      }));
      showToast(`Deleted run “${run.label}”`, { actionLabel: 'Undo', onAction: undoLast });
    },
    [activeSetup, mutateActive, pushHistory, showToast, undoLast],
  );

  const handleRestoreRun = useCallback(
    (run: RunEntry) => {
      if (!activeSetup) return;
      const updated = restoreSetupFromRun(activeSetup, run);
      const clamped = (Object.keys(run.params) as ParamKey[]).some((key) => {
        const before = run.params[key];
        const after = updated.params[key];
        return before !== null && after !== null && Math.abs(before - after) > 1e-6;
      });
      setActiveSnapshot(activeSetup, updated);
      showToast(
        clamped
          ? `Restored snapshot “${run.label}” inside the season/BOP limits`
          : `Restored snapshot “${run.label}”`,
        {
          tone: 'success',
          actionLabel: 'Undo',
          onAction: undoLast,
        },
      );
    },
    [activeSetup, setActiveSnapshot, showToast, undoLast],
  );

  const handleTuneForecast = useCallback(
    (run: RunEntry | null, prediction: BalanceResult) => {
      if (!activeSetup?.telemetry?.phaseHint) return;
      const check = createForecastCheckRecord(prediction, activeSetup.telemetry, run);
      const tuning = tuneForecastFromCheck(activeSetup.forecastTuning, prediction, activeSetup.telemetry);
      const updated: SavedSetup = {
        ...activeSetup,
        forecastChecks: [check, ...(activeSetup.forecastChecks ?? [])].slice(0, 20),
        forecastTuning: tuning,
        updatedAt: Date.now(),
      };
      setActiveSnapshot(activeSetup, updated);
      showToast('Forecast check saved. Phase bias tuned from telemetry.', {
        tone: 'success',
        actionLabel: 'Undo',
        onAction: undoLast,
      });
    },
    [activeSetup, setActiveSnapshot, showToast, undoLast],
  );

  const handleResetForecastTuning = useCallback(() => {
    if (!activeSetup || (!activeSetup.forecastTuning && !(activeSetup.forecastChecks?.length))) return;
    const updated: SavedSetup = {
      ...activeSetup,
      forecastTuning: undefined,
      forecastChecks: [],
      updatedAt: Date.now(),
    };
    setActiveSnapshot(activeSetup, updated);
    showToast('Forecast tuning reset', {
      actionLabel: 'Undo',
      onAction: undoLast,
    });
  }, [activeSetup, setActiveSnapshot, showToast, undoLast]);

  const handleOpenDetails = useCallback(() => setDetailsOpen(true), []);

  const handleSaveDetails = useCallback(
    (patch: { name: string; carName: string; carClass: string; track: string; notes: string; tags: string[] }) => {
      if (!activeSetup) return;
      const name = uniqueName(patch.name, setups, activeSetup.id);
      const updated = updateMeta(activeSetup, { ...patch, name });
      setActiveSnapshot(activeSetup, updated);
      showToast('Setup details saved', { tone: 'success' });
    },
    [activeSetup, setActiveSnapshot, setups, showToast],
  );

  const handleToggleFavorite = useCallback(
    (id: string) => {
      const target = setups.find((setup) => setup.id === id);
      if (!target) return;
      const nextFavorite = !target.favorite;
      setSetups((list) =>
        list.map((setup) =>
          setup.id === id ? { ...setup, favorite: nextFavorite, updatedAt: Date.now() } : setup,
        ),
      );
      showToast(
        nextFavorite ? `Added “${target.name}” to favourites` : `Removed “${target.name}” from favourites`,
      );
    },
    [setups, showToast],
  );

  const handleDuplicate = useCallback(
    (id?: string) => {
      const source = setups.find((setup) => setup.id === (id ?? activeSetup?.id));
      if (!source) return;
      const copy = duplicateSetup(source, setups);
      setSetups((list) => [copy, ...list]);
      setActiveId(copy.id);
      setDetailsOpen(false);
      setPage('garage');
      window.scrollTo({ top: 0, behavior: 'auto' });
      showToast(`Duplicated as “${copy.name}”`, { tone: 'success' });
    },
    [activeSetup, setups, showToast],
  );

  const handleDelete = useCallback(
    (id: string) => {
      if (setups.length <= 1) {
        showToast('Keep at least one setup in the garage.', { tone: 'error' });
        return;
      }
      const index = setups.findIndex((setup) => setup.id === id);
      if (index < 0) return;
      const deleted = setups[index];
      pushHistory({ kind: 'delete', setup: deleted, index });
      const remaining = deleteSetupFromList(setups, id);
      setSetups(remaining);
      if (activeId === id) {
        const next = remaining[Math.min(index, remaining.length - 1)] ?? remaining[0];
        if (next) setActiveId(next.id);
      }
      showToast(`Deleted “${deleted.name}”`, {
        actionLabel: 'Undo',
        onAction: undoLast,
      });
    },
    [activeId, pushHistory, setups, showToast, undoLast],
  );

  const handleMergeBundle = useCallback(
    (incoming: GarageBundle, _sourceLabel: string): MergeResult => {
      const merged = mergeGarages(setups, incoming.setups, feedback, incoming.feedback);
      setSetups(merged.setups);
      setFeedback(merged.feedback);
      setActiveId((current) =>
        merged.setups.some((setup) => setup.id === current) ? current : merged.setups[0]?.id ?? current,
      );
      return merged;
    },
    [setups, feedback],
  );

  const handleCreateSetup = useCallback(
    (carId: string, track: string) => {
      const created = createBlankSetup(carId, track, setups);
      setSetups((list) => [created, ...list]);
      setActiveId(created.id);
      setPage('garage');
      window.scrollTo({ top: 0, behavior: 'auto' });
      showToast(`Created “${created.name}”`, { tone: 'success' });
    },
    [setups, showToast],
  );

  const handleImport = useCallback(
    async (file: File): Promise<{ ok: boolean; error?: string; message?: string }> => {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.pwteam') || lower.endsWith('.stintcraft-team')) {
        return {
          ok: false,
          error: 'This is an encrypted team file. Open it in Team & backup → Team garage with the team passphrase.',
        };
      }
      if (lower.endsWith('.json') || lower.endsWith('.pitwall') || lower.endsWith('.stintcraft')) {
        let text = '';
        try {
          text = await file.text();
        } catch {
          return { ok: false, error: 'The file could not be read.' };
        }
        let parsed: unknown = null;
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = null;
        }
        if (parsed && typeof parsed === 'object') {
          const raw = parsed as {
            stintcraftPacket?: unknown;
            pitwallPacket?: unknown;
            stintcraftBackup?: unknown;
            pitwallBackup?: unknown;
            setups?: unknown;
            feedback?: unknown;
          };
          if (raw.stintcraftPacket === 1 || raw.pitwallPacket === 1) {
            const packet = parseGaragePacket(text);
            if (!packet.ok) return { ok: false, error: packet.error };
            const merged = handleMergeBundle({ setups: packet.setups, feedback: packet.feedback }, 'packet');
            setImportOpen(false);
            setPage('garage');
            const message = `Merged packet: ${merged.added} added, ${merged.updated} updated, ${merged.skipped} unchanged.`;
            showToast(message, { tone: 'success' });
            return { ok: true, message };
          }
          if (raw.stintcraftBackup === 1 || raw.pitwallBackup === 1) {
            const bundle = normalizeGarageBundle({ setups: raw.setups, feedback: raw.feedback });
            if (!bundle.setups.length) return { ok: false, error: 'The backup has no valid setups.' };
            const merged = handleMergeBundle(bundle, 'backup');
            setImportOpen(false);
            setPage('garage');
            const message = `Restored backup: ${merged.added} added, ${merged.updated} updated, ${merged.skipped} unchanged.`;
            showToast(message, { tone: 'success' });
            return { ok: true, message };
          }
        }
      }
      try {
        const result = await importSetupFile(file);
        if (!result.ok) return { ok: false, error: result.error };
        const named = { ...result.setup, name: uniqueName(result.setup.name, setups) };
        setSetups((list) => [named, ...list]);
        setActiveId(named.id);
        setImportOpen(false);
        setPage('garage');
        window.scrollTo({ top: 0, behavior: 'auto' });
        showToast(`Imported “${named.name}”`, { tone: 'success' });
        return { ok: true, message: `Imported “${named.name}”.` };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : 'The setup could not be imported.' };
      }
    },
    [handleMergeBundle, setups, showToast],
  );

  const handleImportMany = useCallback(
    async (files: File[], onProgress?: (done: number, total: number) => void): Promise<BatchImportResult> => {
      const result = await importSetupFolder(files, setups, onProgress);
      if (result.importedSetups.length) {
        setSetups((list) => [...result.importedSetups, ...list]);
        setActiveId(result.importedSetups[0].id);
        setPage('garage');
        window.scrollTo({ top: 0, behavior: 'auto' });
        showToast(
          `Imported ${result.imported} setup${result.imported === 1 ? '' : 's'}${result.duplicates ? ` · ${result.duplicates} duplicate${result.duplicates === 1 ? '' : 's'} skipped` : ''}`,
          { tone: 'success' },
        );
      } else if (result.duplicates > 0) {
        showToast(`No new setups. ${result.duplicates} duplicate${result.duplicates === 1 ? '' : 's'} skipped.`);
      } else if (result.failed > 0) {
        showToast('No setups imported. Check the file errors in the import window.', { tone: 'error' });
      }
      return result;
    },
    [setups, showToast],
  );

  const handleAddComment = useCallback(
    (text: string) => {
      if (!activeSetup) return;
      const clean = text.trim();
      if (!clean) return;
      pushHistory({ kind: 'setup', setup: activeSetup });
      mutateActive((setup) => ({
        ...setup,
        teamComments: [
          ...setup.teamComments,
          { id: newId('comment'), author: currentTeamAuthor(), text: clean, createdAt: Date.now() },
        ],
        updatedAt: Date.now(),
      }));
      showToast('Comment added', { tone: 'success', actionLabel: 'Undo', onAction: undoLast });
    },
    [activeSetup, mutateActive, pushHistory, showToast, undoLast],
  );

  const runExport = useCallback(
    async (kind: ExportKind) => {
      if (!activeSetup) return;
      try {
        const base = exportBaseName(activeSetup);
        if (kind === 'sto') {
          const bytes = await buildStoExport(activeSetup);
          const ext = GAME_TEXT.setupExt;
          downloadBlob(
            `${base}${ext}`,
            new Blob([bytes as unknown as BlobPart], { type: 'application/octet-stream' }),
          );
          showToast(
            isLmu() ? 'Exported Le Mans Ultimate .svm setup' : 'Exported iRacing .sto setup',
            { tone: 'success' },
          );
        } else if (kind === 'iracing') {
          if (isLmu()) {
            const result = await saveSetupToLmuFolder(activeSetup);
            showToast(
              `Saved to LMU Settings: ${result.relativePath}${result.replaced ? ' (replaced old file)' : ''}`,
              { tone: 'success' },
            );
          } else {
            const result = await saveSetupToIracingFolder(activeSetup);
            showToast(
              `Saved to iRacing setups: ${result.relativePath}${result.replaced ? ' (replaced old file)' : ''}`,
              { tone: 'success' },
            );
          }
        } else if (kind === 'json') {
          downloadBlob(
            `${base}.stintcraft.json`,
            new Blob([buildJsonExport(activeSetup)], { type: 'application/json' }),
          );
          showToast('Exported Stintcraft backup', { tone: 'success' });
        } else if (kind === 'csv') {
          downloadBlob(
            `${base}-setup-sheet.csv`,
            new Blob([buildCsvExport(activeSetup)], { type: 'text/csv;charset=utf-8' }),
          );
          showToast('Exported CSV setup sheet', { tone: 'success' });
        } else {
          downloadBlob(
            buildPackageFileName(),
            new Blob([buildGaragePacket(setups, feedback)], { type: 'application/json' }),
          );
          showToast(
            `Exported garage packet · ${setups.length} setup${setups.length === 1 ? '' : 's'} and ${feedback.length} rating${feedback.length === 1 ? '' : 's'}`,
            { tone: 'success' },
          );
        }
      } catch (error) {
        if ((error as { code?: string })?.code === 'cancelled') return;
        showToast(error instanceof Error ? error.message : 'The export failed.', { tone: 'error' });
      }
    },
    [activeSetup, setups, feedback, showToast],
  );

  const handleExport = useCallback(
    (kind: ExportKind) => {
      if (!activeSetup) return;
      if (kind === 'sto' || kind === 'iracing') {
        const checks = getPreflightChecks(activeSetup);
        const summary = preflightSummary(checks);
        if (summary.hasIssues) {
          setPreflight({ checks, summary, kind });
          return;
        }
      }
      void runExport(kind);
    },
    [activeSetup, runExport],
  );

  const runFolderBackup = useCallback(
    async (manual: boolean) => {
      if (manual) setBackupBusy(true);
      try {
        const payload = buildGarageBackup(setups, feedback);
        const result = await writeBackupToFolder(payload, { requestAccess: manual });
        if (result.ok) {
          setBackupSettings((prev) => ({
            ...prev,
            lastBackupAt: Date.now(),
            lastFileName: result.fileName ?? null,
          }));
          setBackupAutoError(null);
          if (manual) showToast(`Backup saved: ${result.fileName}`, { tone: 'success' });
        } else if (manual) {
          showToast(result.error ?? 'The backup could not be saved.', { tone: 'error' });
        } else {
          setBackupAutoError(result.error ?? 'Auto-backup failed.');
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : 'The backup could not be saved.';
        if (manual) showToast(message, { tone: 'error' });
        else setBackupAutoError(message);
      } finally {
        if (manual) setBackupBusy(false);
      }
    },
    [setups, feedback, showToast],
  );

  useEffect(() => {
    if (!backupSettings.auto || !folderConnected) return;
    const timer = window.setTimeout(() => {
      void runFolderBackup(false);
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [backupSettings.auto, folderConnected, runFolderBackup]);

  const handleChooseBackupFolder = useCallback(async () => {
    const result = await pickBackupFolder();
    if (!result.ok) {
      if (result.error && !/cancelled/i.test(result.error)) showToast(result.error, { tone: 'error' });
      return;
    }
    setFolderConnected(true);
    setBackupSettings((prev) => ({ ...prev, folderName: result.name ?? null }));
    setBackupAutoError(null);
    showToast(`Backup folder connected: ${result.name}`, { tone: 'success' });
    void runFolderBackup(true);
  }, [runFolderBackup, showToast]);

  const handleForgetBackupFolder = useCallback(async () => {
    await forgetBackupFolder();
    setFolderConnected(false);
    setBackupAutoError(null);
    setBackupSettings((prev) => ({ ...prev, folderName: null, auto: false }));
    showToast('Backup folder disconnected');
  }, [showToast]);

  const handleDownloadBackup = useCallback(() => {
    downloadBlob(
      `stintcraft-backup-${stampDate()}.json`,
      new Blob([buildGarageBackup(setups, feedback)], { type: 'application/json' }),
    );
    showToast('Garage backup downloaded', { tone: 'success' });
  }, [setups, feedback, showToast]);

  const backupPanel: BackupPanelState = {
    settings: backupSettings,
    folderConnected,
    busy: backupBusy,
    autoError: backupAutoError,
  };

  const balance = useMemo(() => {
    if (!activeSetup) {
      return null;
    }
    return computeBalance(
      activeSetup.params,
      activeSetup.reference.params,
      activeSetup.reference.label,
      activeSetup.conditions,
      activeSetup.forecastTuning,
    );
  }, [activeSetup]);

  if (!activeSetup || !balance) return null;

  return (
    <div className="app-shell">
      <Sidebar
        setups={setups}
        activeSetup={activeSetup}
        page={page}
        engineerCount={activeSetup.debrief.length}
        driverName={prefs.driverName}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onNavigate={handleNavigate}
        onSelectSetup={handleSelectSetup}
        onOpenImport={() => setImportOpen(true)}
        onOpenCreate={() => setCreateOpen(true)}
        onOpenCustomize={() => setCustomizeOpen(true)}
        onOpenTeam={() => setTeamOpen(true)}
      />

      <div className="app-main">
        <header className="studio-topbar">
          <div className="studio-topbar-left">
            <button
              type="button"
              className="studio-icon-btn studio-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={22} />
            </button>
            <button
              type="button"
              className="brand studio-brand-mobile"
              onClick={() => handleNavigate('garage')}
            >
              <BrandMark />
              <strong>STINTCRAFT</strong>
            </button>
            <div className="studio-topbar-now">
              <span className="studio-topbar-kicker">Setup Studio</span>
              <span className="studio-topbar-sim">
                <span className="studio-topbar-dot" aria-hidden="true" />
                {GAME_TEXT.simName}
              </span>
            </div>
          </div>
          <div className="studio-topbar-right">
            <button
              type="button"
              className="studio-icon-btn studio-mobile-action"
              onClick={() => setCreateOpen(true)}
              aria-label="Create setup"
            >
              <Plus size={19} />
            </button>
            <button
              type="button"
              className="studio-icon-btn studio-mobile-action"
              onClick={() => setImportOpen(true)}
              aria-label="Import setup"
            >
              <Upload size={19} />
            </button>
            <GameSwitchButton game={game} onSwitch={handleSwitchGame} />
          </div>
        </header>

        <main className="page-wrap" id="main-content">
          {page === 'garage' && (
            <Garage
              setup={activeSetup}
              setups={setups}
              balance={balance}
              prefs={prefs}
              onNavigate={handleNavigate}
              onSelectSetup={handleSelectSetup}
              onOpenImport={() => setImportOpen(true)}
              onOpenCreate={() => setCreateOpen(true)}
              onOpenCustomize={() => setCustomizeOpen(true)}
              onOpenTeam={() => setTeamOpen(true)}
              onOpenPrint={() => setPrintOpen(true)}
              onQuickFix={handleOpenQuickFix}
              onExport={handleExport}
              onExportGarage={() => handleExport('packet')}
              onToggleFavorite={handleToggleFavorite}
              onDuplicate={handleDuplicate}
              onDelete={handleDelete}
            />
          )}
          {page === 'quickfix' && (
            <QuickFix
              setup={activeSetup}
              feedback={feedback}
              seed={solverSeed}
              onApplyRecommendation={handleApplyRecommendation}
              onOpenFullPlan={handleOpenFullPlan}
              onResetSetup={handleResetSetup}
              onOpenDetails={handleOpenDetails}
              onOpenPrint={() => setPrintOpen(true)}
              onOpenBrief={() => setBriefOpen(true)}
              onSavePurpose={handleSavePurpose}
            />
          )}
          {page === 'lab' && (
            <SetupLab
              setup={activeSetup}
              balance={balance}
              onParamChange={handleParamChange}
              onParamReset={handleParamReset}
              onRawChange={handleRawChange}
              onResetSetup={handleResetSetup}
              onOpenDetails={handleOpenDetails}
              onOpenForecast={() => setForecastOpen(true)}
              onExport={handleExport}
              onNavigate={handleNavigate}
            />
          )}
          {page === 'engineer' && (
            <Engineer
              setup={activeSetup}
              balance={balance}
              feedback={feedback}
              onToggleSymptom={handleToggleSymptom}
              onSetDebrief={handleSetDebrief}
              onClearDebrief={handleClearDebrief}
              onApplyRecommendation={handleApplyRecommendation}
              onRateAdvice={handleRateAdvice}
              onResetSetup={handleResetSetup}
              onTempChange={handleTempChange}
              onOpenDetails={handleOpenDetails}
              onOpenPrint={() => setPrintOpen(true)}
              onExport={handleExport}
            />
          )}
          {page === 'weekend' && (
            <Weekend
              setup={activeSetup}
              balance={balance}
              onConditionsChange={handleConditionsChange}
              onTelemetryChange={handleTelemetryChange}
              onTelemetryClear={handleTelemetryClear}
              onAddRun={handleAddRun}
              onDeleteRun={handleDeleteRun}
              onRestoreRun={handleRestoreRun}
              onTuneForecast={handleTuneForecast}
              onResetForecastTuning={handleResetForecastTuning}
              onOpenPrint={() => setPrintOpen(true)}
              onGoToEngineer={() => handleNavigate('engineer')}
              onOpenBrief={() => setBriefOpen(true)}
            />
          )}
          {page === 'compare' && (
            <Compare
              setup={activeSetup}
              setups={setups}
              onSelectSetup={handleSelectSetup}
              onNavigate={handleNavigate}
            />
          )}

          <footer className="app-footer">
            <span>Stintcraft is an independent setup tool. It is not affiliated with {GAME_TEXT.simName}.</span>
            <span>Balance forecasts come from static setup values and optional telemetry hints, not live lap simulation. Test every change on track.</span>
          </footer>
        </main>
      </div>

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImport={handleImport}
        onImportMany={handleImportMany}
      />
      <CreateSetupModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreate={handleCreateSetup}
      />
      <CustomizeModal
        open={customizeOpen}
        prefs={prefs}
        onChange={setPrefs}
        onClose={() => setCustomizeOpen(false)}
      />
      <BriefModal
        open={briefOpen}
        setup={activeSetup}
        onClose={() => setBriefOpen(false)}
        onSave={handleSaveBrief}
      />
      <SetupDetailsModal
        open={detailsOpen}
        setup={activeSetup}
        canDelete={setups.length > 1}
        onClose={() => setDetailsOpen(false)}
        onSave={handleSaveDetails}
        onDuplicate={() => handleDuplicate()}
        onDelete={() => handleDelete(activeSetup.id)}
      />
      <ForecastModal
        open={forecastOpen}
        setup={activeSetup}
        balance={balance}
        onClose={() => setForecastOpen(false)}
      />
      <PreflightModal
        open={preflight !== null}
        setupName={activeSetup.name}
        checks={preflight?.checks ?? []}
        summary={preflight?.summary ?? { errors: 0, warnings: 0, passed: 0, hasIssues: false, blocking: false }}
        onCancel={() => setPreflight(null)}
        onExport={() => {
          const kind = preflight?.kind ?? 'sto';
          setPreflight(null);
          void runExport(kind);
        }}
      />
      <PrintSheet
        open={printOpen}
        setup={activeSetup}
        balance={balance}
        onClose={() => setPrintOpen(false)}
      />
      <TeamModal
        open={teamOpen}
        onClose={() => setTeamOpen(false)}
        activeSetup={activeSetup}
        setups={setups}
        feedback={feedback}
        onAddComment={handleAddComment}
        onMergeBundle={handleMergeBundle}
        onImportFile={handleImport}
        backup={backupPanel}
        onChooseBackupFolder={() => void handleChooseBackupFolder()}
        onBackupNow={() => void runFolderBackup(true)}
        onForgetBackupFolder={() => void handleForgetBackupFolder()}
        onToggleAutoBackup={(value) => setBackupSettings((prev) => ({ ...prev, auto: value }))}
        onDownloadBackup={handleDownloadBackup}
        onNotify={(message, tone) => showToast(message, { tone })}
      />
      <Toast toast={toast} onDismiss={dismissToast} />
    </div>
  );
}
