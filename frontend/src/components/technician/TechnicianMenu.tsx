import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Camera, CircleCheck, CircleMinus, CirclePause, Clock, Monitor, Moon, Sun } from 'lucide-react';
import type { TechnicianRecord, TechnicianStatus } from '../../types';
import { accountService, type AccountProfile, type TechnicianPhoto } from '../../services/accountService';
import { useTheme } from '../../context/ThemeContext';
import { navigateTo } from '../../lib/navigate';
import { AccountSettings, SettingsRow } from '../account/AccountSettings';
import { AuthNote } from '../auth/AuthFields';
import { Avatar } from '../ui/Avatar';
import { HomeLogo } from '../ui/HomeLogo';
import { Popup } from '../ui/Popup';
import { PhotoEditor } from './PhotoEditor';

interface TechnicianMenuProps {
  open: boolean;
  tech: TechnicianRecord;
  onClose: () => void;
  onSaved: (profile: AccountProfile) => void;
  /** Turns duty on or off. Rejects when it was not saved. */
  onDuty: () => Promise<void>;
  onLogout: () => void;
}

const THEMES = [
  { id: 'light', label: 'Light', Icon: Sun },
  { id: 'system', label: 'Phone setting', Icon: Monitor },
  { id: 'dark', label: 'Dark', Icon: Moon },
] as const;

const STATUS: Record<TechnicianStatus, { badge: string; Icon: typeof Clock; text: string; action: string }> = {
  'Pending Approval': { badge: 'Under review', Icon: Clock, text: 'We received your details. The result shows here when the review is complete.', action: 'View submitted details' },
  Approved: { badge: 'Approved', Icon: CircleCheck, text: 'Your profile is approved. You can receive matching jobs.', action: 'View jobs' },
  Blocked: { badge: 'Blocked', Icon: CirclePause, text: 'Your account can’t receive jobs right now. Contact Nivaro support for help.', action: 'Contact support' },
  Rejected: { badge: 'Not approved', Icon: CircleMinus, text: 'We could not approve your account.', action: 'Contact support' },
};
const TRADE: Record<string, string> = { 'Electrical Repairs': 'Electrician', 'Plumbing Repairs': 'Plumber' };
const PHOTO_NOTE: Partial<Record<TechnicianPhoto['state'], string>> = {
  waiting: 'Nivaro is checking your new photo. Customers cannot see it yet.',
  refused: 'Your new photo was not accepted. Add a clear photo of your face.',
};

