import {
  Check,
  Download,
  FileUp,
  FolderOpen,
  HardDrive,
  LoaderCircle,
  Lock,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  TriangleAlert,
  Upload,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  buildEncryptedTeamFile,
  pullTeamGarage,
  pushTeamGarage,
  readEncryptedTeamFile,
  syncTeamGarage,
} from '../lib/sync';
import type { GarageBundle, MergeResult } from '../lib/packet';
import {
  canInstallApp,
  isOnline,
  isStandaloneApp,
  promptInstallApp,
  subscribePwa,
} from '../lib/pwa';
import { supportsFolderBackup, type BackupSettings } from '../lib/backup';
import { buildPackageFileName } from '../lib/packet';
import { downloadBlob } from '../lib/setupOps';
import type { AdviceFeedbackEntry, SavedSetup } from '../types';
import { Modal } from './Modal';

const PROFILE_KEY = 'stintcraft.team.profile.v1';
const LEGACY_PROFILE_KEY = 'pitwall.team.profile.v1';
const PASSPHRASE_KEY = 'stintcraft.team.passphrase.v1';
const LEGACY_PASSPHRASE_KEY = 'pitwall.team.passphrase.v1';

interface TeamProfile {
  author: string;
  teamCode: string;
  relayUrl: string;
}

function loadTeamProfile(): TeamProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY) ?? localStorage.getItem(LEGACY_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<TeamProfile>;
      return {
        author: typeof parsed.author === 'string' ? parsed.author : 'Driver',
        teamCode: typeof parsed.teamCode === 'string' ? parsed.teamCode : '',
        relayUrl: typeof parsed.relayUrl === 'string' && parsed.relayUrl.trim() ? parsed.relayUrl : '/api/team',
      };
    }
  } catch {
    // Ignore malformed local profile.
  }
  return { author: 'Driver', teamCode: '', relayUrl: '/api/team' };
}

function loadSessionPassphrase(): string {
  try {
    return sessionStorage.getItem(PASSPHRASE_KEY) ?? sessionStorage.getItem(LEGACY_PASSPHRASE_KEY) ?? '';
  } catch {
    return '';
  }
}

