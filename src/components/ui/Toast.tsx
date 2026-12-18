import React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

export type ToastVariant = 'info' | 'success' | 'error';

export interface ToastProps {
  variant?: ToastVariant;
  message: string;
  onDismiss?: () => void;
}

const STYLES: Record<ToastVariant, string> = {
  info: 'bg-surface-elevated border-hairline text-ink',
  success: 'bg-surface-elevated border-status-success/40 text-status-success-text',
  error: 'bg-surface-elevated border-status-error/40 text-status-error-text',
};

export const Toast: React.FC<ToastProps> = ({ variant = 'info', message, onDismiss }) => {
  const Icon = variant === 'success' ? CheckCircle2 : variant === 'error' ? AlertCircle : Info;

  return (
    <div
      role={variant === 'error' ? 'alert' : 'status'}
      aria-live={variant === 'error' ? 'assertive' : 'polite'}
      className={`flex items-center gap-3 px-4 py-3 rounded-xl border shadow-hover text-xs sm:text-sm font-medium ${STYLES[variant]}`}
    >
      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span className="flex-1 text-left">{message}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="p-1 rounded-md text-ink-secondary hover:text-ink transition-colors cursor-pointer"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
};
