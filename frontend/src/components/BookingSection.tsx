import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Check, Loader2, LocateFixed, MapPin, Phone, Plus } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { CartItem, describe, itemKey, servicesText } from '../lib/cart';
import { BookingRecord, CustomerProfile, TimeSlot } from '../types';
import { bookingService } from '../services/bookingService';
import { tradeName } from '../services/repairCatalog';
import { isOpenService } from '../services/serviceCatalog';
import { isSupabaseConfigured } from '../services/supabase';
import { useOffDuty, whoIsOffDuty } from '../services/technicianSupply';
import { SOONEST, visitDate, visitDays, visitText } from '../lib/visitTime';
import {
  SERVICE_CENTRE,
  SERVICE_RADIUS_KM,
  choosePlace,
  clearPlace,
  isAtDoor,
  isPrecise,
  isServed,
  locationMessage,
  onLocationAllowed,
  pinAddress,
  usePlace,
} from '../lib/location';
import { usesGoogle } from '../lib/googleMaps';
import { rupees, VISIT_CHARGE } from '../lib/price';
import { CartLines } from './cart/CartLines';
import { CategoryPicker } from './cart/CategoryPicker';
import { PayAfterCard } from './cart/PayAfterCard';
import { ConsentCheck, PolicyLink } from './ConsentCheck';

const PinMap = lazy(() =>
  // A failed download must not take the booking form with it.
  (usesGoogle ? import('./GooglePinMap') : import('./PinMap')).catch(() => ({
    default: ({ onFail }: { onFail: () => void }) => {
      useEffect(onFail, []);
      return null;
    },
  }))
);

interface BookingSectionProps {
  /** Booking needs an account, so the page only shows this once somebody is signed in. */
  customer: CustomerProfile;
  onOpenBookings: () => void;
}

const isIndianMobile = (phone: string): boolean => /^[6-9]\d{9}$/.test(phone.replace(/\D/g, '').slice(-10));

const errorText = 'mt-2 text-base text-status-error-text';
const choice =
  'relative flex flex-col justify-center border border-hairline text-ink cursor-pointer transition-colors hover:bg-surface-subtle has-[:checked]:border-ink has-[:checked]:bg-surface-subtle has-[:checked]:ring-1 has-[:checked]:ring-ink has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ink';
const quietButton =
  'h-11 px-4 rounded-full border border-hairline text-base font-semibold text-ink hover:bg-surface-subtle transition-colors cursor-pointer shrink-0';

