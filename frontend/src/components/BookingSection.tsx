import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Check, Loader2, LocateFixed, MapPin } from 'lucide-react';
import { BookingFormData, BookingRecord, CustomerProfile, ServiceCategory, TimeSlot } from '../types';
import { bookingService } from '../services/bookingService';
import { Service, generalProblem, servicePicture, useServices } from '../services/serviceCatalog';
import { isSupabaseConfigured } from '../services/supabase';
import { isSomeoneOnDuty, useSomeoneOnDuty } from '../services/technicianSupply';
import { SOONEST, visitDate, visitDays, visitText } from '../lib/visitTime';
import {
  SERVICE_CENTRE,
  SERVICE_RADIUS_KM,
  choosePlace,
  clearPlace,
  isPrecise,
  isServed,
  locationMessage,
  onLocationAllowed,
  pinAddress,
  usePlace,
} from '../lib/location';
import { rupees, VISIT_CHARGE } from '../lib/price';
import { ConsentCheck, PolicyLink } from './ConsentCheck';

const PinMap = lazy(() =>
  // A failed download must not take the booking form with it.
  import('./PinMap').catch(() => ({
    default: ({ onFail }: { onFail: () => void }) => {
      useEffect(onFail, []);
      return null;
    },
  }))
);

interface BookingSectionProps {
  formData: BookingFormData;
  setFormData: React.Dispatch<React.SetStateAction<BookingFormData>>;
  /** Booking needs an account, so the page only shows this once somebody is signed in. */
  customer: CustomerProfile;
  onOpenBookings: () => void;
}

interface Trade {
  category: ServiceCategory;
  name: string;
  problem: string;
  image?: string;
}
const PEOPLE: Record<string, string> = { 'Electrical Repairs': 'Electrician', 'Plumbing Repairs': 'Plumber' };
const toTrade = ({ name }: Service): Trade => ({
  category: name,
  name: PEOPLE[name] ?? name,
  problem: generalProblem(name),
  image: servicePicture(name),
});

const isIndianMobile = (phone: string): boolean => /^[6-9]\d{9}$/.test(phone.replace(/\D/g, '').slice(-10));

const errorText = 'mt-2 text-base text-status-error-text';
const choice =
  'relative flex flex-col justify-center border border-hairline text-ink cursor-pointer transition-colors hover:bg-surface-subtle has-[:checked]:border-ink has-[:checked]:bg-surface-subtle has-[:checked]:ring-1 has-[:checked]:ring-ink has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink';
const quietButton =
  'h-11 px-4 rounded-lg border border-hairline text-base font-semibold text-ink hover:bg-surface-subtle transition-colors cursor-pointer shrink-0';