function formatWhen(time: number): string {
  return new Date(time).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1_000_000) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1_000_000).toFixed(2)} MB`;
}

export interface BackupPanelState {
  settings: BackupSettings;
  folderConnected: boolean;
  busy: boolean;
  autoError: string | null;
}

export function TeamModal({
  open,
  onClose,
  activeSetup,
  setups,
  feedback,
  onAddComment,
  onMergeBundle,
  onImportFile,
  backup,
  onChooseBackupFolder,
  onBackupNow,
  onForgetBackupFolder,
  onToggleAutoBackup,
  onDownloadBackup,
  onNotify,
}: {
  open: boolean;
  onClose: () => void;
  activeSetup: SavedSetup;
  setups: SavedSetup[];
  feedback: AdviceFeedbackEntry[];
  onAddComment: (text: string) => void;
  onMergeBundle: (bundle: GarageBundle, sourceLabel: string) => MergeResult;
  onImportFile: (file: File) => Promise<{ ok: boolean; error?: string; message?: string }>;
  backup: BackupPanelState;
  onChooseBackupFolder: () => void;
  onBackupNow: () => void;
  onForgetBackupFolder: () => void;
  onToggleAutoBackup: (value: boolean) => void;
  onDownloadBackup: () => void;
  onNotify: (message: string, tone?: 'default' | 'success' | 'error') => void;
}) {
  const [tab, setTab] = useState<'team' | 'backup'>('team');
  const [profile, setProfile] = useState<TeamProfile>(() => loadTeamProfile());
  const [passphrase, setPassphrase] = useState<string>(() => loadSessionPassphrase());
  const [busy, setBusy] = useState<string | null>(null);
  const [status, setStatus] = useState<{ tone: 'ok' | 'error' | 'info'; text: string } | null>(null);
  const [comment, setComment] = useState('');
  const [installAvailable, setInstallAvailable] = useState(() => canInstallApp());
  const [standalone, setStandalone] = useState(() => isStandaloneApp());
  const [online, setOnline] = useState(() => isOnline());
  const teamFileRef = useRef<HTMLInputElement>(null);
  const restoreFileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setInstallAvailable(canInstallApp());
    setStandalone(isStandaloneApp());
    setOnline(isOnline());
    const unsubscribe = subscribePwa(() => setInstallAvailable(canInstallApp()));
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      unsubscribe();
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [open]);

  useEffect(() => {
    try {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    } catch {
      // Ignore storage errors.
    }
  }, [profile]);

  useEffect(() => {
    try {
      if (passphrase) sessionStorage.setItem(PASSPHRASE_KEY, passphrase);
      else sessionStorage.removeItem(PASSPHRASE_KEY);
    } catch {
      // Ignore storage errors.
    }
  }, [passphrase]);

  const bundle: GarageBundle = { setups, feedback };
  const setField = (key: keyof TeamProfile, value: string) => setProfile((prev) => ({ ...prev, [key]: value }));
  const comments = [...activeSetup.teamComments].sort((a, b) => b.createdAt - a.createdAt);

  const runSync = async () => {
    if (busy) return;
    setBusy('sync');
    setStatus(null);
    try {
      const result = await syncTeamGarage({
        relayUrl: profile.relayUrl,
        teamCode: profile.teamCode,
        passphrase,
        author: profile.author,
        local: bundle,
      });
      onMergeBundle(result.merged, 'team sync');
      const text = result.remoteFound
        ? `Synced. Remote changes: ${result.added} added, ${result.updated} updated, ${result.skipped} unchanged. Snapshot uploaded.`
        : 'Team room was empty. Your garage is uploaded as the first snapshot.';
      setStatus({ tone: 'ok', text });
      onNotify('Team garage synced', 'success');
    } catch (error) {
      setStatus({ tone: 'error', text: error instanceof Error ? error.message : 'Sync failed.' });
    } finally {
      setBusy(null);
    }
  };

  const runPush = async () => {
    if (busy) return;
    setBusy('push');
    setStatus(null);
    try {
      const result = await pushTeamGarage({
        relayUrl: profile.relayUrl,
        teamCode: profile.teamCode,
        passphrase,
        author: profile.author,
        local: bundle,
      });
      setStatus({
        tone: 'ok',
        text: `Uploaded ${setups.length} setup${setups.length === 1 ? '' : 's'} (${formatBytes(result.size)} encrypted). Room ${result.roomId.slice(0, 8)}…`,
      });
      onNotify('Team snapshot uploaded', 'success');
    } catch (error) {
      setStatus({ tone: 'error', text: error instanceof Error ? error.message : 'Upload failed.' });
    } finally {
      setBusy(null);
    }
  };

  const runPull = async () => {
    if (busy) return;
    setBusy('pull');
    setStatus(null);
    try {
      const result = await pullTeamGarage({
        relayUrl: profile.relayUrl,
        teamCode: profile.teamCode,
        passphrase,
      });
      if (!result) {
        setStatus({ tone: 'info', text: 'No team snapshot exists for this team code yet. Use Push or Sync first.' });
        return;
      }
      const merged = onMergeBundle(result.bundle, 'team pull');
      setStatus({
        tone: 'ok',
        text: `Pulled from ${result.author}. ${merged.added} added, ${merged.updated} updated, ${merged.skipped} unchanged.`,
      });
      onNotify('Team garage pulled', 'success');
    } catch (error) {
      setStatus({ tone: 'error', text: error instanceof Error ? error.message : 'Pull failed.' });
    } finally {
      setBusy(null);
    }
  };

  const saveTeamFile = async () => {
    if (busy) return;
    setBusy('file');
    setStatus(null);
    try {
      const text = await buildEncryptedTeamFile(bundle, passphrase, profile.author);
      const stamp = buildPackageFileName().replace('stintcraft-garage-', '').replace('.stintcraft', '');
      downloadBlob(
        `stintcraft-team-${stamp}.stintcraft-team`,
        new Blob([text], { type: 'application/octet-stream' }),
      );
      setStatus({ tone: 'ok', text: 'Encrypted team file downloaded. Share the file and passphrase separately.' });
    } catch (error) {
      setStatus({ tone: 'error', text: error instanceof Error ? error.message : 'Could not create the team file.' });
    } finally {
      setBusy(null);
    }
  };

  const openTeamFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || busy) return;
    setBusy('file');
    setStatus(null);
    try {
      const result = await readEncryptedTeamFile(await file.text(), passphrase);
      const merged = onMergeBundle(result.bundle, 'team file');
      setStatus({
        tone: 'ok',
        text: `Opened team file from ${result.author}. ${merged.added} added, ${merged.updated} updated, ${merged.skipped} unchanged.`,
      });
      onNotify('Team file merged', 'success');
    } catch (error) {
      setStatus({ tone: 'error', text: error instanceof Error ? error.message : 'Could not open the team file.' });
    } finally {
      setBusy(null);
    }
  };

  const addComment = () => {
    const text = comment.trim();
    if (!text) return;
    onAddComment(text);
    setComment('');
  };

  const installApp = async () => {
    const outcome = await promptInstallApp();
    setInstallAvailable(canInstallApp());
    if (outcome === 'accepted') {
      setStatus({ tone: 'ok', text: 'Stintcraft is installing. Open it from your home screen or app list.' });
    } else if (outcome === 'unavailable') {
      setStatus({
        tone: 'info',
        text: 'Install prompt is not available here. Use your browser menu: Install app or Add to Home Screen.',
      });
    }
  };

  const restoreBackup = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || backup.busy) return;
    const result = await onImportFile(file);
    if (result.ok) {
      setStatus({ tone: 'ok', text: result.message ?? 'Backup restored.' });
      onNotify(result.message ?? 'Backup restored', 'success');
    } else {
      setStatus({ tone: 'error', text: result.error ?? 'Could not restore the backup.' });
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Team garage & backup"
      subtitle="Share encrypted setups with teammates, install the app for offline use, and keep local backups."
      size="xl"
    >
      <div className="team-tabs tab-group" role="tablist" aria-label="Team and backup sections">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'team'}
          className={`tab-btn ${tab === 'team' ? 'is-active' : ''}`}
          onClick={() => {
            setTab('team');
            setStatus(null);
          }}
        >
          <Users size={15} />
          Team garage
          {setups.length > 0 && <span className="tab-count">{setups.length}</span>}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'backup'}
          className={`tab-btn ${tab === 'backup' ? 'is-active' : ''}`}
          onClick={() => {
            setTab('backup');
            setStatus(null);
          }}
        >
          <HardDrive size={15} />
          Backup &amp; offline
        </button>
      </div>

      {tab === 'team' && (
        <div className="team-body">
          <div className="team-lock-note">
            <Lock size={17} />
            <div>
              <strong>Encrypted in this browser</strong>
              <p>
                Stintcraft derives an AES-GCM key from your passphrase and encrypts the garage before it leaves this
                device. The relay sees ciphertext only. Your passphrase is kept for this tab and never sent.
              </p>
            </div>
          </div>

          <div className="team-form">
            <label className="field">
              <span>Your name</span>
              <input
                value={profile.author}
                onChange={(event) => setField('author', event.target.value)}
                placeholder="e.g. Alex"
                maxLength={40}
              />
            </label>
            <label className="field">
              <span>Team code</span>
              <input
                value={profile.teamCode}
                onChange={(event) => setField('teamCode', event.target.value)}
                placeholder="e.g. friday-night-gt3"
                maxLength={60}
                autoComplete="off"
              />
            </label>
            <label className="field">
              <span>Team passphrase</span>
              <input
                type="password"
                value={passphrase}
                onChange={(event) => setPassphrase(event.target.value)}
                placeholder="A shared secret"
                maxLength={200}
                autoComplete="new-password"
              />
            </label>
            <label className="field">
              <span>Relay URL</span>
              <input
                value={profile.relayUrl}
                onChange={(event) => setField('relayUrl', event.target.value)}
                placeholder="/api/team"
                maxLength={300}
              />
            </label>
          </div>
          <p className="team-hint">
            On this site, the built-in relay at <code>/api/team</code> stores only encrypted team data. In local dev it
            keeps data in memory only. On another host, set your own relay URL or use the encrypted team file below.
          </p>

          <div className="team-actions">
            <button type="button" className="btn btn-ink btn-sm" onClick={() => void runSync()} disabled={busy !== null}>
              {busy === 'sync' ? <LoaderCircle size={14} className="spin" /> : <RefreshCw size={14} />}
              Sync now
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void runPush()} disabled={busy !== null}>
              {busy === 'push' ? <LoaderCircle size={14} className="spin" /> : <Upload size={14} />}
              Push to team
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void runPull()} disabled={busy !== null}>
              {busy === 'pull' ? <LoaderCircle size={14} className="spin" /> : <Download size={14} />}
              Pull from team
            </button>
            <span className="team-actions-sep" aria-hidden="true" />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => void saveTeamFile()} disabled={busy !== null}>
              {busy === 'file' ? <LoaderCircle size={14} className="spin" /> : <FileUp size={14} />}
              Save encrypted file
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => teamFileRef.current?.click()}
              disabled={busy !== null}
            >
              <FolderOpen size={14} />
              Open team file
            </button>
            <input
              ref={teamFileRef}
              type="file"
              accept=".pwteam,.stintcraft-team,.json,application/octet-stream,application/json"
              className="sr-only"
              onChange={(event) => void openTeamFile(event)}
            />
          </div>

          {status && tab === 'team' && (
            <div className={`team-status is-${status.tone}`} role="status">
              {status.tone === 'error' ? <TriangleAlert size={15} /> : <Check size={15} />}
              <span>{status.text}</span>
            </div>
          )}

          <section className="team-comments">
            <div className="team-comments-head">
              <div>
                <span className="eyebrow">Team notes</span>
                <h3>Comments on {activeSetup.name}</h3>
              </div>
              <MessageSquare size={18} />
            </div>
            <div className="team-comment-form">
              <textarea
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                placeholder={`Write a note for the team as ${profile.author.trim() || 'Driver'}…`}
                rows={2}
                maxLength={2000}
              />
              <button
                type="button"
                className="btn btn-ink btn-sm"
                onClick={addComment}
                disabled={!comment.trim()}
              >
                <Send size={14} />
                Add comment
              </button>
            </div>
            {comments.length ? (
              <ul className="team-comment-list">
                {comments.map((item) => (
                  <li key={item.id}>
                    <div className="team-comment-meta">
                      <strong>{item.author}</strong>
                      <span>{formatWhen(item.createdAt)}</span>
                    </div>
                    <p>{item.text}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="team-empty">
                No comments on this setup yet. Comments are saved with the setup, travel in team sync and packets,
                and stay on this device until you share them.
              </p>
            )}
          </section>
        </div>
      )}

      {tab === 'backup' && (
        <div className="team-body">
          <div className="backup-grid">
            <section className="backup-card">
              <div className="backup-card-head">
                <span className="backup-icon">
                  <Smartphone size={19} />
                </span>
                <div>
                  <span className="eyebrow">Offline app</span>
                  <h3>Install and work without signal</h3>
                </div>
                <span className={`net-pill ${online ? 'is-online' : 'is-offline'}`}>
                  {online ? <Wifi size={12} /> : <WifiOff size={12} />}
                  {online ? 'Online' : 'Offline'}
                </span>
              </div>
              <p>
                Stintcraft can install like a native app. Once it loads online, the shell and fonts are cached so it
                opens offline at the track. Your data already lives in this browser.
              </p>
              {standalone ? (
                <div className="backup-ok">
                  <Check size={14} /> Running as an installed app.
                </div>
              ) : installAvailable ? (
                <button type="button" className="btn btn-ink btn-sm" onClick={() => void installApp()}>
                  <Smartphone size={14} />
                  Install Stintcraft
                </button>
              ) : (
                <p className="backup-hint">
                  No install prompt is ready yet. In Chrome or Edge, open the browser menu and choose “Install app”.
                  On iPhone or iPad, use Share → Add to Home Screen. Offline caching starts after the first online
                  load in a production build.
                </p>
              )}
            </section>

            <section className="backup-card">
              <div className="backup-card-head">
                <span className="backup-icon">
                  <HardDrive size={19} />
                </span>
                <div>
                  <span className="eyebrow">Local folder backup</span>
                  <h3>Keep a copy in a folder</h3>
                </div>
              </div>
              {supportsFolderBackup() ? (
                <>
                  <p>
                    Pick a folder on this computer. Stintcraft writes <code>stintcraft-latest.json</code> and a dated copy
                    there. Auto-backup saves a new copy after garage changes.
                  </p>
                  <div className="backup-folder-row">
                    <span className={`backup-folder ${backup.folderConnected ? 'is-connected' : ''}`}>
                      <FolderOpen size={14} />
                      {backup.folderConnected ? backup.settings.folderName ?? 'Folder connected' : 'No folder connected'}
                    </span>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={onChooseBackupFolder}
                      disabled={backup.busy}
                    >
                      {backup.folderConnected ? 'Change folder' : 'Choose folder'}
                    </button>
                    {backup.folderConnected && (
                      <button
                        type="button"
                        className="text-link"
                        onClick={onForgetBackupFolder}
                        disabled={backup.busy}
                      >
                        Forget
                      </button>
                    )}
                  </div>
                  <label className="backup-auto">
                    <input
                      type="checkbox"
                      checked={backup.settings.auto}
                      onChange={(event) => onToggleAutoBackup(event.target.checked)}
                      disabled={!backup.folderConnected}
                    />
                    <span>Auto-backup after changes</span>
                  </label>
                  <button
                    type="button"
                    className="btn btn-ink btn-sm"
                    onClick={onBackupNow}
                    disabled={!backup.folderConnected || backup.busy}
                  >
                    {backup.busy ? <LoaderCircle size={14} className="spin" /> : <Download size={14} />}
                    Back up now
                  </button>
                  {backup.autoError && (
                    <div className="backup-error" role="alert">
                      <TriangleAlert size={14} />
                      <span>{backup.autoError}</span>
                    </div>
                  )}
                </>
              ) : (
                <p className="backup-hint">
                  This browser does not support folder backup. Use the download backup button below to save a copy
                  of your garage.
                </p>
              )}
              {backup.settings.lastBackupAt && (
                <p className="backup-last">
                  Last backup: {formatWhen(backup.settings.lastBackupAt)}
                  {backup.settings.lastFileName ? ` · ${backup.settings.lastFileName}` : ''}
                </p>
              )}
            </section>
          </div>

          <section className="backup-card backup-transfer">
            <div>
              <span className="eyebrow">Manual backup</span>
              <h3>Download or restore a garage backup</h3>
              <p>
                The backup holds every setup with its baseline, notes, runs, conditions, telemetry summary, team
                comments and advice feedback. Importing merges it into the current garage.
              </p>
            </div>
            <div className="backup-transfer-actions">
              <button type="button" className="btn btn-ghost btn-sm" onClick={onDownloadBackup}>
                <Download size={14} />
                Download backup
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => restoreFileRef.current?.click()}
                disabled={backup.busy}
              >
                <Upload size={14} />
                Restore backup
              </button>
              <input
                ref={restoreFileRef}
                type="file"
                accept=".json,.pitwall,.stintcraft,application/json"
                className="sr-only"
                onChange={(event) => void restoreBackup(event)}
              />
            </div>
          </section>

          {status && tab === 'backup' && (
            <div className={`team-status is-${status.tone}`} role="status">
              {status.tone === 'error' ? <TriangleAlert size={15} /> : <Check size={15} />}
              <span>{status.text}</span>
            </div>
          )}

          <div className="team-lock-note">
            <ShieldCheck size={17} />
            <div>
              <strong>Your data, your files</strong>
              <p>
                Everything stays local unless you sync or share it. Encrypted team files use the same passphrase
                as team sync ({passphrase ? 'passphrase set for this tab' : 'enter a passphrase in the Team garage tab first'}).
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="dialog-foot">
        <span className="dialog-foot-note">
          {setups.length} setup{setups.length === 1 ? '' : 's'} · {feedback.length} advice rating
          {feedback.length === 1 ? '' : 's'}
        </span>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  );
}
