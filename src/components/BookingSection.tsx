import React, { useEffect, useRef, useState } from 'react';
import { Check, Loader2, LocateFixed, MapPin } from 'lucide-react';
import { BookingFormData, BookingRecord, CustomerProfile, ServiceCategory } from '../types';
import { bookingService } from '../services/bookingService';
import { isSupabaseConfigured } from '../services/supabase';
import { SERVICE_RADIUS_KM, isPrecise, isServed, locationMessage, mapsLink, usePlace } from '../lib/location';

interface BookingSectionProps {
  formData: BookingFormData;
  setFormData: React.Dispatch<React.SetStateAction<BookingFormData>>;
  /** Booking needs an account, so the page only shows this once somebody is signed in. */
  customer: CustomerProfile;
  onOpenPrivacyPolicy: () => void;
  onOpenBookings: () => void;
}

const TRADES: { category: ServiceCategory; name: string; problem: string; image: string }[] = [
  { category: 'Electrical Repairs', name: 'Electrician', problem: 'Electrical problem', image: '/images/home/tile-electrical.webp' },
  { category: 'Plumbing Repairs', name: 'Plumber', problem: 'Plumbing problem', image: '/images/home/tile-plumbing.webp' },
];

/** The team agrees the time by phone, so nothing is asked here. */
export const VISIT_DATE_PENDING = 'To be confirmed';
export const VISIT_TIME_PENDING = 'We will call you';

const isIndianMobile = (phone: string): boolean => /^[6-9]\d{9}$/.test(phone.replace(/\D/g, '').slice(-10));

const errorText = 'mt-2 text-base text-status-error-text';
const quietButton =
  'h-11 px-4 rounded-lg border border-hairline text-base font-semibold text-ink hover:bg-surface-subtle transition-colors cursor-pointer shrink-0';

