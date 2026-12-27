import React, { useEffect, useRef } from 'react';

interface Pop3DProps {
  children: React.ReactNode;
  className?: string;
}

/** How long bold words stay forward after a finger lifts, so a quick tap is still seen. */
const TOUCH_HOLD_MS = 420;

/**
 * Keeps its content flat and still, and brings the part under the finger or cursor forward.
 * Mark each part with .nv-pop-area and the bold words inside it with .nv-pop.
 */
export const Pop3D: React.FC<Pop3DProps> = ({ children, className }) => {
  const current = useRef<Element | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const show = (next: Element | null) => {
    window.clearTimeout(timer.current);
    if (current.current === next) return;
    current.current?.removeAttribute('data-pop');
    next?.setAttribute('data-pop', '');
    current.current = next;
  };

  // A finger stays attached to the element it first touched, so look up what is under it now.
  const follow = (e: React.PointerEvent<HTMLDivElement>) => {
    const area = document.elementFromPoint(e.clientX, e.clientY)?.closest('.nv-pop-area') ?? null;
    show(area && e.currentTarget.contains(area) ? area : null);
  };

  const release = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse') {
      if (e.type === 'pointerleave') show(null);
      return;
    }
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => show(null), TOUCH_HOLD_MS);
  };

  return (
    <div
      className={className}
      onPointerDown={follow}
      onPointerMove={follow}
      onPointerUp={release}
      onPointerLeave={release}
      onPointerCancel={release}
    >
      {children}
    </div>
  );
};

/** A heading whose words come forward one at a time as the finger or cursor passes over them. */
export const PopWords: React.FC<{ text: string }> = ({ text }) => (
  <>
    <span className="sr-only">{text}</span>
    <span aria-hidden="true">
      {text.split(' ').map((word, i) => (
        <React.Fragment key={i}>
          {i > 0 && ' '}
          <span className="nv-pop-area nv-pop nv-pop-word">{word}</span>
        </React.Fragment>
      ))}
    </span>
  </>
);
