import React, { useState, useEffect } from 'react';
import { useCart } from '../context/CartContext';

/** noCartBar: this page has no "View cart" bar above a dock, so the note does not need to move up for it. */
export const CookieBanner: React.FC<{ noCartBar?: boolean }> = ({ noCartBar = false }) => {
  const raised = useCart().totalCount > 0 && !noCartBar;
  const [isVisible, setIsVisible] = useState<boolean>(false);

  useEffect(() => {
    try {
      const consent = localStorage.getItem('lh_cookie_consent');
      if (!consent) {
        setIsVisible(true);
      }
    } catch {
      // In case localStorage is blocked by user browser settings
      setIsVisible(true);
    }
  }, []);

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
      className={`fixed ${raised ? 'bottom-[172px] sm:bottom-[182px]' : noCartBar ? 'bottom-[88px] lg:bottom-5' : 'bottom-[88px] sm:bottom-[100px]'} left-3 right-3 mx-auto max-w-2xl z-50 p-4 rounded-3xl bg-surface-elevated text-ink border border-hairline shadow-hover`}
    >
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        
        {/* Banner Content */}
        <div className="flex items-start sm:items-center gap-3.5 text-left w-full sm:w-auto">
          <div>
            <p className="text-sm font-semibold text-ink leading-relaxed">
              We only store your sign-in, your cart and this choice.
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
