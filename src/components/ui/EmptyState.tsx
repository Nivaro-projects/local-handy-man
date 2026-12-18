import React from 'react';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
}) => (
  <div className="rounded-2xl border border-hairline bg-surface-subtle p-8 text-center flex flex-col items-center">
    {icon && (
      <div className="w-11 h-11 rounded-xl bg-surface border border-hairline flex items-center justify-center text-ink-secondary mb-3">
        {icon}
      </div>
    )}
    <h3 className="text-base font-semibold text-ink">{title}</h3>
    <p className="text-xs sm:text-sm text-ink-secondary mt-1 max-w-md leading-relaxed">
      {description}
    </p>
    {action && <div className="mt-5">{action}</div>}
  </div>
);