/** The account page behind the three-bar button. */
export const TechnicianMenu: React.FC<TechnicianMenuProps> = ({ open, tech, onClose, onSaved, onDuty, onLogout }) => {
  const ref = useRef<HTMLDialogElement>(null);
  const details = useRef<HTMLHeadingElement>(null);
  const { theme, setTheme } = useTheme();
  const [photo, setPhoto] = useState<TechnicianPhoto | null>(null);
  const [popup, setPopup] = useState<'photo' | 'remove' | 'theme' | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [dutyError, setDutyError] = useState('');

  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let left = false;
    setNote(null);
    setDutyError('');
    accountService.loadPhoto()
      .then((p) => { if (!left) setPhoto(p); })
      .catch(() => { if (!left) setNote({ tone: 'error', text: 'Your photo could not be loaded. Close this page and open it again.' }); });
    return () => { left = true; };
  }, [open, tech.id]);

  if (!open) return null;

  const status = STATUS[tech.status];
  const approved = tech.status === 'Approved';
  const trade = TRADE[tech.serviceCategory] ?? tech.serviceCategory;
  const canAddPhoto = approved || tech.status === 'Pending Approval';
  const hasPhoto = Boolean(photo && photo.state !== 'none' && photo.url);
  const act = () => {
    if (approved) onClose();
    else if (tech.status === 'Pending Approval') details.current?.scrollIntoView({ block: 'start' });
    else navigateTo('/contact');
  };
  const remove = async () => {
    setBusy(true);
    try {
      setPhoto(await accountService.removePhoto());
      setNote({ tone: 'ok', text: 'Photo removed.' });
    } catch {
      setNote({ tone: 'error', text: 'Your photo was not removed. Try again.' });
    } finally {
      setBusy(false);
      setPopup(null);
    }
  };
  const duty = async () => {
    setBusy(true);
    setDutyError('');
    try {
      await onDuty();
    } catch {
      setDutyError('That was not saved. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const heading = 'mt-8 mb-2.5 text-[21px] font-semibold';
  const photoNote = photo && PHOTO_NOTE[photo.state];

  return (
    <dialog
      ref={ref}
      aria-label="Your account"
      className="nv-sheet nv-site"
      onCancel={(e) => {
        // A popup opened from inside the page closes on its own and must not take the page with it.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onClose();
      }}
    >
      <header className="sticky top-0 z-10 flex items-center gap-2 h-[68px] px-2.5 lg:px-7 bg-surface-elevated border-b border-hairline">
        <button type="button" onClick={onClose} aria-label="Back" className="w-11 h-11 shrink-0 rounded-full grid place-items-center cursor-pointer hover:bg-surface-subtle">
          <ArrowLeft className="w-6 h-6" aria-hidden="true" />
        </button>
        <span className="hidden lg:block mr-2"><HomeLogo icon className="h-11 px-1 rounded-xl" imgClassName="h-9" /></span>
        <h2 className="text-[21px] font-semibold">Your account</h2>
      </header>

      <div className="max-w-[1120px] mx-auto px-[18px] lg:px-9 pt-6 lg:pt-9 pb-12 lg:grid lg:grid-cols-[400px_1fr] lg:gap-16 lg:items-start">
        <div>
          <div className="flex items-center gap-[18px]">
            <Avatar name={tech.fullName} url={photo?.url} className="w-[100px] h-[100px] lg:w-28 lg:h-28 text-4xl" />
            <div className="min-w-0">
              <h3 className="text-[25px] font-semibold leading-tight break-words">{tech.fullName}</h3>
              <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-surface-subtle py-1 pl-2 pr-3 text-base font-semibold">
                <status.Icon className="w-[18px] h-[18px]" aria-hidden="true" />{status.badge}
              </p>
              <p className="mt-1.5 text-lg text-ink-secondary leading-snug break-words">{tech.displayId || tech.id}<br />{trade}, {tech.neighborhood}</p>
            </div>
          </div>
          {(canAddPhoto || hasPhoto) && (
            <button
              type="button"
              onClick={() => { setNote(null); setPopup(canAddPhoto ? 'photo' : 'remove'); }}
              className="mt-3.5 w-full min-h-[50px] rounded-full border border-hairline hover:border-ink text-lg font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {canAddPhoto && <Camera className="w-5 h-5" aria-hidden="true" />}
              {!canAddPhoto ? 'Remove photo' : hasPhoto ? 'Edit photo' : 'Add photo'}
            </button>
          )}
          {photoNote && canAddPhoto && <p role="status" className="mt-3 text-base text-ink-secondary leading-snug">{photoNote}</p>}
          {note && <AuthNote tone={note.tone} className="mt-3">{note.text}</AuthNote>}

          <section className="mt-[22px] p-5 rounded-3xl bg-surface-subtle">
            <h3 className="flex items-center gap-2 text-[21px] font-semibold"><status.Icon className="w-6 h-6" aria-hidden="true" />{status.badge}</h3>
            <p className="mt-2 mb-4 text-lg leading-snug">
              {status.text}{tech.status === 'Rejected' && tech.rejectedReason && ` Reason: ${tech.rejectedReason}`}
            </p>
            <button type="button" onClick={act} className="nv-push min-h-[50px] px-6 rounded-full bg-primary hover:bg-primary-hover text-on-primary text-lg font-semibold cursor-pointer">{status.action}</button>
          </section>
        </div>

        <div>
          <h3 ref={details} className={`${heading} lg:mt-0 scroll-mt-20`}>Profile details</h3>
          <AccountSettings
            scope="technician"
            onSaved={onSaved}
            layout={{
              details: (
                <>
                  <SettingsRow label="Trade" value={trade} />
                  <SettingsRow label="Service area" value={tech.neighborhood} />
                </>
              ),
              middle: (
                <>
                  <h3 className={heading}>Verification</h3>
                  <ul className="border-t border-hairline">
                    <SettingsRow label="Phone number" value="Confirmed" />
                    <SettingsRow label="Identity check" value={approved ? 'Done' : tech.status === 'Pending Approval' ? 'Nivaro is checking' : status.badge} />
                  </ul>
                  <h3 className={heading}>Availability</h3>
                  <ul className="border-t border-hairline">
                    <SettingsRow
                      label="On duty"
                      value={!approved ? 'Starts after approval' : tech.availability === 'Available' ? 'On' : 'Off'}
                      action={approved ? (tech.availability === 'Available' ? 'Turn off' : 'Turn on') : undefined}
                      onClick={approved && !busy ? () => void duty() : undefined}
                    />
                  </ul>
                  {dutyError && <AuthNote tone="error" className="mt-3">{dutyError}</AuthNote>}
                  <h3 className={heading}>Account and security</h3>
                </>
              ),
              end: (
                <>
                  <SettingsRow label="Appearance" value={THEMES.find((t) => t.id === theme)?.label ?? ''} action="Change" onClick={() => setPopup('theme')} />
                  <SettingsRow label="Support" value="Contact us" action="Open" onClick={() => navigateTo('/contact')} />
                  <SettingsRow label="Website" value="Nivaro home page" action="Open" onClick={() => navigateTo('/')} />
                  <SettingsRow label="Log out" value={tech.fullName} action="Log out" onClick={() => { onClose(); onLogout(); }} />
                </>
              ),
            }}
          />
        </div>
      </div>

      {popup === 'photo' && (
        <PhotoEditor
          name={tech.fullName}
          photo={photo}
          onClose={() => setPopup((p) => (p === 'photo' ? null : p))}
          onSaved={(p) => { setPhoto(p); setNote({ tone: 'ok', text: 'Photo saved.' }); }}
          onRemove={() => setPopup('remove')}
        />
      )}
      <Popup open={popup === 'remove'} onClose={() => !busy && setPopup(null)} title="Remove your profile photo?" text="Customers and staff will see your initials instead.">
        <button type="button" className="font-semibold" disabled={busy} onClick={() => setPopup(null)}>Keep photo</button>
        <button type="button" disabled={busy} onClick={() => void remove()}>{busy ? 'Removing photo' : 'Remove photo'}</button>
      </Popup>
      <Popup open={popup === 'theme'} onClose={() => setPopup(null)} title="Appearance" size="form">
        <div role="radiogroup" aria-label="Appearance" className="mt-5 grid grid-cols-3 gap-2">
          {THEMES.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={theme === id}
              onClick={() => setTheme(id)}
              className={`min-h-[72px] rounded-2xl border text-base font-medium flex flex-col items-center justify-center gap-1.5 cursor-pointer ${theme === id ? 'border-ink ring-1 ring-ink' : 'border-hairline text-ink-secondary hover:text-ink'}`}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => setPopup(null)} className="mt-4 w-full h-[52px] rounded-full border border-hairline text-lg font-medium cursor-pointer hover:bg-surface-subtle">Close</button>
      </Popup>
    </dialog>
  );
};
