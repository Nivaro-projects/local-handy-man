import React, { useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';

interface TrayProps {
  onClose: () => void;
  title: string;
  text?: string;
  narrow?: boolean;
  /** Stays in view under the scrolling part. Call close() to leave with the animation. */
  footer?: (close: () => void) => React.ReactNode;
  children: React.ReactNode;
}

const LEAVE_MS = 200;

/**
 * A sheet from the bottom on phones and a centred window on larger screens, on the browser's own dialog,
 * which keeps the keyboard inside, closes on Escape and gives the focus back. Render it only while it is open.
 */
export const Tray: React.FC<TrayProps> = ({ onClose, title, text, narrow = false, footer, children }) => {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [leaving, setLeaving] = useState(false);
  const done = useRef(onClose);
  done.current = onClose;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.showModal();
    // Chrome closes the dialog itself on a second Escape.
    const closed = () => {
      if (!dialog.open) done.current();
    };
    dialog.addEventListener('close', closed);
    return () => {
      dialog.removeEventListener('close', closed);
      dialog.close();
    };
  }, []);

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => done.current(), LEAVE_MS);
    return () => window.clearTimeout(timer);
  }, [leaving]);

  const close = () => setLeaving(true);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className={`nv-tray nv-site ${narrow ? 'nv-tray-narrow' : ''} ${leaving ? 'nv-tray-leaving' : ''}`}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onMouseDown={(e) => e.target === e.currentTarget && close()}
    >
      <div className="flex items-start gap-4 px-5 pt-5 sm:px-8 sm:pt-7 pb-3">
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-[26px] sm:text-[32px] font-semibold leading-tight">{title}</h2>
          {text && <p className="mt-0.5 text-base text-ink-secondary">{text}</p>}
        </div>
        <button
          type="button"
          onClick={close}
          aria-label="Close"
          className="relative w-10 h-10 rounded-full bg-surface-subtle before:absolute before:-inset-1 flex items-center justify-center shrink-0 hover:bg-hairline transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 sm:px-8 pb-7">{children}</div>
      {footer?.(close)}
    </dialog>
  );
};
