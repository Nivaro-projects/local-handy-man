import React, { forwardRef, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { playSound } from '../../lib/uiSound';
import { newPasswordProblem, newPasswordProgress } from '../../lib/newPassword';

interface OutlineFieldProps {
  children: React.ReactNode;
  /** 0 to 1. The outline fills this far around the field. Leave out to draw it fully on focus. */
  progress?: number;
  className?: string;
}

/** Pill field. Its own outline is the meter, so no coloured bars or rules are needed under it. */
export const OutlineField: React.FC<OutlineFieldProps> = ({ children, progress, className = '' }) => {
  const last = useRef(progress ?? 0);
  useEffect(() => {
    if (progress === undefined) return;
    if (progress >= 1 && last.current < 1) playSound('done');
    last.current = progress;
  }, [progress]);

  return (
    <div className={`nv-field ${progress === undefined ? 'nv-field-focus' : ''} ${className}`}>
      {children}
      <svg className="nv-field-outline" aria-hidden="true" focusable="false">
        <rect
          pathLength={100}
          style={
            progress === undefined
              ? undefined
              : { strokeDashoffset: 100 - Math.min(1, progress) * 100, opacity: progress > 0 ? 1 : 0 }
          }
        />
      </svg>
    </div>
  );
};

interface SecretFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  shown: boolean;
  onShownChange: (shown: boolean) => void;
  autoComplete: 'current-password' | 'new-password';
  placeholder?: string;
  toggleId?: string;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  autoFocus?: boolean;
}

/** An open password closes again after this long without typing. */
const AUTO_HIDE_MS = 8000;
const MORPH_MS = 520;

/**
 * Password field. The real input stays underneath, so password managers and screen readers work as usual.
 * On top sit evenly spaced cells whose dots turn into letters, and frosted glass covers them
 * whenever the field is left alone.
 */
