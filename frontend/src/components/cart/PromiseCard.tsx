import React from 'react';
import { Check, ShieldCheck } from 'lucide-react';
import { rupees, VISIT_CHARGE } from '../../lib/price';

const PROMISES = [
  'Written price before work starts',
  '₹0 advance',
  'Pay the technician after the job',
  `${rupees(VISIT_CHARGE)} visit fee only if you refuse the price`,
];

export const PromiseCard: React.FC = () => (
  <section className="rounded-[20px] border border-hairline bg-surface px-[22px] py-5">
    <h2 className="flex items-center gap-2.5 text-xl font-semibold text-ink">
      <ShieldCheck className="w-7 h-7 shrink-0 fill-[#1E8E3E] stroke-white" strokeWidth={2} aria-hidden="true" />
      Nivaro Promise
    </h2>
    <ul className="mt-3 space-y-3.5">
      {PROMISES.map((promise) => (
        <li key={promise} className="flex items-start gap-3 text-base text-ink leading-snug">
          <Check className="w-5 h-5 text-[#1E8E3E] dark:text-[#4CC46A] shrink-0" strokeWidth={2.5} aria-hidden="true" />
          {promise}
        </li>
      ))}
    </ul>
  </section>
);
