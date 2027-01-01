import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/800.css';
import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/500.css';
import '@fontsource/dm-sans/600.css';
import {
  ArrowLeft,
  CheckCircle2,
  FileCog,
  FolderOpen,
  LoaderCircle,
  RefreshCw,
  TriangleAlert,
  Upload,
  X,
} from 'lucide-react';
import { StrictMode, useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { TRACKS } from './data/cars';
import { GameSwitchButton } from './components/GameSwitchButton';
import { activeGame, studioPageHref, switchActiveGame, type GameId } from './lib/game';
import {
  connectLmuFolder,
  postSetupsToLmuFolder,
  previewDroppedLmuSetup,
  storedLmuFolderName,
  supportsLmuFolder,
} from './lib/lmuFolder';
import {
  pingDropHelper,
  postSetupsViaHelper,
  type DropHelperInfo,
} from './lib/dropHelper';
import {
  connectIracingFolder,
  postSetupsToIracingFolder,
  previewDroppedSetup,
  storedIracingFolderName,
  supportsIracingFolder,
  type DropSetupPreview,
  type IracingDropItem,
} from './lib/iracingFolder';
import './game-switch.css';
import './drop.css';

type BusyKind = 'connect' | 'read' | 'post' | null;
type RowStatus = 'ready' | 'working' | 'saved' | 'replaced' | 'failed';
type HelperState = 'checking' | 'offline' | 'online';

interface DropRow {
  id: string;
  fileName: string;
  fileSize: number;
  relativePath: string;
  bytes: Uint8Array;
  preview: DropSetupPreview;
  track: string;
  status: RowStatus;
  result: IracingDropItem | null;
}

interface Notice {
  tone: 'success' | 'warn' | 'error';
  text: string;
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'Something went wrong. Try again.';
}

function relativePathOf(file: File): string {
  return (file as File & { webkitRelativePath?: string }).webkitRelativePath ?? '';
}

function isReady(row: DropRow): boolean {
  return row.preview.error === null && row.track.length > 0;
}

function isPending(row: DropRow): boolean {
  return isReady(row) && row.status !== 'saved' && row.status !== 'replaced';
}

function AutoDrop({
  game,
  onSwitchGame,
}: {
  game: GameId;
  onSwitchGame: (game: GameId) => void;
}) {
  const lmu = game === 'lmu';
  const ext = lmu ? '.svm' : '.sto';
  const sim = lmu ? 'Le Mans Ultimate' : 'iRacing';
  const supported = lmu ? supportsLmuFolder() : supportsIracingFolder();
  const [rows, setRows] = useState<DropRow[]>([]);
  const [folderName, setFolderName] = useState<string | null>(null);
  const [busy, setBusy] = useState<BusyKind>(null);
  const [dragOver, setDragOver] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [helperState, setHelperState] = useState<HelperState>(supported ? 'offline' : 'checking');
  const [helperInfo, setHelperInfo] = useState<DropHelperInfo | null>(null);
  const [bulkTrack, setBulkTrack] = useState('');
  const helperOnline = !supported && helperState === 'online';
  const idRef = useRef(0);

  async function checkHelper() {
    setHelperState('checking');
    const info = await pingDropHelper();
    if (info) {
      setHelperInfo(info);
      setHelperState('online');
    } else {
      setHelperInfo(null);
      setHelperState('offline');
    }
  }

  useEffect(() => {
    if (!supported) void checkHelper();
  }, [supported]);

  useEffect(() => {
    let cancelled = false;
    void (lmu ? storedLmuFolderName() : storedIracingFolderName()).then((name) => {
      if (!cancelled && name) setFolderName(name);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const prevent = (event: Event) => event.preventDefault();
    window.addEventListener('dragover', prevent);
    window.addEventListener('drop', prevent);
    return () => {
      window.removeEventListener('dragover', prevent);
      window.removeEventListener('drop', prevent);
    };
  }, []);

  const sortedTracks = [...TRACKS].sort((a, b) => a.localeCompare(b));
  const pendingCount = rows.filter(isPending).length;
  const savedCount = rows.filter((row) => row.status === 'saved' || row.status === 'replaced').length;
  const warningCount = rows.filter((row) => row.preview.error !== null || row.track.length === 0).length;
  const needsTrackCount = rows.filter((row) => row.preview.error === null && row.track.length === 0).length;

  async function addFiles(files: File[]) {
    if (!files.length) return;
    const extPattern = lmu ? /\.svm$/i : /\.sto$/i;
    const stoFiles = files.filter((file) => extPattern.test(file.name));
    if (!stoFiles.length) {
      setNotice({ tone: 'error', text: `No ${ext} files found. Choose ${sim} setup files.` });
      return;
    }
    setBusy('read');
    setNotice(null);
    try {
      const loaded: Array<{
        fileName: string;
        fileSize: number;
        relativePath: string;
        bytes: Uint8Array;
        preview: DropSetupPreview;
      }> = [];
      let readFailures = 0;
      for (const file of stoFiles) {
        try {
          const bytes = new Uint8Array(await file.arrayBuffer());
          const relativePath = relativePathOf(file);
          const preview = lmu
            ? previewDroppedLmuSetup({ fileName: file.name, bytes, relativePath })
            : await previewDroppedSetup({ fileName: file.name, bytes, relativePath });
          loaded.push({ fileName: file.name, fileSize: file.size, relativePath, bytes, preview });
        } catch {
          readFailures += 1;
        }
      }
      let added = 0;
      setRows((current) => {
        const next = [...current];
        for (const item of loaded) {
          const duplicate = next.some(
            (row) =>
              row.fileName === item.fileName &&
              row.fileSize === item.fileSize &&
              row.relativePath === item.relativePath,
          );
          if (duplicate) continue;
          idRef.current += 1;
          next.push({
            id: `drop-${idRef.current}`,
            fileName: item.fileName,
            fileSize: item.fileSize,
            relativePath: item.relativePath,
            bytes: item.bytes,
            preview: item.preview,
            track: item.preview.trackKnown ? item.preview.track : '',
            status: 'ready',
            result: null,
          });
          added += 1;
        }
        return next;
      });
      const skipped = files.length - stoFiles.length;
      const parts = [`${added} setup file${added === 1 ? '' : 's'} added`];
      if (skipped > 0) parts.push(`${skipped} non-${ext} file${skipped === 1 ? '' : 's'} skipped`);
      const duplicates = stoFiles.length - added - readFailures;
      if (duplicates > 0) parts.push(`${duplicates} duplicate${duplicates === 1 ? '' : 's'} skipped`);
      if (readFailures > 0) {
        parts.push(
          `${readFailures} file${readFailures === 1 ? '' : 's'} could not be read (copy ${readFailures === 1 ? 'it' : 'them'} to your computer and try again)`,
        );
      }
      setNotice({
        tone: skipped > 0 || duplicates > 0 || readFailures > 0 ? 'warn' : 'success',
        text: `${parts.join(' · ')}.`,
      });
    } finally {
      setBusy(null);
    }
  }

  function handleFileInput(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    void addFiles(files);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragOver(false);
    if (busy) return;
    void addFiles(Array.from(event.dataTransfer.files ?? []));
  }

  async function handleConnect() {
    if (busy) return;
    setBusy('connect');
    setNotice(null);
    try {
      const name = lmu ? await connectLmuFolder() : await connectIracingFolder();
      setFolderName(name);
      setNotice({ tone: 'success', text: `Connected to ${name}. Posted setups go into this folder.` });
    } catch (error) {
      if ((error as { code?: string })?.code === 'cancelled') return;
      setNotice({ tone: 'error', text: errorText(error) });
    } finally {
      setBusy(null);
    }
  }

  async function handlePost() {
    if (busy) return;
    if (!supported && !helperOnline) {
      setNotice({ tone: 'error', text: 'Start the Auto Drop Helper on this PC, then click Check again.' });
      return;
    }
    const pending = rows.filter(isPending);
    if (!pending.length) {
      setNotice({ tone: 'error', text: 'Choose a track for at least one setup before posting.' });
      return;
    }
    setBusy('post');
    setNotice(null);
    setProgress({ done: 0, total: pending.length });
    const pendingIds = new Set(pending.map((row) => row.id));
    setRows((current) =>
      current.map((row) => (pendingIds.has(row.id) ? { ...row, status: 'working', result: null } : row)),
    );
    try {
      const result = helperOnline
        ? await postSetupsViaHelper(
            pending.map((row) => ({
              fileName: row.fileName,
              bytes: row.bytes,
              track: row.track,
              carPath: row.preview.carPath,
              carName: row.preview.carName,
            })),
            (done, total) => setProgress({ done, total }),
          )
        : lmu
          ? await postSetupsToLmuFolder(
              pending.map((row) => ({ fileName: row.fileName, bytes: row.bytes, track: row.track })),
              (done, total) => setProgress({ done, total }),
            )
          : await postSetupsToIracingFolder(
              pending.map((row) => ({ fileName: row.fileName, bytes: row.bytes, track: row.track })),
              (done, total) => setProgress({ done, total }),
            );
      setFolderName(result.rootName);
      setRows((current) =>
        current.map((row) => {
          const index = pending.findIndex((item) => item.id === row.id);
          if (index < 0) return row;
          const item = result.items[index];
          if (!item) return { ...row, status: 'ready' };
          return { ...row, status: item.status, result: item };
        }),
      );
      const posted = result.saved + result.replaced;
      const parts = [`${posted} setup${posted === 1 ? '' : 's'} posted to ${result.rootName}`];
      if (result.replaced > 0) parts.push(`${result.replaced} replaced an old file`);
      if (result.failed > 0) parts.push(`${result.failed} failed`);
      setNotice({
        tone: result.failed > 0 ? (posted > 0 ? 'warn' : 'error') : 'success',
        text: `${parts.join(' · ')}.`,
      });
    } catch (error) {
      setRows((current) =>
        current.map((row) => (row.status === 'working' ? { ...row, status: 'ready' } : row)),
      );
      if ((error as { code?: string })?.code === 'cancelled') return;
      setNotice({ tone: 'error', text: errorText(error) });
    } finally {
      setBusy(null);
      setProgress(null);
    }
  }

  function handleTrackChange(id: string, track: string) {
    setRows((current) =>
      current.map((row) =>
        row.id === id ? { ...row, track, status: 'ready', result: null } : row,
      ),
    );
  }

  function handleBulkTrackApply() {
    if (!bulkTrack || needsTrackCount === 0) return;
    const track = bulkTrack;
    const count = needsTrackCount;
    setRows((current) =>
      current.map((row) => {
        if (row.preview.error !== null || row.track.length > 0) return row;
        if (row.status === 'saved' || row.status === 'replaced' || row.status === 'working') return row;
        return { ...row, track, status: 'ready', result: null };
      }),
    );
    setNotice({
      tone: 'success',
      text: `${count} setup${count === 1 ? '' : 's'} set to ${track}.`,
    });
  }

  function removeRow(id: string) {
    setRows((current) => current.filter((row) => row.id !== id));
  }

  function clearRows() {
    if (busy) return;
    setRows([]);
    setBulkTrack('');
    setNotice(null);
  }

  const folderInputProps = {
    webkitdirectory: '',
    directory: '',
  } as unknown as Record<string, string>;

  return (
    <div className="drop-shell">
      <header className="drop-top">
        <a className="drop-brand" href={studioPageHref()} aria-label="Back to Stintcraft Setup Studio">
          <span className="drop-brand-mark">S</span>
          <span className="drop-brand-text">
            <strong>STINTCRAFT</strong>
            <small>Auto Drop</small>
          </span>
        </a>
        <div className="drop-top-actions">
          <a className="drop-back" href={studioPageHref()}>
            <ArrowLeft size={16} />
            Back to Setup Studio
          </a>
          <GameSwitchButton game={game} onSwitch={onSwitchGame} />
        </div>
      </header>

      <main className="drop-wrap">
        <section className="drop-hero">
          <span className="drop-kicker">AUTO DROP · {lmu ? 'LE MANS ULTIMATE SETUPS' : 'iRACING SETUPS'}</span>
          <h1>Auto Drop</h1>
          <p>
            {lmu ? (
              <>
                Upload your <code>.svm</code> setups. Stintcraft reads the car class from the file
                and the track from the folder or file name. Then it posts every setup into the
                right track folder in your Le Mans Ultimate <code>UserData/player/Settings</code>
                {' '}folder.
              </>
            ) : (
              <>
                Upload your <code>.sto</code> setups. Stintcraft reads the car from the file and the
                track from the folder or file name. Then it posts every setup into the right car and
                track folder in your iRacing setups folder.
              </>
            )}
          </p>
        </section>

        <section className="drop-card">
          <div className="drop-step">
            <span className="drop-step-num">1</span>
            <div className="drop-step-text">
              <h2>
                {supported
                  ? `Connect your ${sim} setups folder`
                  : helperOnline
                    ? 'Helper connected'
                    : 'Set up the helper for this browser'}
              </h2>
              {supported ? (
                <p>
                  Pick{' '}
                  <code>{lmu ? 'UserData/player/Settings' : 'Documents/iRacing/setups'}</code> once.
                  This browser remembers your choice. The same folder as the Studio folder save is used.
                </p>
              ) : helperOnline ? (
                <p>
                  The Stintcraft helper writes directly into your {sim} setups folder. Keep the
                  helper window open while you post setups.
                </p>
              ) : (
                <p>
                  This browser cannot write to a folder by itself. Run the Stintcraft Auto Drop Helper
                  on this Windows PC, then check again. The helper needs Node.js.
                </p>
              )}
            </div>
            {supported ? (
              <button
                type="button"
                className="drop-btn is-dark"
                onClick={() => void handleConnect()}
                disabled={busy !== null}
              >
                {busy === 'connect' ? (
                  <LoaderCircle size={16} className="spin" />
                ) : (
                  <FolderOpen size={16} />
                )}
                {folderName ? 'Change folder' : 'Choose folder'}
              </button>
            ) : (
              <button
                type="button"
                className="drop-btn is-dark"
                onClick={() => void checkHelper()}
                disabled={helperState === 'checking'}
              >
                {helperState === 'checking' ? (
                  <LoaderCircle size={16} className="spin" />
                ) : (
                  <RefreshCw size={16} />
                )}
                Check again
              </button>
            )}
          </div>

          {supported && (
            <div className={`drop-folder ${folderName ? 'is-set' : ''}`}>
              <FolderOpen size={15} />
              {folderName ? (
                <span>
                  Folder in use: <strong>{folderName}</strong>
                </span>
              ) : (
                <span>No folder chosen yet.</span>
              )}
            </div>
          )}

          {!supported && helperOnline && (
            <div className="drop-folder is-set">
              <FolderOpen size={15} />
              <span>
                Helper connected · writes to:{' '}
                <strong>
                  {(lmu ? helperInfo?.lmuSetupsPath : helperInfo?.setupsPath) ||
                    `${sim} setups folder`}
                </strong>
              </span>
            </div>
          )}

          {!supported && helperState === 'checking' && (
            <div className="drop-folder">
              <LoaderCircle size={15} className="spin" />
              <span>Looking for the helper on this PC…</span>
            </div>
          )}

          {!supported && helperState === 'offline' && (
            <div className="drop-helper">
              <div className="drop-helper-steps">
                <p>
                  <strong>1.</strong> Install Node.js if you do not have it:{' '}
                  <a href="https://nodejs.org/" target="_blank" rel="noreferrer">
                    nodejs.org
                  </a>
                  .
                </p>
                <p>
                  <strong>2.</strong> Download the helper files into the same folder (the helper serves both iRacing and LMU):
                </p>
                <div className="drop-helper-links">
                  <a
                    className="drop-btn is-dark"
                    href="./helper/Start-Auto-Drop-Helper.cmd"
                    download
                  >
                    <FolderOpen size={16} />
                    Start-Auto-Drop-Helper.cmd
                  </a>
                  <a className="drop-btn" href="./helper/stintcraft-helper.mjs" download>
                    <FileCog size={16} />
                    stintcraft-helper.mjs
                  </a>
                  <a
                    className="drop-btn"
                    href="./helper/README.txt"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Read me
                  </a>
                </div>
                <p>
                  <strong>3.</strong> Double-click <code>Start-Auto-Drop-Helper.cmd</code>. Keep its
                  black window open.
                </p>
                <p>
                  <strong>4.</strong> Click <strong>Check again</strong> above. Auto Drop then uses
                  the helper to post setups.
                </p>
              </div>
            </div>
          )}
        </section>

        <section className="drop-card">
          <div className="drop-step">
            <span className="drop-step-num">2</span>
            <div className="drop-step-text">
              <h2>Upload setups</h2>
              <p>
                Drop <code>{ext}</code> files here. You can also choose loose files or a whole folder
                with track folders inside it.
              </p>
            </div>
          </div>

          <div
            className={`drop-zone ${dragOver ? 'is-over' : ''}`}
            onDragEnter={(event) => {
              event.preventDefault();
              setDragOver(true);
            }}
            onDragOver={(event) => {
              event.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={(event) => {
              if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
              setDragOver(false);
            }}
            onDrop={handleDrop}
          >
            <span className="drop-zone-icon">
              {busy === 'read' ? (
                <LoaderCircle size={28} className="spin" />
              ) : (
                <Upload size={28} />
              )}
            </span>
            <strong>{busy === 'read' ? 'Reading setups…' : `Drop ${ext} setups here`}</strong>
            <span className="drop-zone-sub">or choose files from your computer</span>
            <div className="drop-zone-actions">
              <label className={`drop-btn is-primary ${busy !== null ? 'is-disabled' : ''}`}>
                <Upload size={16} />
                Choose files
                <input
                  type="file"
                  accept={ext}
                  multiple
                  hidden
                  disabled={busy !== null}
                  onChange={handleFileInput}
                />
              </label>
              <label className={`drop-btn ${busy !== null ? 'is-disabled' : ''}`}>
                <FolderOpen size={16} />
                Choose folder
                <input
                  type="file"
                  multiple
                  hidden
                  disabled={busy !== null}
                  onChange={handleFileInput}
                  {...folderInputProps}
                />
              </label>
            </div>
          </div>
        </section>

        {notice && (
          <div
            className={`drop-alert is-${notice.tone}`}
            role={notice.tone === 'error' ? 'alert' : 'status'}
          >
            {notice.tone === 'success' ? (
              <CheckCircle2 size={16} />
            ) : (
              <TriangleAlert size={16} />
            )}
            <span>{notice.text}</span>
          </div>
        )}

        {rows.length > 0 && (
          <section className="drop-card">
            <div className="drop-list-head">
              <div>
                <h2>{rows.length} setup{rows.length === 1 ? '' : 's'} ready to sort</h2>
                <p>
                  {savedCount > 0 ? `${savedCount} posted` : 'Not posted yet'}
                  {pendingCount > 0 ? ` · ${pendingCount} ready` : ''}
                  {warningCount > 0 ? ` · ${warningCount} need attention` : ''}
                </p>
              </div>
              <button
                type="button"
                className="drop-btn is-small"
                onClick={clearRows}
                disabled={busy !== null}
              >
                Clear list
              </button>
            </div>

            {needsTrackCount > 0 && (
              <div className="drop-bulk-track">
                <div className="drop-bulk-copy">
                  <TriangleAlert size={15} />
                  <span>
                    <strong>
                      {needsTrackCount} setup{needsTrackCount === 1 ? '' : 's'}
                    </strong>{' '}
                    {needsTrackCount === 1 ? 'has' : 'have'} no recognized track. Pick one track and set it for all
                    of them.
                  </span>
                </div>
                <div className="drop-bulk-controls">
                  <select
                    aria-label="Track for all setups without a recognized track"
                    value={bulkTrack}
                    onChange={(event) => setBulkTrack(event.target.value)}
                    disabled={busy !== null}
                  >
                    <option value="">Choose track…</option>
                    {sortedTracks.map((track) => (
                      <option key={track} value={track}>
                        {track}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="drop-btn is-small"
                    onClick={handleBulkTrackApply}
                    disabled={!bulkTrack || busy !== null}
                  >
                    Set for all {needsTrackCount}
                  </button>
                </div>
              </div>
            )}

            <div className="drop-list">
              {rows.map((row) => {
                const { preview } = row;
                const result = row.result;
                const locked = busy !== null || row.status === 'saved' || row.status === 'replaced';
                const needsTrack = preview.error === null && row.track.length === 0;
                return (
                  <div className="drop-row" key={row.id}>
                    <div className="drop-file">
                      <span className="drop-file-icon">
                        <FileCog size={18} />
                      </span>
                      <div>
                        <strong title={row.fileName}>{row.fileName}</strong>
                        <small>
                          {preview.error
                            ? 'Not a readable setup'
                            : `${preview.carName}${preview.carClass ? ` · ${preview.carClass}` : ''}`}
                        </small>
                      </div>
                    </div>

                    <div className="drop-track">
                      {preview.error ? (
                        <span className="drop-muted">Track not read</span>
                      ) : (
                        <>
                          <select
                            aria-label={`Track for ${row.fileName}`}
                            value={row.track}
                            disabled={locked}
                            onChange={(event) => handleTrackChange(row.id, event.target.value)}
                          >
                            <option value="">Choose track…</option>
                            {sortedTracks.map((track) => (
                              <option key={track} value={track}>
                                {track}
                              </option>
                            ))}
                          </select>
                          {needsTrack && (
                            <span className="drop-warn">
                              <TriangleAlert size={13} />
                              Track not recognized
                              {preview.track ? ` (“${preview.track}”)` : ''}. Pick the track.
                            </span>
                          )}
                        </>
                      )}
                    </div>

                    <div className="drop-status">
                      {preview.error ? (
                        <>
                          <span className="drop-badge is-error">Failed</span>
                          <small>{preview.error}</small>
                        </>
                      ) : row.status === 'working' ? (
                        <span className="drop-badge is-working">
                          <LoaderCircle size={12} className="spin" />
                          Posting…
                        </span>
                      ) : row.status === 'saved' || row.status === 'replaced' ? (
                        <>
                          <span className="drop-badge is-ok">
                            <CheckCircle2 size={12} />
                            {row.status === 'replaced' ? 'Replaced' : 'Posted'}
                          </span>
                          {result && <small>{result.relativePath}</small>}
                        </>
                      ) : row.status === 'failed' ? (
                        <>
                          <span className="drop-badge is-error">Failed</span>
                          <small>{result?.error ?? 'The setup could not be written.'}</small>
                        </>
                      ) : needsTrack ? (
                        <span className="drop-badge is-warn">Needs track</span>
                      ) : (
                        <span className="drop-badge">Ready</span>
                      )}
                    </div>

                    <button
                      type="button"
                      className="drop-remove"
                      aria-label={`Remove ${row.fileName}`}
                      onClick={() => removeRow(row.id)}
                      disabled={busy !== null || row.status === 'working'}
                    >
                      <X size={16} />
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="drop-post-bar">
              <div className="drop-progress">
                {progress ? (
                  <span>
                    Posting {progress.done} of {progress.total}…
                  </span>
                ) : warningCount > 0 && pendingCount === 0 ? (
                  <span>Choose a track for the files marked “Needs track”, or remove them.</span>
                ) : (
                  <span>
                    {lmu ? (
                      <>
                        Each setup goes to <code>&lt;Settings&gt;/&lt;track&gt;/&lt;file&gt;.svm</code>
                      </>
                    ) : (
                      <>
                        Each setup goes to <code>&lt;folder&gt;/&lt;car&gt;/&lt;track&gt;/&lt;file&gt;.sto</code>
                      </>
                    )}
                  </span>
                )}
              </div>
              <button
                type="button"
                className="drop-btn is-primary is-big"
                onClick={() => void handlePost()}
                disabled={(!supported && !helperOnline) || busy !== null || pendingCount === 0}
              >
                {busy === 'post' ? (
                  <LoaderCircle size={17} className="spin" />
                ) : (
                  <FolderOpen size={17} />
                )}
                {busy === 'post'
                  ? 'Posting setups…'
                  : `Post ${pendingCount > 0 ? pendingCount : ''} setup${pendingCount === 1 ? '' : 's'} to ${sim}`}
              </button>
            </div>
          </section>
        )}

        <p className="drop-foot">
          Your files are read in this browser. They only go to the folder you choose, and an existing
          file with the same name is replaced. Check that the setup loads in {sim} before you race.
        </p>
      </main>
    </div>
  );
}

function DropRoot() {
  const [game, setGame] = useState<GameId>(() => activeGame());

  useEffect(() => {
    document.title = game === 'lmu' ? 'Stintcraft — LMU Auto Drop' : 'Stintcraft — Auto Drop';
  }, [game]);

  return (
    <AutoDrop
      key={game}
      game={game}
      onSwitchGame={(next) => {
        if (next === game) return;
        switchActiveGame(next);
        setGame(next);
      }}
    />
  );
}

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <DropRoot />
  </StrictMode>,
);
