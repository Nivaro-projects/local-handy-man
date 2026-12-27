import React, { useEffect, useRef } from 'react';
import { Monitor, Moon, Sun, X } from 'lucide-react';
import type { TechnicianRecord } from '../../types';
import type { AccountProfile } from '../../services/accountService';
import { useTheme } from '../../context/ThemeContext';
import { navigateTo } from '../../lib/navigate';
import { AccountSettings } from '../account/AccountSettings';

interface TechnicianMenuProps {
  open: boolean;
  tech: TechnicianRecord;
  onClose: () => void;
  onSaved: (profile: AccountProfile) => void;
  onLogout: () => void;
}

const THEMES = [
  { id: 'light', label: 'Light', Icon: Sun },
  { id: 'system', label: 'Phone setting', Icon: Monitor },
  { id: 'dark', label: 'Dark', Icon: Moon },
] as const;

/** The account centre behind the three-bar button. */
export const TechnicianMenu: React.FC<TechnicianMenuProps> = ({ open, tech, onClose, onSaved, onLogout }) => {
  const ref = useRef<HTMLDialogElement>(null);
  const { theme, setTheme } = useTheme();

  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [open]);

  if (!open) return null;
  const linkRow = 'w-full min-h-[60px] px-1 flex items-center text-left text-lg font-medium border-b border-hairline cursor-pointer hover:bg-surface-subtle';
  return (
    <dialog
      ref={ref}
      aria-label="Account menu"
      className="nv-sheet nv-site"
      onCancel={(e) => {
        // A popup opened from inside the menu closes on its own and must not take the menu with it.
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="min-h-full px-5 sm:px-7 pt-5 pb-10">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 pt-1.5">
            <h2 className="text-[28px] font-semibold leading-tight break-words">{tech.fullName}</h2>
            <p className="mt-1 text-base text-ink-secondary">{tech.serviceCategory}, ID {tech.displayId || tech.id}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close menu" className="w-11 h-11 -mr-2 shrink-0 rounded-full grid place-items-center cursor-pointer hover:bg-surface-subtle">
            <X className="w-6 h-6" aria-hidden="true" />
          </button>
        </div>

        <h3 className="mt-8 mb-3 text-xl font-semibold">Your details</h3>
        <AccountSettings scope="technician" onSaved={onSaved} />

        <h3 className="mt-9 mb-3 text-xl font-semibold" id="tech-theme">Appearance</h3>
        <div role="radiogroup" aria-labelledby="tech-theme" className="grid grid-cols-3 gap-2">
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

        <div className="mt-9 border-t border-hairline">
          <button type="button" className={linkRow} onClick={() => navigateTo('/')}>Go to the Nivaro website</button>
          <button type="button" className={linkRow} onClick={() => { onClose(); onLogout(); }}>Log out</button>
        </div>
      </div>
    </dialog>
  );
};
