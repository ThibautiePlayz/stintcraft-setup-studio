import { Check, FileUp, FolderOpen, LoaderCircle, ShieldCheck, TriangleAlert, Upload } from 'lucide-react';
import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import type { BatchImportResult } from '../lib/batchImport';
import { isLmu } from '../lib/game';
import { Modal } from './Modal';

function plural(count: number, singular: string): string {
  return `${count} ${singular}${count === 1 ? '' : 's'}`;
}

export function ImportModal({
  open,
  onClose,
  onImport,
  onImportMany,
}: {
  open: boolean;
  onClose: () => void;
  onImport: (file: File) => Promise<{ ok: boolean; error?: string; message?: string }>;
  onImportMany: (files: File[], onProgress?: (done: number, total: number) => void) => Promise<BatchImportResult>;
}) {
  const lmu = isLmu();
  const ext = lmu ? '.svm' : '.sto';
  const sim = lmu ? 'Le Mans Ultimate' : 'iRacing';
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<BatchImportResult | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const filesRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);

  const resetInputs = () => {
    if (inputRef.current) inputRef.current.value = '';
    if (filesRef.current) filesRef.current.value = '';
    if (folderRef.current) folderRef.current.value = '';
  };

  const handleFile = async (file: File | undefined) => {
    if (!file || busy) return;
    setError(null);
    setReport(null);
    setBusy('Reading the setup…');
    try {
      const result = await onImport(file);
      if (!result.ok) {
        setError(result.error ?? 'The setup could not be imported.');
      } else {
        setDragOver(false);
      }
    } catch {
      setError('The setup could not be imported.');
    } finally {
      setBusy(null);
      resetInputs();
    }
  };

  const handleBatch = async (files: File[]) => {
    if (!files.length || busy) return;
    setError(null);
    setReport(null);
    setBusy(`Reading ${plural(files.length, 'file')}…`);
    try {
      const result = await onImportMany(files, (done, total) => {
        if (total > 0) setBusy(`Reading file ${Math.min(done, total)} of ${total}…`);
      });
      if (result.imported === 0 && result.duplicates === 0 && result.failed === 0) {
        setError(`No ${ext} setup files were found in that selection.`);
      } else {
        setReport(result);
        setDragOver(false);
      }
    } catch {
      setError('The setup files could not be imported.');
    } finally {
      setBusy(null);
      resetInputs();
    }
  };

  const handleBatchInput = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    void handleBatch(files);
  };

  const handleDrop = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault();
    setDragOver(false);
    const files = Array.from(event.dataTransfer.files ?? []);
    if (files.length === 1) void handleFile(files[0]);
    else if (files.length > 1) void handleBatch(files);
  };

  const close = () => {
    if (busy) return;
    setError(null);
    setReport(null);
    setDragOver(false);
    resetInputs();
    onClose();
  };

  const duplicates = report?.items.filter((item) => item.status === 'duplicate') ?? [];
  const failures = report?.items.filter((item) => item.status === 'failed') ?? [];

  return (
    <Modal
      open={open}
      onClose={close}
      title="Import setups"
      subtitle={`Open a ${sim} setup file, a whole setups folder, a Stintcraft garage packet or a backup. Everything stays in this browser.`}
    >
      <input
        ref={inputRef}
        type="file"
        accept={lmu ? '.svm,.json,.pitwall,.stintcraft,application/json' : '.sto,.json,.pitwall,.stintcraft,application/octet-stream,application/json'}
        className="sr-only"
        aria-label="Import a single setup file"
        onChange={(event) => void handleFile(event.target.files?.[0])}
      />
      <button
        type="button"
        className={`dropzone ${dragOver ? 'is-dragover' : ''} ${busy ? 'is-busy' : ''}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        disabled={!!busy}
      >
        <span className="dropzone-icon">
          {busy ? <LoaderCircle size={26} className="spin" /> : dragOver ? <FileUp size={26} /> : <Upload size={26} />}
        </span>
        <strong>{busy ?? (dragOver ? 'Drop the file here' : 'Drop a setup here, or click to choose')}</strong>
        <span className="dropzone-sub">{lmu ? 'Le Mans Ultimate .svm' : 'iRacing .sto (v3)'}, Stintcraft .stintcraft packet or .json backup</span>
      </button>

      {error && (
        <div className="import-error" role="alert">
          {error}
        </div>
      )}

      <div className="import-batch">
        <div className="import-batch-copy">
          <span className="import-batch-icon">
            <FolderOpen size={18} />
          </span>
          <div>
            <strong>Import a whole setups folder</strong>
            <p>
              Choose {lmu ? 'your Le Mans Ultimate UserData/player/Settings folder' : 'an iRacing setups folder'} or several {ext} files at once. New setups are grouped by car and track.
              Duplicates with the same car, track and values are skipped.
            </p>
          </div>
        </div>
        <div className="import-batch-actions">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => folderRef.current?.click()}
            disabled={!!busy}
          >
            <FolderOpen size={14} />
            Choose folder
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => filesRef.current?.click()}
            disabled={!!busy}
          >
            <Upload size={14} />
            Choose {ext} files
          </button>
        </div>
        <input
          ref={filesRef}
          type="file"
          multiple
          accept={lmu ? '.svm' : '.sto,application/octet-stream'}
          className="sr-only"
          aria-label={`Choose multiple ${ext} setup files`}
          onChange={handleBatchInput}
        />
        <input
          ref={folderRef}
          type="file"
          multiple
          className="sr-only"
          aria-label="Choose a setups folder"
          onChange={handleBatchInput}
          {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
        />
      </div>

      {report && (
        <div className="import-report" role="status">
          <div className="import-report-head">
            <span className="import-report-icon">
              <Check size={15} />
            </span>
            <div>
              <strong>Import summary</strong>
              <span>{plural(report.total, 'file')} selected</span>
            </div>
          </div>
          <div className="import-report-stats">
            <div>
              <span>Imported</span>
              <strong>{report.imported}</strong>
            </div>
            <div>
              <span>Duplicates</span>
              <strong>{report.duplicates}</strong>
            </div>
            <div>
              <span>Skipped</span>
              <strong>{report.skipped}</strong>
            </div>
            <div>
              <span>Failed</span>
              <strong>{report.failed}</strong>
            </div>
          </div>
          {report.groups.length > 0 && (
            <div className="import-report-groups">
              <span className="import-report-label">New setups by car and track</span>
              <ul>
                {report.groups.map((group) => (
                  <li key={`${group.carName}|${group.track}|${group.carClass}`}>
                    <div>
                      <strong>{group.carName}</strong>
                      <span>{group.track}</span>
                    </div>
                    <em>{plural(group.count, 'setup')}</em>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {(report.duplicates > 0 || report.failed > 0 || report.skipped > 0) && (
            <div className="import-report-issues">
              {report.duplicates > 0 && (
                <p>
                  <strong>{plural(report.duplicates, 'duplicate')} skipped.</strong>{' '}
                  {duplicates
                    .slice(0, 4)
                    .map((item) => item.fileName)
                    .join(', ')}
                  {duplicates.length > 4 ? ` and ${duplicates.length - 4} more` : ''}.
                </p>
              )}
              {report.failed > 0 && (
                <>
                  <p>
                    <TriangleAlert size={13} /> <strong>{plural(report.failed, 'file')} failed.</strong>
                  </p>
                  <ul>
                    {failures.slice(0, 5).map((item, index) => (
                      <li key={`${item.fileName}-${index}`}>
                        <b>{item.fileName}:</b> {item.error ?? 'The setup could not be imported.'}
                      </li>
                    ))}
                    {failures.length > 5 && <li>And {failures.length - 5} more failed files.</li>}
                  </ul>
                </>
              )}
              {report.skipped > 0 && (
                <p>
                  {plural(report.skipped, 'file')} skipped because {report.skipped === 1 ? 'it is' : 'they are'} not a
                  {ext} setup.
                </p>
              )}
            </div>
          )}
          <button type="button" className="btn btn-ink btn-sm import-report-done" onClick={close}>
            Done
          </button>
        </div>
      )}

      <div className="import-notes">
        <div className="import-note">
          <span className="import-note-tag">{lmu ? '.SVM' : '.STO'}</span>
          <div>
            <strong>{sim} setup file</strong>
            <p>Reads values, display notes and every raw file field so the setup can be edited and exported again. Folder import reads {ext} files only.</p>
          </div>
        </div>
        <div className="import-note">
          <span className="import-note-tag">.JSON</span>
          <div>
            <strong>Stintcraft backup</strong>
            <p>Restores a setup with its saved baseline, debrief, runs, conditions, telemetry summary and feedback.</p>
          </div>
        </div>
        <div className="import-note">
          <span className="import-note-tag">.STINTCRAFT</span>
          <div>
            <strong>Garage packet</strong>
            <p>Merges shared setups, run book entries, comments and advice ratings into your garage. Old .pitwall packets still open.</p>
          </div>
        </div>
      </div>

      <div className="import-privacy">
        <ShieldCheck size={16} />
        <span>Files are processed on this device. Nothing is uploaded.</span>
      </div>
    </Modal>
  );
}
