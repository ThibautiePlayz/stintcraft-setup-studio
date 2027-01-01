import { Copy, Trash2, TriangleAlert } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { TRACKS, isKnownTrack, resolveTrack } from '../data/cars';
import { inferDownforce } from '../lib/brief';
import type { SavedSetup } from '../types';
import { Modal } from './Modal';

interface MetaDraft {
  name: string;
  carName: string;
  carClass: string;
  track: string;
  notes: string;
  tags: string;
}

export function SetupDetailsModal({
  open,
  setup,
  canDelete,
  onClose,
  onSave,
  onDuplicate,
  onDelete,
}: {
  open: boolean;
  setup: SavedSetup;
  canDelete: boolean;
  onClose: () => void;
  onSave: (patch: { name: string; carName: string; carClass: string; track: string; notes: string; tags: string[] }) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const tagsText = setup.tags.join(', ');
  const trackOptions = [...TRACKS].sort((a, b) => a.localeCompare(b));
  const normalizedTrack = resolveTrack(setup.track) ?? setup.track;
  const [draft, setDraft] = useState<MetaDraft>({
    name: setup.name,
    carName: setup.carName,
    carClass: setup.carClass,
    track: normalizedTrack,
    notes: setup.notes,
    tags: tagsText,
  });

  useEffect(() => {
    if (!open) return;
    setDraft({
      name: setup.name,
      carName: setup.carName,
      carClass: setup.carClass,
      track: normalizedTrack,
      notes: setup.notes,
      tags: tagsText,
    });
  }, [open, setup.id, setup.name, setup.carName, setup.carClass, normalizedTrack, setup.notes, tagsText]);

  const setField = (key: keyof MetaDraft, value: string) => {
    setDraft((previous) => ({ ...previous, [key]: value }));
  };

  const trackKnown = isKnownTrack(draft.track);
  const detectedDownforce = inferDownforce(draft.track);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const tags = draft.tags
      .split(',')
      .map((tag) => tag.trim())
      .filter(Boolean);
    onSave({
      name: draft.name,
      carName: draft.carName,
      carClass: draft.carClass,
      track: draft.track,
      notes: draft.notes,
      tags,
    });
    onClose();
  };

  const sourceLabel =
    setup.source.kind === 'sample'
      ? 'Sample setup'
      : setup.source.kind === 'sto'
        ? 'Imported iRacing file'
        : setup.source.kind === 'svm'
          ? 'Imported Le Mans Ultimate file'
          : 'Stintcraft backup';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Setup details"
      subtitle="Names and notes help you stay organised. Pick a track from the list so the track settings update."
      size="lg"
    >
      <form className="details-form" onSubmit={submit}>
        <label className="field">
          <span>Setup name</span>
          <input
            value={draft.name}
            onChange={(event) => setField('name', event.target.value)}
            placeholder="e.g. Spa qualifying trim"
            maxLength={80}
            required
          />
        </label>
        <div className="field-row">
          <label className="field">
            <span>Car</span>
            <input
              value={draft.carName}
              onChange={(event) => setField('carName', event.target.value)}
              maxLength={80}
              required
            />
          </label>
          <label className="field field-narrow">
            <span>Class</span>
            <input
              value={draft.carClass}
              onChange={(event) => setField('carClass', event.target.value)}
              placeholder="GT3"
              maxLength={20}
              required
            />
          </label>
        </div>
        <label className="field">
          <span>Track</span>
          <select value={draft.track} onChange={(event) => setField('track', event.target.value)} required>
            {!trackKnown && (
              <option value={draft.track}>{draft.track ? `${draft.track} (not recognized)` : 'Choose a track'}</option>
            )}
            {trackOptions.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          {trackKnown ? (
            <small>
              General settings for this track: {detectedDownforce.label} downforce needed. Auto mode in the session
              brief uses this.
            </small>
          ) : (
            <div className="solver-note is-warn" role="status">
              <TriangleAlert size={14} />
              <span>
                Stintcraft does not know this track. Choose a track from the list so it can detect which general
                settings are needed.
              </span>
            </div>
          )}
        </label>
        <label className="field">
          <span>Tags</span>
          <input
            value={draft.tags}
            onChange={(event) => setField('tags', event.target.value)}
            placeholder="qualifying, spa, low downforce"
            maxLength={160}
          />
          <small>Separate tags with commas. Use them to search and filter your garage.</small>
        </label>
        <label className="field">
          <span>Setup notes</span>
          <textarea
            value={draft.notes}
            onChange={(event) => setField('notes', event.target.value)}
            rows={6}
            placeholder="Notes from the setup file, or your own test notes."
          />
          <small>{draft.notes.length.toLocaleString()} characters · included when you export the setup</small>
        </label>

        <div className="details-source">
          <div>
            <span className="eyebrow">Source</span>
            <strong>{sourceLabel}</strong>
            <p>
              {[
                setup.source.fileName,
                setup.source.credit,
                setup.svmMeta
                  ? setup.svmMeta.vehicleClass
                  : setup.stoMeta
                    ? `${setup.stoMeta.carPath} · content v${setup.stoMeta.contentVersion}`
                    : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          <div>
            <span className="eyebrow">Baseline</span>
            <strong>{setup.reference.label}</strong>
            <p>Used for the balance forecast and change list.</p>
          </div>
        </div>

        <div className="details-actions">
          <div className="details-actions-left">
            <button type="button" className="btn btn-ghost btn-sm" onClick={onDuplicate}>
              <Copy size={14} />
              Duplicate
            </button>
            <button
              type="button" className="btn btn-danger-ghost btn-sm"
              onClick={() => {
                if (!canDelete) return;
                onDelete();
                onClose();
              }}
              disabled={!canDelete}
              title={canDelete ? 'Delete this setup' : 'Keep at least one setup in the garage'}
            >
              <Trash2 size={14} />
              Delete
            </button>
          </div>
          <div className="details-actions-right">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-accent">
              Save details
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}