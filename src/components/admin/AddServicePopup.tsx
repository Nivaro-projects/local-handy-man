import React, { useEffect, useState } from 'react';
import { addService } from '../../services/serviceCatalog';
import { AuthNote, OutlineField } from '../auth/AuthFields';
import { Popup } from '../ui/Popup';
import { primaryButton } from './parts';

/** The "+" beside the services. Saves to the database, which every screen reads. */
export const AddServicePopup: React.FC<{ open: boolean; onClose: () => void; onAdded: (name: string) => void }> = ({
  open, onClose, onAdded,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (open) {
      setName('');
      setDescription('');
      setError('');
    }
  }, [open]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim().replace(/\s+/g, ' ');
    if (clean.length < 3) return setError('Enter a service name of at least 3 letters.');
    setSaving(true);
    setError('');
    try {
      await addService(clean, description.trim());
      onAdded(clean);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Popup
      open={open}
      onClose={onClose}
      title="Add a service"
      text="Customers can book it and technicians can join for it as soon as you save. Have a technician ready first, or nobody will see the bookings."
      size="form"
    >
      <form onSubmit={save} className="mt-6 space-y-5" noValidate>
        <div>
          <label htmlFor="service-name" className="nv-label">Service name</label>
          <OutlineField>
            <input id="service-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Carpentry" autoFocus />
          </OutlineField>
        </div>
        <div>
          <label htmlFor="service-note" className="nv-label">What it covers (optional)</label>
          <OutlineField>
            <input id="service-note" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={160} placeholder="Doors, hinges, shelves and locks" />
          </OutlineField>
        </div>
        {error && <AuthNote tone="error">{error}</AuthNote>}
        <button type="submit" disabled={saving} className={`${primaryButton} w-full`}>{saving ? 'Saving' : 'Add service'}</button>
        <button type="button" onClick={onClose} className="w-full min-h-[44px] text-base font-medium cursor-pointer">Cancel</button>
      </form>
    </Popup>
  );
};
