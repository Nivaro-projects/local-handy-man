import React from 'react';
import { Clock3 } from 'lucide-react';

/** Sits on the picture of a service that cannot be booked yet. The picture is light in both themes. */
export const ComingSoonBadge: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span
    className={`nv-lift inline-flex items-center gap-1 h-6 px-2 rounded-md bg-[#FFFFFF] text-[#101012] text-xs font-semibold leading-none whitespace-nowrap ${className}`}
  >
    <Clock3 className="w-3.5 h-3.5" strokeWidth={2.25} aria-hidden="true" />
    Coming soon
  </span>
);
