import React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  surface?: 'default' | 'elevated' | 'subtle';
  interactive?: boolean;
}

const SURFACE_CLASSES = {
  default: 'bg-surface border-hairline',
  elevated: 'bg-surface-elevated border-hairline shadow-subtle',
  subtle: 'bg-surface-subtle border-hairline',
};

export const Card: React.FC<CardProps> = ({
  surface = 'default',
  interactive = false,
  className = '',
  children,
  ...rest
}) => (
  <div
    className={`rounded-2xl border ${SURFACE_CLASSES[surface]} ${
      interactive ? 'transition-all duration-normal ease-standard hover:shadow-hover hover:border-ink/25' : ''
    } ${className}`}
    {...rest}
  >
    {children}
  </div>
);
