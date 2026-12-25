import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { BookingRecord } from '../types';
import { bookingService } from '../services/bookingService';
import { AuthNote } from './auth/AuthFields';

const rupees = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/** Shown on a booking whose technician has sent the bill. The job is done only once the customer approves it. */
export const BillApproval: React.FC<{ booking: BookingRecord }> = ({ booking }) => {
  const amount = booking.finalBillAmount ?? 0;
  const [busy, setBusy] = useState(false);
  const [questioning, setQuestioning] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  const act = async (work: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That was not saved. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const button = 'min-h-[48px] px-6 rounded-full text-lg font-semibold cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-50';
  return (
    <section aria-label="Your bill" className="rounded-2xl border border-ink p-5 space-y-3">
      <p className="text-lg font-semibold">Your technician's bill is {rupees(amount)}</p>
      <p className="text-base text-ink-secondary">
        This covers labour and parts. Approve it only if it matches what you agreed. You then pay the technician by cash or UPI.
      </p>
      {questioning ? (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (reason.trim().length < 3) return setError('Tell us in a few words what is wrong with the bill.');
            void act(() => bookingService.disputeBill(booking.id, reason));
          }}
        >
          <label htmlFor={`bill-reason-${booking.id}`} className="nv-label">What is wrong with the bill?</label>
          <textarea
            id={`bill-reason-${booking.id}`} value={reason} maxLength={500} rows={3} disabled={busy}
            onChange={(e) => { setError(''); setReason(e.target.value); }}
            className="w-full rounded-2xl border border-hairline p-3 text-lg bg-surface"
          />
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={busy} className={`${button} bg-primary hover:bg-primary-hover text-on-primary`}>
              {busy && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />} Send to the technician
            </button>
            <button type="button" disabled={busy} onClick={() => setQuestioning(false)} className={`${button} border border-hairline font-medium`}>
              Back
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-3">
          <button
            type="button" disabled={busy}
            onClick={() => void act(() => bookingService.approveBill(booking.id, amount))}
            className={`${button} bg-primary hover:bg-primary-hover text-on-primary`}
          >
            {busy && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />} Approve {rupees(amount)}
          </button>
          <button type="button" disabled={busy} onClick={() => setQuestioning(true)} className={`${button} border border-hairline font-medium`}>
            Something is wrong
          </button>
        </div>
      )}
      <div role="status">{error && <AuthNote tone="error">{error}</AuthNote>}</div>
    </section>
  );
};