export const BookingSection: React.FC<BookingSectionProps> = ({
  formData,
  setFormData,
  customer,
  onOpenPrivacyPolicy,
  onOpenBookings,
}) => {
  const { place, detecting, problem, detect } = usePlace();
  const [typedAddress, setTypedAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [choosing, setChoosing] = useState(false);
  const [error, setError] = useState<{ field: 'service' | 'place' | 'phone' | 'save'; text: string } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [booked, setBooked] = useState<BookingRecord | null>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);

  const trade = TRADES.find((t) => t.category === formData.serviceCategory);
  const outside = place !== null && !isServed(place);
  const pinned = place !== null && !outside && isPrecise(place);
  // A pin is enough on a phone. Without a good one somebody still has to find the door.
  const needsAddress = !detecting && !outside && !pinned && (place !== null || problem !== null);
  const accountPhone = isIndianMobile(customer.phoneNumber || '') ? customer.phoneNumber : '';

  // Somebody who already allowed location should not have to press a button for it.
  useEffect(() => {
    if (place || !navigator.permissions?.query) return;
    navigator.permissions
      .query({ name: 'geolocation' })
      .then((permission) => {
        if (permission.state === 'granted') void detect();
      })
      .catch(() => {});
    // Once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (booked) doneRef.current?.focus();
  }, [booked]);

  const pickTrade = (t: (typeof TRADES)[number]) => {
    setFormData((prev) => ({ ...prev, serviceCategory: t.category, description: t.problem }));
    setChoosing(false);
    setError(null);
  };

  const handleDetect = async () => {
    setError(null);
    await detect();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || detecting) return;
    setError(null);

    if (!isSupabaseConfigured()) {
      setError({ field: 'save', text: 'Online booking is not available right now. Please try again later.' });
      return;
    }
    if (!trade) {
      setError({ field: 'service', text: 'Choose an electrician or a plumber.' });
      return;
    }
    if (outside) {
      setError({ field: 'place', text: `We only visit homes within ${SERVICE_RADIUS_KM} km of Chirala for now.` });
      return;
    }
    const typed = typedAddress.trim();
    if (!pinned && !needsAddress) {
      setError({ field: 'place', text: 'Share your location so the technician can find you.' });
      return;
    }
    if (!pinned && typed.length < 5) {
      setError({ field: 'place', text: 'Type your house number and street, or a landmark nearby.' });
      return;
    }
    const callOn = accountPhone || phone;
    if (!isIndianMobile(callOn)) {
      setError({ field: 'phone', text: 'Enter a 10-digit mobile number we can call.' });
      return;
    }

    const pin = place ? `Location pin, accurate to ${Math.round(place.accuracy)} m: ${mapsLink(place)}` : '';
    setIsSubmitting(true);
    try {
      const created = await bookingService.createBooking(
        {
          ...formData,
          customerId: customer.id,
          fullName: customer.fullName || 'Nivaro customer',
          phoneNumber: callOn.replace(/\D/g, '').slice(-10),
          description: formData.description.trim() || trade.problem,
          neighborhood: place?.label || 'Chirala',
          address: pinned ? pin : typed,
          preferredDate: VISIT_DATE_PENDING,
          timeSlot: VISIT_TIME_PENDING,
          serviceRating: 0,
        },
        customer.id,
        customer.displayId
      );
      setBooked(created);
      window.scrollTo({ top: 0, behavior: 'instant' });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      const technicalFailure = !msg || /row-level security|permission denied|jwt|fetch|network/i.test(msg);
      setError({
        field: 'save',
        text: technicalFailure
          ? 'We could not save this request just now. Please check your connection and try again in a minute.'
          : msg,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const bookAnother = () => {
    setBooked(null);
    setTypedAddress('');
    setFormData((prev) => ({ ...prev, serviceCategory: '', description: '' }));
  };

  if (booked) {
    return (
      <section id="booking" className="max-w-xl mx-auto px-4 sm:px-6 pt-8 md:pt-14 pb-20">
        <span className="flex w-14 h-14 rounded-full bg-primary text-on-primary items-center justify-center">
          <Check className="w-7 h-7" strokeWidth={2.5} aria-hidden="true" />
        </span>
        <h1 ref={doneRef} tabIndex={-1} className="mt-5 text-4xl md:text-5xl font-semibold text-ink leading-tight focus:outline-none">
          Your request is in
        </h1>
        <p className="mt-3 text-lg text-ink-secondary leading-relaxed">
          We will call {booked.phoneNumber} to agree the time. The technician then checks the problem at your
          home and gives you a price before starting.
        </p>
        <dl className="mt-8 border-t border-hairline">
          {[
            ['Reference', booked.id],
            ['Service', booked.description],
            ['Where', booked.neighborhood],
          ].map(([label, value]) => (
            <div key={label} className="flex justify-between gap-6 py-4 border-b border-hairline text-base">
              <dt className="text-ink-secondary">{label}</dt>
              <dd className="font-medium text-ink text-right">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-8 flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={onOpenBookings}
            className="h-12 px-6 rounded-full bg-primary text-on-primary text-base font-semibold hover:bg-primary-hover transition-colors cursor-pointer"
          >
            See my bookings
          </button>
          <button
            type="button"
            onClick={bookAnother}
            className="h-12 px-6 rounded-lg border border-hairline text-ink text-base font-semibold hover:bg-surface-subtle transition-colors cursor-pointer"
          >
            Book another repair
          </button>
        </div>
      </section>
    );
  }

  return (
    <section id="booking" className="max-w-xl mx-auto px-4 sm:px-6 pt-8 md:pt-14 pb-20">
      <h1 className="text-4xl md:text-5xl font-semibold text-ink leading-tight">
        {trade ? `Book ${trade.name === 'Electrician' ? 'an electrician' : 'a plumber'}` : 'What needs fixing?'}
      </h1>

      <form onSubmit={handleSubmit} noValidate className="mt-7 rounded-3xl bg-surface p-5 sm:p-7">
        {trade && !choosing ? (
          <div className="flex items-center gap-4">
            <img src={trade.image} alt="" width={480} height={480} className="w-16 h-16 rounded-xl object-cover" />
            <div className="min-w-0 flex-1">
              <p className="text-lg font-semibold text-ink leading-snug">{formData.description || trade.problem}</p>
              <p className="text-base text-ink-secondary">{trade.name} visit</p>
            </div>
            <button type="button" onClick={() => setChoosing(true)} className={quietButton}>
              Change
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4">
            {TRADES.map((t) => (
              <button key={t.category} type="button" onClick={() => pickTrade(t)} className="group text-left cursor-pointer">
                <img src={t.image} alt="" width={480} height={480} className="w-full aspect-[4/3] object-cover rounded-2xl" />
                <span className="block mt-2 text-lg font-medium text-ink group-hover:underline underline-offset-4">{t.name}</span>
              </button>
            ))}
          </div>
        )}
        {error?.field === 'service' && <p role="alert" className={errorText}>{error.text}</p>}

        <div className="mt-6 pt-6 border-t border-hairline">
          {place && !detecting ? (
            <div className="flex items-start gap-3">
              <MapPin className="w-6 h-6 mt-0.5 text-brand shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1" aria-live="polite">
                <p className="text-lg font-semibold text-ink leading-snug">{place.label}</p>
                <p className="text-base text-ink-secondary">
                  {outside
                    ? `Outside our area. We only visit homes within ${SERVICE_RADIUS_KM} km of Chirala for now.`
                    : pinned
                    ? `Found within about ${Math.max(5, Math.round(place.accuracy))} m. `
                    : 'This device only gives a rough location, so add your address. '}
                  {!outside && pinned && (
                    <a href={mapsLink(place)} target="_blank" rel="noopener noreferrer" className="text-brand font-medium underline underline-offset-2">
                      Check on map
                    </a>
                  )}
                </p>
              </div>
              <button type="button" onClick={handleDetect} className={quietButton}>
                Update
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleDetect}
              disabled={detecting}
              className="w-full h-14 px-5 rounded-xl border border-hairline text-lg font-semibold text-ink inline-flex items-center justify-center gap-2.5 hover:bg-surface-subtle transition-colors cursor-pointer disabled:cursor-wait"
            >
              {detecting ? (
                <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
              ) : (
                <LocateFixed className="w-5 h-5 text-brand" aria-hidden="true" />
              )}
              {detecting ? 'Finding you' : 'Use my current location'}
            </button>
          )}

          {problem && !detecting && <p role="status" className="mt-3 text-base text-ink-secondary">{locationMessage[problem]}</p>}

          {needsAddress && (
            <div className="mt-4">
              <label htmlFor="booking-address" className="block text-base font-medium text-ink mb-1.5">
                Your address
              </label>
              <input
                id="booking-address"
                type="text"
                autoComplete="street-address"
                value={typedAddress}
                onChange={(e) => setTypedAddress(e.target.value)}
                aria-invalid={error?.field === 'place'}
                className="w-full h-12 px-5 rounded-full border border-hairline bg-surface text-base text-ink focus:border-brand focus:outline-none"
              />
            </div>
          )}
          {error?.field === 'place' && <p role="alert" className={errorText}>{error.text}</p>}
        </div>

        {!accountPhone && (
          <div className="mt-6">
            <label htmlFor="booking-phone" className="block text-base font-medium text-ink mb-1.5">
              Mobile number we can call
            </label>
            <input
              id="booking-phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel-national"
              maxLength={10}
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))}
              aria-invalid={error?.field === 'phone'}
              className="w-full h-12 px-5 rounded-full border border-hairline bg-surface text-base text-ink focus:border-brand focus:outline-none"
            />
            {error?.field === 'phone' && <p role="alert" className={errorText}>{error.text}</p>}
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting || detecting}
          className="mt-6 w-full h-14 px-6 rounded-full bg-primary text-on-primary text-lg font-semibold hover:bg-primary-hover transition-colors cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-wait"
        >
          {isSubmitting && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
          {isSubmitting ? 'Sending request' : 'Confirm booking'}
        </button>
        {error?.field === 'save' && <p role="alert" className={errorText}>{error.text}</p>}

        <p className="mt-4 text-sm text-ink-secondary leading-relaxed">
          {accountPhone ? `We will call ${accountPhone} to agree the time. ` : ''}
          You see the price before work starts, and pay after the job. By confirming, you agree that Nivaro
          shares your name, number and location with the technician for this visit.{' '}
          <button type="button" onClick={onOpenPrivacyPolicy} className="underline underline-offset-2 text-ink cursor-pointer">
            Privacy policy
          </button>
        </p>
      </form>
    </section>
  );
};
