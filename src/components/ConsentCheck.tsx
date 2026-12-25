import React from 'react';

interface ConsentCheckProps {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  /** What the person agrees to. Never tick the box for them: Indian consumer rules do not allow it. */
  children: React.ReactNode;
}

export const ConsentCheck: React.FC<ConsentCheckProps> = ({ id, checked, onChange, disabled, children }) => (
  <div className="flex items-start gap-3">
    <input
      id={id}
      type="checkbox"
      required
      checked={checked}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
      className="mt-0.5 w-6 h-6 shrink-0 accent-[var(--color-ink)] cursor-pointer"
    />
    <label htmlFor={id} className="text-base text-ink-secondary leading-snug cursor-pointer">{children}</label>
  </div>
);

/** Opens in a new tab so a half-filled form is not lost. */
export const PolicyLink: React.FC<{ to: '/terms' | '/privacy'; children: React.ReactNode }> = ({ to, children }) => (
  <a href={to} target="_blank" rel="noopener" className="text-ink underline underline-offset-2">{children}</a>
);