export const BookingSection: React.FC<BookingSectionProps> = ({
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
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<{ field: 'when' | 'place' | 'phone' | 'consent' | 'save'; text: string } | null>(null);
  const [picked, setWhen] = useState<'soonest' | 'later' | null>(null);
  const [day, setDay] = useState('');
  const [slot, setSlot] = useState<TimeSlot | ''>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  // One booking for each kind of technician, because each one comes separately.
  const [saved, setSaved] = useState<BookingRecord[]>([]);
  const allSaved = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const doneRef = useRef<HTMLHeadingElement>(null);

  const { groupedByCategory: groups, removeItem, totalCount } = useCart();
  const booked = saved.length > 0 && totalCount === 0;
  const [offDuty, setOffDuty] = useOffDuty(groups.map((g) => g.categoryId));
  const nobody = offDuty !== null && offDuty.length > 0;
  const nobodyText =
    groups.length > 1 && offDuty?.length === 1 ? `No ${tradeName(offDuty[0]).toLowerCase()} is on duty now` : 'No one is on duty now';
  // "As soon as possible" needs somebody who can come. With nobody on duty, the times are open already.
  const when = nobody ? 'later' : picked;
  const days = visitDays(new Date());
  const chosenDay = days.find((d) => d.date === day) ?? days[0];
  const outside = place !== null && !isServed(place);
  const pinned = place !== null && !outside && isPrecise(place);
  const needsHouse = !pinned || !isAtDoor(place);
  // Somebody booking for a home in Chirala from another town starts from the town, not from where they stand.
  const outsideFound = outside && !place?.chosen;
  const start = place && !outsideFound ? place : SERVICE_CENTRE;
  // A newly found location restarts the map there. A pin the customer moved does not.
  if (place && !place.chosen && place !== found.current.place) found.current = { place, count: found.current.count + 1 };
  // Found well, but in another town. A rough guess that far away is just wrong, so it is not held against anybody.
  const farAway = outside && isPrecise(place);
  const accountPhone = isIndianMobile(customer.phoneNumber || '') ? customer.phoneNumber : '';

  // A location already set in the header is used as it is. The customer is asked only when there is none.
  useEffect(() => {
    if (!place) void detect();
    return onLocationAllowed(() => void detect());
    // Once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (booked) doneRef.current?.focus();
  }, [booked]);

  // The problem can be far above the button that was pressed.
  useEffect(() => {
    if (error) formRef.current?.querySelector('[role="alert"]')?.scrollIntoView({ block: 'center' });
  }, [error]);

  useEffect(() => {
    if (!detecting && pinned && !place.chosen) setMoving(false);
  }, [detecting, pinned, place]);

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
    const closed = groups.find((g) => !isOpenService(g.categoryId));
    if (closed) {
      setError({ field: 'save', text: `${closed.categoryName} visits cannot be booked right now. Take them out of the cart to go on.` });
      return;
    }
    // Checked again now, because a slot can begin while the page is open.
    const now = new Date();
    const openDay = visitDays(now).find((d) => d.date === chosenDay.date);
    if (!when || (when === 'later' && !openDay?.slots.some((s) => s.slot === slot))) {
      setError({ field: 'when', text: when ? 'Choose a time for the visit.' : 'Choose when you want the visit.' });
      return;
    }
    if (farAway && !mapFailed) {
      setError({ field: 'place', text: `We only visit homes within ${SERVICE_RADIUS_KM} km of Chirala for now.` });
      return;
    }
    // Without an exact pin, the typed address brings the technician to the door.
    const typed = landmark.trim();
    if (needsHouse && typed.length < 5) {
      setError({ field: 'place', text: 'Type your house number and street, or a landmark nearby.' });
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
    if (when === 'soonest') {
      const away = await whoIsOffDuty(groups.map((g) => g.categoryId));
      if (away.length > 0) {
        setOffDuty(away);
        setError({ field: 'when', text: 'No technician is on duty now. Choose a time for the visit.' });
        setIsSubmitting(false);
        return;
      }
    }

    const done = allSaved.current ? [] : [...saved];
    allSaved.current = false;
    let current = groups[0];
    try {
      for (current of groups) {
        const created = await bookingService.createBooking(
          {
            serviceCategory: current.categoryId,
            customerId: customer.id,
            fullName: customer.fullName || 'Nivaro customer',
            phoneNumber: callOn.replace(/\D/g, '').slice(-10),
            description: describe(current.items),
            neighborhood: pinned ? place.label : 'Chirala',
            address: pinned ? pinAddress(place, landmark) : typed,
            preferredDate: when === 'soonest' ? visitDate(now) : chosenDay.date,
            timeSlot: when === 'soonest' ? SOONEST : slot,
            serviceRating: 0,
          },
          customer.id,
          customer.displayId
        );
        // Only what is saved leaves the cart, so a second try never books it twice.
        done.push(created);
        setSaved([...done]);
        current.items.forEach((i: CartItem) => removeItem(itemKey(i)));
      }
      allSaved.current = true;
      setConsent(false);
      window.scrollTo({ top: 0, behavior: 'instant' });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      const technicalFailure = !msg || /row-level security|permission denied|jwt|fetch|network/i.test(msg);
      const reason = technicalFailure
        ? 'We could not save this request just now. Please check your connection and try again in a minute.'
        : msg;
      const before = done.map((b) => tradeName(b.serviceCategory).toLowerCase()).join(' and ');
      setError({
        field: 'save',
        text: before ? `Your ${before} visit is booked. The ${current.categoryName.toLowerCase()} visit is not: ${reason}` : reason,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const callText = (number: string, visits: number) => (
    <>
      {number ? `We will call ${number} to confirm the visit${visits > 1 ? 's' : ''}. ` : ''}
      You see the price before work starts, and pay after the job. If you refuse the price after the technician has checked
      the fault, you pay {rupees(VISIT_CHARGE)} for {visits > 1 ? 'that visit' : 'the visit'}.
    </>
  );
  const picker = adding && <CategoryPicker onClose={() => setAdding(false)} />;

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
          {callText(saved[0].phoneNumber, saved.length)}
        </p>
        <div className="mt-6">
          <PayAfterCard />
        </div>
        <dl className="mt-6 border-t border-hairline">
          {[
            ...saved.flatMap((b) => [
              [saved.length > 1 ? `${tradeName(b.serviceCategory)} reference` : 'Reference', b.id],
              ['Services', b.description.replace(/, (?=\d+ × )/g, '\n')],
            ]),
            ['When', visitText(days.find((d) => d.date === saved[0].preferredDate)?.name ?? saved[0].preferredDate, saved[0].timeSlot)],
            ['Where', saved[0].neighborhood],
          ].map(([label, value], i) => (
            <div key={i} className="flex justify-between gap-6 py-[15px] border-b border-hairline text-base">
              <dt className="text-ink-secondary shrink-0">{label}</dt>
              <dd className="min-w-0 font-medium text-ink text-right break-words whitespace-pre-line">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-6 flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={onOpenBookings}
            className="h-12 px-6 rounded-full bg-primary text-on-primary text-base font-semibold hover:bg-primary-hover transition-colors cursor-pointer"
          >
            See my bookings
          </button>
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="h-12 px-6 rounded-full border border-hairline text-ink text-base font-semibold hover:bg-surface-subtle transition-colors cursor-pointer"
          >
            Book another repair
          </button>
        </div>
        {picker}
      </section>
    );
  }

  if (totalCount === 0) {
    return (
      <section id="booking" className="max-w-xl mx-auto px-4 sm:px-6 pt-8 md:pt-14 pb-20">
        <h1 className="text-4xl md:text-5xl font-semibold text-ink leading-tight">Your cart is empty</h1>
        <p className="mt-3 text-lg text-ink-secondary">Add what needs fixing, then choose a time.</p>
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="mt-8 h-12 px-6 rounded-full bg-primary text-on-primary text-base font-semibold hover:bg-primary-hover transition-colors cursor-pointer"
        >
          Choose a service
        </button>
        {picker}
      </section>
    );
  }

  return (
    <section id="booking" className="max-w-[1160px] mx-auto px-4 sm:px-6 lg:px-10 pt-6 md:pt-9 pb-12">
      <h1 className="text-[32px] md:text-[44px] font-semibold text-ink leading-[1.15]">Review your booking</h1>

      <div className="mt-[18px] md:mt-[26px] max-w-xl mx-auto lg:max-w-none grid lg:grid-cols-[minmax(0,1fr)_372px] gap-4 lg:gap-6 items-start">
      <div inert={isSubmitting} className="lg:order-2 lg:sticky lg:top-28 space-y-4">
        <section aria-label="Your cart" className="rounded-[20px] bg-surface px-[22px] py-5">
          {groups.map((g) => (
            <div key={g.categoryId} className="mb-2 pb-1.5 border-b border-hairline">
              <div className="flex items-center gap-3 pb-1.5">
                {g.categoryThumbnail && (
                  <img src={g.categoryThumbnail} alt="" width={480} height={480} className="w-12 h-12 rounded-xl object-cover" />
                )}
                <div className="min-w-0">
                  <h2 className="text-xl font-semibold text-ink leading-tight">{g.categoryName}</h2>
                  <p className="text-base text-ink-secondary leading-snug">{servicesText(g.count)}, one visit</p>
                </div>
              </div>
              <CartLines items={g.items} />
            </div>
          ))}
          {groups.length > 1 && (
            <p className="mb-3 text-base text-ink-secondary leading-snug">
              These are {groups.length} separate visits by different technicians. Each one has its own price, and its own{' '}
              {rupees(VISIT_CHARGE)} visit fee if you refuse that price.
            </p>
          )}
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="h-11 -mb-3 inline-flex items-center gap-1.5 text-base font-semibold text-ink hover:underline underline-offset-4 cursor-pointer"
          >
            <Plus className="w-4 h-4" strokeWidth={2.5} aria-hidden="true" />
            Add another service
          </button>
        </section>
        <PayAfterCard />
      </div>

      <form ref={formRef} onSubmit={handleSubmit} noValidate className="min-w-0 rounded-[20px] bg-surface px-[22px] pt-6 pb-6">
        <fieldset>
          <legend className="float-left mb-3 text-xl font-semibold text-ink">When should we come?</legend>
          <div className="clear-both grid grid-cols-2 gap-3">
            {(
              [
                ['soonest', 'As soon as possible', nobody ? nobodyText : 'First free technician'],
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
                  disabled={value === 'soonest' && nobody}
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
          {when === 'soonest' && (
            <p className="mt-3 text-sm text-ink-secondary">We call you first. The visit depends on which technician is free.</p>
          )}
          {error?.field === 'when' && <p role="alert" className={errorText}>{error.text}</p>}
        </fieldset>

        <div inert={isSubmitting} className="mt-6 pt-6 border-t border-hairline">
          <h2 className="text-xl font-semibold text-ink">Where should we come?</h2>
          <div className="mt-3 flex items-center gap-3">
            {detecting ? (
              <Loader2 className="w-5 h-5 text-brand shrink-0 animate-spin" aria-hidden="true" />
            ) : (
              <MapPin className="w-5 h-5 text-brand shrink-0" aria-hidden="true" />
            )}
            <div className="min-w-0 flex-1" aria-live="polite">
              <p className="text-base font-semibold text-ink leading-snug">
                {detecting ? 'Finding you' : place && (!outside || farAway) ? place.label : 'Type the address of the home'}
              </p>
              <p className="text-base text-ink-secondary">
                {detecting
                  ? 'Tap Allow if your phone asks. We use your location only for this visit.'
                  : pinned
                  ? place.chosen
                    ? 'You placed this pin.'
                    : `Found within about ${Math.max(5, Math.round(place.accuracy))} m.${needsHouse ? ' Add your house number and street so the technician can find you.' : ''}`
                  : farAway && !mapFailed
                  ? `This is outside our area. We only visit homes within ${SERVICE_RADIUS_KM} km of Chirala. If the job is there, tap Move pin and put it on that home.`
                  : place && !outside
                  ? 'This location is not exact. Add your house number and street so the technician can find you.'
                  : problem
                  ? `${locationMessage[problem]} Or type the address below.`
                  : `We visit homes within ${SERVICE_RADIUS_KM} km of Chirala.`}
              </p>
            </div>
            {!detecting && !mapFailed && (place || moving) && (
              <button type="button" onClick={() => setMoving(!moving)} className={quietButton}>
                {moving ? 'Done' : 'Move pin'}
              </button>
            )}
          </div>

          {!detecting && !mapFailed && moving && (
            <Suspense fallback={<div className="mt-4 h-64 rounded-2xl bg-surface-subtle" />}>
              <PinMap
                key={found.current.count}
                centre={start}
                zoom={place && !outsideFound ? (isPrecise(place) ? 17 : 15) : 14}
                movable
                onFail={() => {
                  setMapFailed(true);
                  setMoving(false);
                }}
                onMove={(lat, lng, close) => {
                  setError(null);
                  if (close) void choosePlace(lat, lng);
                  else clearPlace();
                }}
              />
            </Suspense>
          )}
          {!detecting && !mapFailed && moving && !pinned && (
            <p role="status" className="mt-2 text-base text-ink-secondary">Move the map and zoom in until the pin is on your home.</p>
          )}
          {!detecting && (moving || !place) && (
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={handleDetect} className={`${quietButton} inline-flex items-center gap-2`}>
                <LocateFixed className="w-5 h-5 text-brand" aria-hidden="true" />
                {place && !place.chosen ? 'Find me again' : 'Use my current location'}
              </button>
            </div>
          )}

          <div className="mt-3.5">
            <label
              htmlFor="booking-landmark"
              className={!detecting && needsHouse ? 'block text-base font-medium text-ink mb-1.5' : 'sr-only'}
            >
              {!detecting && needsHouse ? 'Your house number and street' : 'House number, street or landmark (optional)'}
            </label>
            <input
              id="booking-landmark"
              type="text"
              maxLength={120}
              value={landmark}
              placeholder="House number, street or landmark"
              onChange={(e) => setLandmark(e.target.value)}
              aria-invalid={error?.field === 'place'}
              className="w-full h-12 px-5 rounded-full border border-hairline bg-surface text-base text-ink placeholder:text-ink-secondary focus:border-brand focus:outline-none"
            />
          </div>
          {error?.field === 'place' && <p role="alert" className={errorText}>{error.text}</p>}
        </div>

        {accountPhone ? (
          <div className="mt-6 pt-6 border-t border-hairline">
            <h2 className="text-xl font-semibold text-ink">Number we call</h2>
            <p className="mt-3 flex items-center gap-3 text-lg font-semibold text-ink">
              <Phone className="w-5 h-5 shrink-0" aria-hidden="true" />
              {accountPhone}
            </p>
          </div>
        ) : (
          <div className="mt-6 pt-6 border-t border-hairline">
            <label htmlFor="booking-phone" className="block text-xl font-semibold text-ink mb-3">
              Number we call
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
            <span className="text-ink">Share my name, number and location with the technician for this visit.</span> I am 18 or
            older and agree to the <PolicyLink to="/terms">terms</PolicyLink> and <PolicyLink to="/privacy">privacy policy</PolicyLink>.
          </ConsentCheck>
          {error?.field === 'consent' && <p role="alert" className={errorText}>{error.text}</p>}
        </div>

        <button
          type="submit"
          disabled={isSubmitting || detecting}
          className="mt-5 w-full h-14 px-6 rounded-full bg-primary text-on-primary text-lg font-semibold hover:bg-primary-hover transition-colors cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-wait"
        >
          {isSubmitting && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
          {isSubmitting ? 'Sending request' : 'Confirm Booking (₹0 Advance)'}
        </button>
        {error?.field === 'save' && <p role="alert" className={errorText}>{error.text}</p>}

        <p className="mt-3.5 text-[15px] text-ink-secondary leading-[1.4]">
          {callText(accountPhone || (isIndianMobile(phone) ? phone : ''), groups.length)}
        </p>
      </form>
      </div>
      {picker}
    </section>
  );
};
