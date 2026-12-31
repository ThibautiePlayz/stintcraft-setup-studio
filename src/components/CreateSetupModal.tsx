import { Plus, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { ACTIVE_CAR_CATALOG, TRACKS } from '../data/cars';
import { Modal } from './Modal';

const carGroups = [...new Set(Object.values(ACTIVE_CAR_CATALOG).map((car) => car.carClass))]
  .sort((a, b) => a.localeCompare(b))
  .map((carClass) => ({
    carClass,
    cars: Object.entries(ACTIVE_CAR_CATALOG)
      .filter(([, car]) => car.carClass === carClass)
      .sort((a, b) => a[1].name.localeCompare(b[1].name)),
  }));

const trackOptions = [...TRACKS].sort((a, b) => a.localeCompare(b));

export function CreateSetupModal({
  open,
  onClose,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (carId: string, track: string) => void;
}) {
  const [carId, setCarId] = useState(carGroups[0]?.cars[0]?.[0] ?? '');
  const [track, setTrack] = useState(trackOptions[0] ?? '');

  const close = () => {
    onClose();
  };

  const submit = () => {
    if (!carId || !track) return;
    onCreate(carId, track);
    onClose();
  };

  return (
    <Modal open={open} onClose={close} title="Create a setup" subtitle="Pick the car and the track. You get a full baseline setup that you can tune from scratch.">
      <label className="field">
        <span>Car</span>
        <select value={carId} onChange={(e) => setCarId(e.target.value)}>
          {carGroups.map((group) => (
            <optgroup key={group.carClass} label={group.carClass}>
              {group.cars.map(([id, car]) => (
                <option key={id} value={id}>
                  {car.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Track</span>
        <select value={track} onChange={(e) => setTrack(e.target.value)}>
          {trackOptions.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <div className="import-privacy">
        <ShieldCheck size={16} />
        <span>The setup is created in this browser. Nothing is uploaded.</span>
      </div>
      <div className="modal-actions">
        <button type="button" className="btn btn-ghost btn-sm" onClick={close}>
          Cancel
        </button>
        <button type="button" className="btn btn-lime btn-sm" onClick={submit} disabled={!carId || !track}>
          <Plus size={14} />
          Create setup
        </button>
      </div>
    </Modal>
  );
}
