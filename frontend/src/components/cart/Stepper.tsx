import React from 'react';
import { Minus, Plus } from 'lucide-react';
import { MAX_QUANTITY } from '../../lib/cart';

interface StepperProps {
  /** Read out with the buttons, such as "Ceiling fan". */
  label: string;
  quantity: number;
  onMore: () => void;
  onLess: () => void;
  /** The grey version used inside the cart. */
  quiet?: boolean;
}

/** "Add" until there is one, then minus, number, plus. */
export const Stepper: React.FC<StepperProps> = ({ label, quantity, onMore, onLess, quiet = false }) => {
  if (quantity === 0) {
    return (
      <button
        type="button"
        onClick={onMore}
        aria-label={`Add ${label}`}
        className="h-11 w-28 rounded-full border border-ink bg-surface-elevated text-base font-semibold text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
      >
        Add
      </button>
    );
  }
  const side = 'w-10 h-full flex items-center justify-center rounded-full cursor-pointer disabled:opacity-40 disabled:cursor-default';
  return (
    <div
      role="group"
      aria-label={label}
      className={`nv-step h-11 w-28 rounded-full flex items-center justify-between text-base font-semibold shrink-0 ${
        quiet ? 'bg-surface-subtle text-ink' : 'bg-primary text-on-primary'
      }`}
    >
      <button type="button" onClick={onLess} aria-label={`One less: ${label}`} className={side}>
        <Minus className="w-4 h-4" aria-hidden="true" />
      </button>
      <span aria-live="polite">{quantity}</span>
      <button type="button" onClick={onMore} disabled={quantity >= MAX_QUANTITY} aria-label={`One more: ${label}`} className={side}>
        <Plus className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
};
