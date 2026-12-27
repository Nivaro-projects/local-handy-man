/** Charged only when the customer refuses the repair price after the technician has checked the fault. The technician keeps it.
 *  The same number is written in backend/supabase/migrations/20261227_price_before_work.sql. */
export const VISIT_CHARGE = 99;

export const rupees = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