export const SecretField: React.FC<SecretFieldProps> = ({
  id, label, value, onChange, shown, onShownChange, autoComplete, placeholder, toggleId, disabled, invalid, describedBy, autoFocus,
}) => {
  const isNew = autoComplete === 'new-password';
  const inputRef = useRef<HTMLInputElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const cellsRef = useRef<HTMLSpanElement>(null);
  const caret = useRef<[number, number] | null>(null);
  const [focused, setFocused] = useState(false);
  // Letters exist in the page only while they are visible or fading out.
  const [letters, setLetters] = useState(shown);
  const [morphing, setMorphing] = useState(false);

  const setShown = (next: boolean) => {
    if (next === shown) return;
    const el = inputRef.current;
    caret.current = el && document.activeElement === el ? [el.selectionStart ?? 0, el.selectionEnd ?? 0] : null;
    if (value) playSound(next ? 'reveal' : 'hide');
    onShownChange(next);
  };
  const setShownRef = useRef(setShown);
  useEffect(() => {
    setShownRef.current = setShown;
  });

  // Changing the input type moves the caret in some browsers. Put it back.
  useLayoutEffect(() => {
    if (caret.current) inputRef.current?.setSelectionRange(...caret.current);
    caret.current = null;
  }, [shown]);

  const wasShown = useRef(shown);
  useLayoutEffect(() => {
    if (wasShown.current === shown) return;
    wasShown.current = shown;
    if (shown) setLetters(true);
    setMorphing(true);
    const t = window.setTimeout(() => {
      setMorphing(false);
      if (!shown) setLetters(false);
    }, MORPH_MS);
    return () => window.clearTimeout(t);
  }, [shown]);

  useEffect(() => {
    if (!shown) return;
    const hide = () => setShownRef.current(false);
    const onVisibility = () => document.hidden && hide();
    const t = window.setTimeout(hide, AUTO_HIDE_MS);
    window.addEventListener('blur', hide);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('blur', hide);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [shown, value]);

  const syncScroll = () => {
    if (cellsRef.current && inputRef.current) {
      cellsRef.current.style.transform = `translateX(${-inputRef.current.scrollLeft}px)`;
    }
  };
  useLayoutEffect(syncScroll);

  const problem = isNew ? newPasswordProblem(value) : null;
  // Cells only line up with plain letters. Anything else falls back to the browser's own drawing.
  const plain = /^[\x20-\x7e]*$/.test(value);
  const hintId = `${id}-hint`;

  return (
    <div>
      <label htmlFor={id} className="nv-label">{label}</label>
      <OutlineField progress={isNew ? newPasswordProgress(value) : undefined}>
        <div
          className="nv-secret"
          data-shown={shown || undefined}
          data-morphing={morphing || undefined}
          data-plain={plain || undefined}
          data-covered={(!!value && !focused && !shown) || undefined}
        >
          <input
            ref={inputRef}
            id={id}
            type={shown ? 'text' : 'password'}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={(e) => {
              setFocused(false);
              if (e.relatedTarget !== toggleRef.current) setShown(false);
            }}
            onScroll={syncScroll}
            onSelect={syncScroll}
            placeholder={placeholder}
            autoComplete={autoComplete}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoFocus={autoFocus}
            required
            disabled={disabled}
            aria-invalid={invalid || undefined}
            aria-describedby={[isNew && hintId, describedBy].filter(Boolean).join(' ') || undefined}
          />
          <span className="nv-cells" aria-hidden="true">
            <span ref={cellsRef} className="nv-cells-track">
              {plain &&
                value.split('').map((ch, i) => (
                  <span key={i} className="nv-cell" style={{ '--i': Math.min(i, 16) } as React.CSSProperties}>
                    <i className="nv-dot" />
                    {letters && <b className="nv-char">{ch}</b>}
                  </span>
                ))}
            </span>
          </span>
          <span className="nv-glass" aria-hidden="true" />
        </div>
        <button
          ref={toggleRef}
          type="button"
          id={toggleId}
          // Keep the keyboard open and the caret in place.
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => setShown(!shown)}
          disabled={disabled}
          aria-label={shown ? 'Hide password' : 'Show password'}
          aria-pressed={shown}
          className="nv-eye"
        >
          <Eye className="w-5 h-5" data-on={!shown || undefined} aria-hidden="true" />
          <EyeOff className="w-5 h-5" data-on={shown || undefined} aria-hidden="true" />
        </button>
      </OutlineField>
      {isNew && (
        <p id={hintId} aria-live="polite" className="nv-hint">
          {!value ? 'At least 8 characters, with a letter and a number.' : problem ?? 'Good to go. A longer one is safer.'}
        </p>
      )}
    </div>
  );
};

interface CodeFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  autoFocus?: boolean;
}

/** The 6-digit SMS code. One real input, with six dots that turn into digits as they arrive. */
export const CodeField = forwardRef<HTMLInputElement, CodeFieldProps>(
  ({ id, value, onChange, disabled, invalid, describedBy, autoFocus }, ref) => (
    <OutlineField progress={value.length / 6}>
      <div className="nv-code">
        <input
          ref={ref}
          id={id}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="one-time-code"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
          maxLength={6}
          autoFocus={autoFocus}
          required
          disabled={disabled}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
        />
        <span className="nv-code-cells" aria-hidden="true">
          {Array.from({ length: 6 }, (_, i) => (
            <span key={i} className="nv-cell" data-filled={i < value.length || undefined} data-next={i === value.length || undefined}>
              <i className="nv-dot" />
              {value[i] && <b className="nv-char">{value[i]}</b>}
            </span>
          ))}
        </span>
      </div>
    </OutlineField>
  )
);
CodeField.displayName = 'CodeField';

/** A calm line of text for errors and confirmations. One small nudge, no colour, no box. */
export const AuthNote: React.FC<{ tone: 'error' | 'ok'; id?: string; className?: string; children: React.ReactNode }> = ({ tone, id, className = '', children }) => {
  const text = typeof children === 'string' ? children : undefined;
  useEffect(() => {
    if (tone === 'error') playSound('error');
  }, [tone, text]);
  return (
    <div
      key={text}
      id={id}
      role={tone === 'error' ? 'alert' : 'status'}
      className={`nv-note ${tone === 'error' ? 'nv-note-error' : ''} ${className}`}
    >
      {children}
    </div>
  );
};
