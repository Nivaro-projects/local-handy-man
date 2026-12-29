import React from 'react';
import { rupees, VISIT_CHARGE } from '../../lib/price';

/** Nivaro takes no online payment. The technician is paid in person after the job. */
export const PayAfterCard: React.FC = () => (
  <section className="rounded-3xl bg-surface p-5 sm:p-6">
    <h2 className="text-xl font-semibold text-ink">Pay After Service — ₹0 Advance</h2>
    <p className="mt-2 text-base text-ink-secondary leading-relaxed">
      Pay the technician directly via Cash or UPI after the job is completed. Technician shares a written quote on-site
      before starting work ({rupees(VISIT_CHARGE)} visit fee applies only if you decline the quote).
    </p>
  </section>
);
