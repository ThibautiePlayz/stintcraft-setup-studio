import { Plus, ShieldCheck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { ACTIVE_CAR_CATALOG, TRACKS } from '../data/cars';
import { isLmu } from '../lib/game';
import { Modal } from './Modal';

function buildCarGroups() {
  return [...new Set(Object.values(ACTIVE_CAR_CATALOG).map((car) => car.carClass))]
    .sort((a, b) => a.localeCompare(b))
    .map((carClass) => ({
      carClass,
      cars: Object.entries(ACTIVE_CAR_CATALOG)
        .filter(([, car]) => car.carClass === carClass)
        .sort((a, b) => a[1].name.localeCompare(b[1].name)),
    }));
}

export function CreateSetupModal({
  open,
  onClose,
  onCreate,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (carId: string, track: string) => void;
}) {
  const carGroups = useMemo(() => buildCarGroups(), []);
  const trackOptions = useMemo(() => [...TRACKS].sort((a, b) => a.localeCompare(b)), []);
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
    <Modal
      open={open}
      onClose={close}
      title="Create a setup"
      subtitle={
        isLmu()
          ? 'Pick the car and track. You get a full .svm baseline setup that you can tune from scratch.'
          : 'Pick the car and the track. You get a full baseline setup that you can tune from scratch.'
      }
    >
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
      <div className="create-note">
        <ShieldCheck size={15} />
        <span>
          The new setup starts from a real baseline file for the class. Built-in series and BoP limits apply
          to every setup.
        </span>
      </div>
      <div className="dialog-foot">
        <span className="dialog-foot-note">You can change the car, track and notes later.</span>
        <div className="dialog-foot-actions">
          <button type="button" className="btn btn-ghost" onClick={close}>
            Cancel
          </button>
          <button type="button" className="btn btn-accent" onClick={submit} disabled={!carId || !track}>
            <Plus size={15} />
            Create setup
          </button>
        </div>
      </div>
    </Modal>
  );
}
