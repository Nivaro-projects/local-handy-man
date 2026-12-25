import React from 'react';
import { Check } from 'lucide-react';
import { BookingStatus } from '../types';

const STEPS = ['Request received', 'Technician assigned', 'Work started', 'Done'];

/** The furthest step each saved status proves. Nothing here is estimated. */
const REACHED: Record<BookingStatus, number> = {
  New: 0,
  Contacted: 0,
  Assigned: 1,
  Accepted: 1,
  'In Progress': 2,
  'Awaiting Approval': 2,
  Completed: 3,
  Cancelled: -1,
};

export const BookingProgress: React.FC<{ status: BookingStatus }> = ({ status }) => {
  const reached = REACHED[status] ?? -1;
  if (reached < 0) return null;

  return (
    <ol aria-label="Booking progress" className="grid grid-cols-4 gap-2">
      {STEPS.map((step, i) => {
        const done = i <= reached;
        return (
          <li key={step} aria-current={i === reached ? 'step' : undefined}>
            <span className={`block h-1 rounded-full ${done ? 'bg-primary' : 'bg-hairline'}`} aria-hidden="true" />
            <span
              className={`mt-2 flex items-start gap-1 text-xs sm:text-sm leading-snug ${
                done ? 'font-semibold text-ink' : 'text-ink-secondary'
              }`}
            >
              {done && <Check className="w-3.5 h-3.5 mt-0.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />}
              <span>
                {step}
                <span className="sr-only">{done ? ', reached' : ', not yet'}</span>
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
};
