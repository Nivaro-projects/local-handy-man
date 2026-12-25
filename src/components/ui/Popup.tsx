import React, { useEffect, useId, useRef } from 'react';

interface PopupProps {
  open: boolean;
  onClose: () => void;
  title: string;
  text?: React.ReactNode;
  /** A question with two answers is small. A form gets more room. */
  size?: 'small' | 'form';
  children: React.ReactNode;
}

/**
 * Popup on the browser's own dialog, which keeps the keyboard inside, closes on Escape
 * and gives the focus back to the button that opened it.
 */
export const Popup: React.FC<PopupProps> = ({ open, onClose, title, text, size = 'small', children }) => {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    dialog.showModal();
    return () => dialog.close();
  }, [open]);

  if (!open) return null;
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className={`nv-popup nv-site ${size === 'form' ? 'nv-popup-form' : ''}`}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="nv-popup-body">
        <h2 id={titleId} className="text-2xl font-semibold leading-tight">{title}</h2>
        {text && <p className="mt-2 text-lg text-ink-secondary leading-snug">{text}</p>}
        {size === 'form' && children}
      </div>
      {size === 'small' && <div className="nv-popup-answers">{children}</div>}
    </dialog>
  );
};
