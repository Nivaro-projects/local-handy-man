import React from 'react';

export type BadgeVariant = 'neutral' | 'info' | 'success' | 'warning' | 'error';

export interface BadgeProps {
  variant?: BadgeVariant;
  className?: string;
  children: React.ReactNode;
}

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  neutral: 'bg-surface-subtle text-ink border-hairline',
  info: 'bg-cta/10 text-link border-cta/25',
  success: 'bg-status-success/10 text-status-success-text border-status-success/25',
  warning: 'bg-status-warning/10 text-status-warning-text border-status-warning/25',
  error: 'bg-status-error/10 text-status-error-text border-status-error/25',
};

export const Badge: React.FC<BadgeProps> = ({
  variant = 'neutral',
  className = '',
  children,
}) => (
  <span
    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold tracking-wide ${BADGE_CLASSES[variant]} ${className}`}
  >
    {children}
  </span>
);
