import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { BookingRecord } from '../types';
import { rupees, VISIT_CHARGE } from '../lib/price';
import { bookingService } from '../services/bookingService';
import { AuthNote } from './auth/AuthFields';

const button = 'min-h-[52px] px-6 rounded-full text-lg font-semibold cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-50';

/** The technician's price, waiting for the customer. Work cannot start until they agree. */
export const PriceAnswer: React.FC<{ booking: BookingRecord }> = ({ booking }) => {
  const [busy, setBusy] = useState(false);
  const [refusing, setRefusing] = useState(false);
  const [error, setError] = useState('');
  const price = booking.quoteAmount;

  if (!price || !['Accepted', 'In Progress'].includes(booking.status)) {
    if (booking.visitCharge) {
      return <p className="text-lg text-ink">You refused the price. Pay the technician {rupees(booking.visitCharge)} for the visit and nothing else.</p>;
    }
    if (booking.status === 'In Progress' && booking.approvedAmount) {
      return <p className="text-lg text-ink">You approved {rupees(booking.approvedAmount)}. You pay the technician after the work is done, and never more than this.</p>;
    }
    return null;
  }

  const approved = booking.approvedAmount;
  const answer = async (agree: boolean) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await bookingService.answerPrice(booking.id, price, agree);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That was not saved. Try again.');
    } finally {
      setBusy(false);
      setRefusing(false);
    }
  };

  return (
    <section aria-label="Price for this repair" className="rounded-2xl border-2 border-ink p-5">
      <p className="text-lg font-semibold text-ink">{approved ? 'Extra work was found. The new price is' : 'The price for this repair is'}</p>
      <p className="mt-1 text-[40px] font-semibold leading-none tabular-nums text-ink">{rupees(price)}</p>
      <p className="mt-3 text-base text-ink-secondary leading-snug">
        {approved
          ? `This replaces the ${rupees(approved)} you approved. If you say no, the technician finishes the first job for ${rupees(approved)}.`
          : `Labour and parts are included. Answer after the technician has checked the fault at your home. If you say no, you pay only ${rupees(VISIT_CHARGE)} for the visit.`}
      </p>
      {refusing ? (
        <div className="mt-4">
          <p className="text-lg font-medium text-ink">Say no and pay {rupees(VISIT_CHARGE)} for the visit? This ends the booking.</p>
          <div className="mt-3 flex flex-col sm:flex-row gap-3">
            <button type="button" disabled={busy} onClick={() => void answer(false)} className={`${button} bg-primary hover:bg-primary-hover text-on-primary`}>
              {busy && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />} Yes, end the booking
            </button>
            <button type="button" disabled={busy} onClick={() => setRefusing(false)} className={`${button} border border-hairline text-ink`}>Go back</button>
          </div>
        </div>
      ) : (
        <div className="mt-4 flex flex-col sm:flex-row gap-3">
          <button type="button" disabled={busy} onClick={() => void answer(true)} className={`${button} bg-primary hover:bg-primary-hover text-on-primary`}>
            {busy && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />} Agree to {rupees(price)}
          </button>
          <button type="button" disabled={busy} onClick={() => (approved ? void answer(false) : setRefusing(true))} className={`${button} border border-hairline text-ink`}>
            {approved ? 'No, keep the first price' : 'No, thank you'}
          </button>
        </div>
      )}
      <div role="status">{error && <AuthNote tone="error" className="mt-3">{error}</AuthNote>}</div>
    </section>
  );
};
