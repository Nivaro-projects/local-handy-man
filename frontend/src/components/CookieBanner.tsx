import React, { useState } from 'react';

export const CookieBanner: React.FC = () => {
  // Decided before the first paint: the note sits in the page flow, so showing it later would push the page down.
  const [isVisible, setIsVisible] = useState<boolean>(() => {
    try {
      return !localStorage.getItem('lh_cookie_consent');
    } catch {
      // In case localStorage is blocked by user browser settings
      return true;
    }
  });

  const handleAccept = () => {
    // No non-essential trackers exist; if one is added, read this flag before initialising it.
    try {
      localStorage.setItem('lh_cookie_consent', 'accepted');
    } catch {
      // ignore storage error
    }
    setIsVisible(false);
  };

  if (!isVisible) return null;

  return (
    <aside 
      role="region"
      aria-label="Cookie note"
      className="px-4 py-3 bg-surface-elevated text-ink border-b border-hairline"
    >
      <div className="max-w-2xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
        
        {/* Banner Content */}
        <div className="flex items-start sm:items-center gap-3.5 text-left w-full sm:w-auto">
          <div>
            <p className="text-sm font-semibold text-ink leading-relaxed">
              We only store what keeps you signed in and remembers this choice.
            </p>
            <p className="text-xs text-ink-secondary mt-0.5">
              No advertising or tracking cookies.
            </p>
          </div>
        </div>

        {/* Banner Actions */}
        <div className="flex items-center gap-3 w-full sm:w-auto justify-end shrink-0">
          <a
            href="/cookies"
            className="px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold text-ink-secondary hover:text-ink hover:bg-surface-subtle transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand cursor-pointer"
          >
            Cookie details
          </a>

          <button
            type="button"
            onClick={handleAccept}
            className="px-5 py-2.5 rounded-full bg-primary text-on-primary border border-hairline font-semibold text-xs sm:text-sm hover:bg-primary-hover transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-white cursor-pointer"
          >
            OK
          </button>
        </div>

      </div>
    </aside>
  );
};
