import { FileUp, LoaderCircle, ShieldCheck, Upload } from 'lucide-react';
import { useRef, useState, type DragEvent } from 'react';
import { Modal } from './Modal';

export function ImportModal({
  open,
  onClose,
  onImport,
}: {
  open: boolean;
  onClose: () => void;
  onImport: (file: File) => Promise<{ ok: boolean; error?: string; message?: string }>;
}) {
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File | undefined) => {
    if (!file || busy) return;
    setError(null);
    setBusy(true);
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
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleDrop = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault();
    setDragOver(false);
    void handleFile(event.dataTransfer.files?.[0]);
  };

  const close = () => {
    if (busy) return;
    setError(null);
    setDragOver(false);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title="Import a setup"
      subtitle="Open an iRacing setup file, a Stintcraft garage packet or a backup. Everything stays in this browser."
    >
      <input
        ref={inputRef}
        type="file"
        accept=".sto,.json,.pitwall,.stintcraft,application/octet-stream,application/json"
        className="sr-only"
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
        disabled={busy}
      >
        <span className="dropzone-icon">
          {busy ? <LoaderCircle size={26} className="spin" /> : dragOver ? <FileUp size={26} /> : <Upload size={26} />}
        </span>
        <strong>{busy ? 'Reading the setup…' : dragOver ? 'Drop the file here' : 'Drop a setup here, or click to choose'}</strong>
        <span className="dropzone-sub">iRacing .sto (v3), Stintcraft .stintcraft packet or .json backup</span>
      </button>

      {error && (
        <div className="import-error" role="alert">
          {error}
        </div>
      )}

      <div className="import-notes">
        <div className="import-note">
          <span className="import-note-tag">.STO</span>
          <div>
            <strong>iRacing setup file</strong>
            <p>Decodes values, baseline notes and every raw file field so the setup can be edited and exported again.</p>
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