export const BookingSection: React.FC<BookingSectionProps> = ({
  formData,
  setFormData,
  customer,
  onOpenBookings,
}) => {
  const { place, detecting, problem, detect } = usePlace();
  const [landmark, setLandmark] = useState('');
  const [moving, setMoving] = useState(false);
  const [mapFailed, setMapFailed] = useState(false);
  const found = useRef({ place, count: 0 });
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [error, setError] = useState<{ field: 'service' | 'when' | 'place' | 'phone' | 'consent' | 'save'; text: string } | null>(null);
  const [picked, setWhen] = useState<'soonest' | 'later' | null>(null);
  const [day, setDay] = useState('');
  const [slot, setSlot] = useState<TimeSlot | ''>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [booked, setBooked] = useState<BookingRecord | null>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);

  const trades = useServices().filter((s) => s.is_active).map(toTrade);
  const trade = trades.find((t) => t.category === formData.serviceCategory);
  const [onDuty, setOnDuty] = useSomeoneOnDuty(trade?.category);
  // "As soon as possible" needs somebody who can come. Changing the repair can take it away again.
  const when = picked === 'soonest' && onDuty === false ? null : picked;
  const days = visitDays(new Date());
  const chosenDay = days.find((d) => d.date === day) ?? days[0];
  const outside = place !== null && !isServed(place);
  const pinned = place !== null && !outside && isPrecise(place);
  // Somebody booking for a home in Chirala from another town starts from the town, not from where they stand.
  const outsideFound = outside && !place?.chosen;
  const start = place && !outsideFound ? place : SERVICE_CENTRE;
  // A newly found location restarts the map there. A pin the customer moved does not.
  if (place && !place.chosen && place !== found.current.place) found.current = { place, count: found.current.count + 1 };
  const movable = moving || !pinned || Boolean(place?.chosen);
  const accountPhone = isIndianMobile(customer.phoneNumber || '') ? customer.phoneNumber : '';

  // The browser asks for permission by itself, the way an app does.
  useEffect(() => {
    if (!place || (!place.chosen && !isPrecise(place))) void detect();
    return onLocationAllowed(() => void detect());
    // Once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (booked) doneRef.current?.focus();
  }, [booked]);

  const pickTrade = (t: Trade) => {
    setFormData((prev) => ({ ...prev, serviceCategory: t.category, description: t.problem }));
    setChoosing(false);
    setError(null);
  };

  const handleDetect = async () => {
    setError(null);
    setMoving(false);
    setMapFailed(false);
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
      setError({ field: 'service', text: 'Choose what needs fixing.' });
      return;
    }
    // Checked again now, because a slot can begin while the page is open.
    const now = new Date();
    const openDay = visitDays(now).find((d) => d.date === chosenDay.date);
    if (!when || (when === 'later' && !openDay?.slots.some((s) => s.slot === slot))) {
      setError({ field: 'when', text: when ? 'Choose a time for the visit.' : 'Choose when you want the visit.' });
      return;
    }
    if (outside && !mapFailed) {
      setError({ field: 'place', text: `We only visit homes within ${SERVICE_RADIUS_KM} km of Chirala for now.` });
      return;
    }
    // A typed address is only for a map that did not load.
    const typed = mapFailed ? landmark.trim() : '';
    if (!pinned && typed.length < 5) {
      setError({
        field: 'place',
        text: mapFailed ? 'Type your house number and street, or a landmark nearby.' : 'Move the map until the pin is on your home.',
      });
      return;
    }
    const callOn = accountPhone || phone;
    if (!isIndianMobile(callOn)) {
      setError({ field: 'phone', text: 'Enter a 10-digit mobile number we can call.' });
      return;
    }

    if (!consent) {
      setError({ field: 'consent', text: 'Tick the box so we can send a technician to you.' });
      return;
    }

    setIsSubmitting(true);
    // Asked again now, because the last technician can go off duty while the page is open.
    if (when === 'soonest' && !(await isSomeoneOnDuty(trade.category))) {
      setOnDuty(false);
      setError({ field: 'when', text: 'No technician is on duty now. Choose a time for the visit.' });
      setIsSubmitting(false);
      return;
    }

    try {
      const created = await bookingService.createBooking(
        {
          ...formData,
          customerId: customer.id,
          fullName: customer.fullName || 'Nivaro customer',
          phoneNumber: callOn.replace(/\D/g, '').slice(-10),
          description: formData.description.trim() || trade.problem,
          neighborhood: pinned ? place.label : 'Chirala',
          address: pinned ? pinAddress(place, landmark) : typed,
          preferredDate: when === 'soonest' ? visitDate(now) : chosenDay.date,
          timeSlot: when === 'soonest' ? SOONEST : slot,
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
    setLandmark('');
    setWhen(null);
    setDay('');
    setSlot('');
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
          We will call {booked.phoneNumber} to confirm the visit. The technician then checks the problem at your
          home and sends the price to My bookings. Work starts only after you agree to it there. If you refuse, the visit
          costs {rupees(VISIT_CHARGE)}.
        </p>
        <dl className="mt-8 border-t border-hairline">
          {[
            ['Reference', booked.id],
            ['Service', booked.description],
            ['When', visitText(booked.preferredDate, booked.timeSlot)],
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
        {!trade ? 'What needs fixing?' : trade.name === 'Electrician' ? 'Book an electrician' : `Book ${trade.name === 'Plumber' ? 'a plumber' : trade.name}`}
      </h1>

      <form onSubmit={handleSubmit} noValidate className="mt-7 rounded-3xl bg-surface p-5 sm:p-7">
        {trade && !choosing ? (
          <div className="flex items-center gap-4">
            {trade.image && <img src={trade.image} alt="" width={480} height={480} className="w-16 h-16 rounded-xl object-cover" />}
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
            {trades.map((t) => (
              <button key={t.category} type="button" onClick={() => pickTrade(t)} className="group text-left cursor-pointer">
                {t.image ? (
                  <>
                    <img src={t.image} alt="" width={480} height={480} className="w-full aspect-[4/3] object-cover rounded-2xl" />
                    <span className="block mt-2 text-lg font-medium text-ink group-hover:underline underline-offset-4">{t.name}</span>
                  </>
                ) : (
                  <span className="flex items-end w-full aspect-[4/3] p-4 rounded-2xl bg-surface-subtle text-lg font-medium text-ink group-hover:underline underline-offset-4">{t.name}</span>
                )}
              </button>
            ))}
          </div>
        )}
        {error?.field === 'service' && <p role="alert" className={errorText}>{error.text}</p>}

        <fieldset className="mt-6 pt-6 border-t border-hairline">
          <legend className="float-left mb-3 text-lg font-semibold text-ink">When should we come?</legend>
          <div className="clear-both grid grid-cols-2 gap-3">
            {(
              [
                ['soonest', 'As soon as possible', onDuty === false ? 'No one is on duty now' : 'First free technician'],
                ['later', 'Choose a time', 'Pick a day and time'],
              ] as const
            ).map(([value, title, note]) => (
              <label
                key={value}
                className={`${choice} rounded-2xl p-4 has-[:disabled]:cursor-not-allowed has-[:disabled]:bg-surface-subtle has-[:disabled]:text-ink-secondary`}
              >
                <input
                  type="radio"
                  name="visit-when"
                  className="sr-only"
                  disabled={value === 'soonest' && onDuty === false}
                  checked={when === value}
                  onChange={() => {
                    setWhen(value);
                    setError(null);
                  }}
                />
                <span className="text-base font-semibold leading-snug">{title}</span>
                <span className="mt-0.5 text-sm text-ink-secondary leading-snug">{note}</span>
              </label>
            ))}
          </div>

          {when === 'later' && (
            <>
              <div role="radiogroup" aria-label="Day" className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
                {days.map((d) => (
                  <label key={d.date} className={`${choice} min-h-11 rounded-full px-3 text-center text-base font-medium`}>
                    <input
                      type="radio"
                      name="visit-day"
                      className="sr-only"
                      checked={d.date === chosenDay.date}
                      onChange={() => {
                        setDay(d.date);
                        setSlot('');
                        setError(null);
                      }}
                    />
                    {d.name}
                  </label>
                ))}
              </div>
              <div role="radiogroup" aria-label="Time" className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
                {chosenDay.slots.map((s) => (
                  <label key={s.slot} className={`${choice} min-h-12 rounded-2xl px-4 py-2`}>
                    <input
                      type="radio"
                      name="visit-slot"
                      className="sr-only"
                      checked={slot === s.slot}
                      onChange={() => {
                        setSlot(s.slot);
                        setError(null);
                      }}
                    />
                    <span className="text-base font-medium leading-snug">{s.name}</span>
                    <span className="text-sm text-ink-secondary">{s.hours}</span>
                  </label>
                ))}
              </div>
            </>
          )}
          {when && (
            <p className="mt-3 text-sm text-ink-secondary">
              {when === 'soonest'
                ? 'We call you first. The visit depends on which technician is free.'
                : 'This is your preferred time. We call you to confirm it.'}
            </p>
          )}
          {error?.field === 'when' && <p role="alert" className={errorText}>{error.text}</p>}
        </fieldset>

        <div inert={isSubmitting} className="mt-6 pt-6 border-t border-hairline">
          <h2 className="text-lg font-semibold text-ink">Where should we come?</h2>
          <div className="mt-3 flex items-start gap-3">
            {detecting ? (
              <Loader2 className="w-6 h-6 mt-0.5 text-brand shrink-0 animate-spin" aria-hidden="true" />
            ) : (
              <MapPin className="w-6 h-6 mt-0.5 text-brand shrink-0" aria-hidden="true" />
            )}
            <div className="min-w-0 flex-1" aria-live="polite">
              <p className="text-base font-semibold text-ink leading-snug">
                {detecting ? 'Finding you' : pinned ? place.label : mapFailed ? 'Type the address of the home' : 'Put the pin on your home'}
              </p>
              <p className="text-base text-ink-secondary">
                {detecting
                  ? 'Tap Allow if your phone asks. We use your location only for this visit.'
                  : pinned
                  ? place.chosen
                    ? 'You placed this pin.'
                    : `Found within about ${Math.max(5, Math.round(place.accuracy))} m.`
                  : mapFailed
                  ? `We visit homes within ${SERVICE_RADIUS_KM} km of Chirala.`
                  : problem
                  ? `${locationMessage[problem]} Or put the pin on your home below.`
                  : outside
                  ? `This is outside our area. We only visit homes within ${SERVICE_RADIUS_KM} km of Chirala. If the job is there, put the pin on that home.`
                  : place
                  ? 'Your phone gave only a rough location. Turn on precise location for this browser and try again, or put the pin on your home below.'
                  : 'The technician comes to this pin.'}
              </p>
            </div>
          </div>

          {!detecting && !mapFailed && (
            <Suspense fallback={<div className="mt-4 h-64 rounded-2xl bg-surface-subtle" />}>
              <PinMap
                key={`${found.current.count}-${movable}`}
                centre={start}
                zoom={place && !outsideFound ? (isPrecise(place) ? 17 : 15) : 14}
                movable={movable}
                onFail={() => setMapFailed(true)}
                onMove={(lat, lng, close) => {
                  setError(null);
                  if (close) void choosePlace(lat, lng);
                  else clearPlace();
                }}
              />
            </Suspense>
          )}
          {!detecting && !mapFailed && !pinned && (
            <p role="status" className="mt-2 text-base text-ink-secondary">Move the map and zoom in until the pin is on your home.</p>
          )}
          {!detecting && (
            <div className="mt-3 flex flex-wrap gap-2">
              {!movable && !mapFailed && (
                <button type="button" onClick={() => setMoving(true)} className={quietButton}>
                  Move the pin
                </button>
              )}
              <button type="button" onClick={handleDetect} className={`${quietButton} inline-flex items-center gap-2`}>
                <LocateFixed className="w-5 h-5 text-brand" aria-hidden="true" />
                {place && !place.chosen ? 'Find me again' : 'Use my current location'}
              </button>
            </div>
          )}

          <div className="mt-5">
            <label htmlFor="booking-landmark" className="block text-base font-medium text-ink mb-1.5">
              {mapFailed && !pinned ? 'The map did not load. Your house number and street' : 'Flat number or landmark (optional)'}
            </label>
            <input
              id="booking-landmark"
              type="text"
              maxLength={120}
              value={landmark}
              onChange={(e) => setLandmark(e.target.value)}
              aria-invalid={error?.field === 'place'}
              className="w-full h-12 px-5 rounded-full border border-hairline bg-surface text-base text-ink focus:border-brand focus:outline-none"
            />
          </div>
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

        <div className="mt-6 pt-6 border-t border-hairline">
          <ConsentCheck
            id="booking-consent"
            checked={consent}
            onChange={(on) => {
              setConsent(on);
              setError(null);
            }}
            disabled={isSubmitting}
          >
            I am 18 or older. Nivaro can share my name, number and location with the technician for this visit. I agree to
            the <PolicyLink to="/terms">terms</PolicyLink> and <PolicyLink to="/privacy">privacy policy</PolicyLink>.
          </ConsentCheck>
          {error?.field === 'consent' && <p role="alert" className={errorText}>{error.text}</p>}
        </div>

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
          {accountPhone ? `We will call ${accountPhone} to confirm the visit. ` : ''}
          You see the price before work starts, and pay after the job. If you refuse the price after the technician has
          checked the fault, you pay {rupees(VISIT_CHARGE)} for the visit.
        </p>
      </form>
    </section>
  );
};
