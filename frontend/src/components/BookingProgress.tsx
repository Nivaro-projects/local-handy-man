import React from 'react';
import { Check } from 'lucide-react';
import { BookingRecord, BookingStatus } from '../types';

const STEPS = ['Request received', 'Technician assigned', 'On the way', 'Arrived', 'Price agreed', 'Done'];

/** The furthest step each saved status proves. Nothing here is estimated. */
const REACHED: Record<BookingStatus, number> = {
  New: 0,
  Contacted: 0,
  Assigned: 1,
  Accepted: 1,
  'In Progress': 4,
  Completed: 5,
  Cancelled: -1,
};

export const BookingProgress: React.FC<{ booking: BookingRecord }> = ({ booking }) => {
  const travel = booking.arrivedAt ? 3 : booking.travelStartedAt ? 2 : 1;
  const reached = booking.status === 'Accepted' ? travel : REACHED[booking.status] ?? -1;
  if (reached < 0) return null;
  // A technician can send the price without tapping the travel steps. Leave those out, never tick them.
  const skipped = (i: number) => i <= reached && ((i === 2 && !booking.travelStartedAt) || (i === 3 && !booking.arrivedAt));

  return (
    <ol aria-label="Booking progress" className="grid grid-cols-3 sm:grid-cols-6 gap-x-2 gap-y-4">
      {STEPS.map((step, i) => {
        if (skipped(i)) return null;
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
