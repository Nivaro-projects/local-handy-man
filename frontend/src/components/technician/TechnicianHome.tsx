import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Menu, MessageCircle, Phone } from 'lucide-react';
import type { BookingRecord, PaymentMethod, TechnicianRecord } from '../../types';
import { commissionFor, type CommissionRule } from '../../lib/jobRules';
import { jobService, type JobMoney, type JobOffer } from '../../services/jobService';
import { playSound } from '../../lib/uiSound';
import { clockTime, visitText } from '../../lib/visitTime';
import { rupees, VISIT_CHARGE } from '../../lib/price';
import { AuthNote, OutlineField } from '../auth/AuthFields';
import { AddressText } from '../ui/AddressText';
import { HomeLogo } from '../ui/HomeLogo';
import { Popup } from '../ui/Popup';

const OFFER_CHECK_MS = 10_000;
const REASONS = ['I have another job at that time', 'I cannot reach the customer', 'The place is too far', 'I need parts or tools I do not have', 'I am unwell or have an emergency'];

const errorText = (err: unknown) => (err instanceof Error ? err.message : 'That was not saved. Try again.');
const isActive = (job: BookingRecord) => ['Assigned', 'Accepted', 'In Progress'].includes(job.status);
const month = (at: string | Date) => new Date(at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', month: 'long', year: 'numeric' });

function waited(since: string): string {
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(since).getTime()) / 60_000));
  if (minutes < 1) return 'Asked just now';
  if (minutes < 60) return `Asked ${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Asked ${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
  const days = Math.floor(hours / 24);
  return `Asked ${days} ${days === 1 ? 'day' : 'days'} ago`;
}

interface TechnicianHomeProps {
  tech: TechnicianRecord;
  jobs: BookingRecord[];
  loading: boolean;
  loadError: string | null;
  onReload: () => Promise<void>;
  onDuty: () => Promise<void>;
  onOpenMenu: () => void;
}

export const TechnicianHome: React.FC<TechnicianHomeProps> = ({ tech, jobs, loading, loadError, onReload, onDuty, onOpenMenu }) => {
  const [offers, setOffers] = useState<JobOffer[] | null>(null);
  const [offersError, setOffersError] = useState('');
  const [money, setMoney] = useState<{ jobs: JobMoney[]; rules: CommissionRule[] } | null>(null);
  const [moneyError, setMoneyError] = useState('');
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [finishing, setFinishing] = useState<BookingRecord | null>(null);
  const [leaving, setLeaving] = useState<BookingRecord | null>(null);
  const [pricing, setPricing] = useState<BookingRecord | null>(null);

  const onShift = tech.availability === 'Available';
  const latest = useRef(tech);
  latest.current = tech;
  const known = useRef<Set<string> | null>(null);

  const loadOffers = useCallback(async () => {
    try {
      const next = await jobService.offers(latest.current);
      if (known.current && next.some((o) => !known.current!.has(o.id))) {
        playSound('done');
        navigator.vibrate?.([180, 90, 180]);
      }
      known.current = new Set(next.map((o) => o.id));
      setOffers(next);
      setOffersError('');
    } catch {
      setOffersError('We could not check for new jobs. Trying again by itself.');
    }
  }, []);

  const loadMoney = useCallback(async () => {
    try {
      setMoney(await jobService.money(latest.current));
      setMoneyError('');
    } catch (err) {
      setMoneyError(errorText(err));
    }
  }, []);

  useEffect(() => {
    void loadMoney();
  }, [tech.id, loadMoney]);

  useEffect(() => {
    known.current = null;
    setOffers(null);
    if (!onShift) return;
    void loadOffers();
    // A hidden tab stops asking, then catches up the moment it is opened again.
    const timer = setInterval(() => !document.hidden && void loadOffers(), OFFER_CHECK_MS);
    const onShow = () => !document.hidden && void loadOffers();
    document.addEventListener('visibilitychange', onShow);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onShow);
    };
  }, [tech.id, onShift, loadOffers]);

  /** Runs one change at a time, then reads everything back from the database. */
  const run = async (id: string, work: () => Promise<unknown>, done: string): Promise<string | null> => {
    if (busy) return 'Wait for the last change to finish.';
    setBusy(id);
    setNote(null);
    let problem: string | null = null;
    try {
      await work();
      setNote({ tone: 'ok', text: done });
    } catch (err) {
      problem = errorText(err);
      setNote({ tone: 'error', text: problem });
    }
    await Promise.allSettled([onReload(), latest.current.availability === 'Available' ? loadOffers() : null, loadMoney()]);
    setBusy('');
    return problem;
  };

  const active = jobs.filter(isActive);
  const finished = jobs.filter((j) => j.status === 'Completed' || j.visitCharge);
  const waitingForAnswer = active.some((j) => j.quoteAmount);

  // The customer answers on their own phone, so look for it while a price is waiting.
  useEffect(() => {
    if (!waitingForAnswer) return;
    const timer = setInterval(() => !document.hidden && void onReload(), OFFER_CHECK_MS);
    return () => clearInterval(timer);
  }, [waitingForAnswer, onReload]);
  const hour = Number(new Date().toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', hourCycle: 'h23' }));
  const hello = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="nv-site min-h-screen bg-surface text-ink overflow-x-hidden">
      <header className="sticky top-0 z-30 bg-surface border-b border-hairline">
        <div className="max-w-6xl mx-auto h-16 px-4 sm:px-6 flex items-center justify-between">
          <HomeLogo />
          <button type="button" onClick={onOpenMenu} aria-label="Open account menu" className="w-12 h-12 -mr-2 rounded-full grid place-items-center cursor-pointer hover:bg-surface-subtle">
            <Menu className="w-6 h-6" aria-hidden="true" />
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pb-20">
        <section className="py-8 sm:py-12 flex items-center justify-between gap-6 border-b border-hairline">
          <div className="min-w-0">
            <h1 className="text-[34px] sm:text-5xl font-semibold leading-[1.08] break-words">
              {hello}, {tech.fullName.trim().split(/\s+/)[0]}
            </h1>
            <p className="mt-3 text-lg text-ink-secondary leading-snug" id="duty-text">
              {onShift ? 'You are on duty. Keep this page open to hear about new jobs.' : 'You are off duty. Turn the switch on to get jobs.'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={onShift}
            aria-label="On duty"
            aria-describedby="duty-text"
            disabled={busy === 'duty'}
            className="nv-rocker"
            onClick={() => {
              playSound('press');
              void run('duty', onDuty, onShift ? 'You are off duty.' : 'You are on duty.');
            }}
          >
            <span aria-hidden="true" />
          </button>
        </section>

        <div role="status">{note && <AuthNote tone={note.tone} className="mt-6">{note.text}</AuthNote>}</div>
        {loadError && (
          <div className="mt-6">
            <AuthNote tone="error">We could not load your jobs.</AuthNote>
            <button type="button" onClick={() => void onReload()} className="mt-2 min-h-[44px] text-lg font-medium underline underline-offset-4 cursor-pointer">Try again</button>
          </div>
        )}

        <div className="grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-16">
          <div className="min-w-0">
            {active.length > 0 && (
              <section aria-labelledby="my-jobs" className="pt-9">
                <h2 id="my-jobs" className="text-[26px] font-semibold">Your jobs</h2>
                <ul>
                  {active.map((job) => (
                    <ActiveJob
                      key={job.id}
                      job={job}
                      tech={tech}
                      busy={busy === job.id}
                      locked={!!busy}
                      onTravel={(minutes) => void run(job.id, () => jobService.startTravel(tech, job, minutes), 'Saved. The customer can see you are on the way.')}
                      onArrive={() => void run(job.id, () => jobService.arrive(job.id), 'Saved. Check the fault, then send the price.')}
                      onPrice={() => setPricing(job)}
                      onFinish={() => setFinishing(job)}
                      onLeave={() => setLeaving(job)}
                    />
                  ))}
                </ul>
              </section>
            )}

            <section aria-labelledby="new-jobs" className="pt-9">
              <h2 id="new-jobs" className="text-[26px] font-semibold">
                New jobs{offers && offers.length > 0 ? ` (${offers.length})` : ''}
              </h2>
              {offersError && <AuthNote tone="error" className="mt-3">{offersError}</AuthNote>}
              {!onShift ? (
                <p className="mt-2 text-lg text-ink-secondary">New jobs show here when you are on duty.</p>
              ) : !offers ? (
                !offersError && <Waiting text="Looking for jobs" />
              ) : offers.length === 0 ? (
                <p className="mt-2 text-lg text-ink-secondary">No open jobs right now. A new one shows here and plays a sound.</p>
              ) : (
                <ul>
                  {offers.map((offer) => (
                    <li key={offer.id} className="py-5 border-b border-hairline sm:flex sm:items-center sm:gap-6">
                      <div className="flex-1 min-w-0">
                        <h3 className="text-xl font-semibold leading-snug break-words">{offer.description}</h3>
                        <p className="mt-1 text-lg leading-snug break-words">{offer.neighborhood}</p>
                        <p className="text-base text-ink-secondary">{visitText(offer.preferred_date, offer.time_slot)}. {waited(offer.created_at)}.</p>
                      </div>
                      <button
                        type="button"
                        disabled={!!busy}
                        onClick={() => void run(offer.id, () => jobService.accept(offer.id), 'The job is yours. Call the customer to agree the time.')}
                        className="nv-push mt-4 sm:mt-0 w-full sm:w-auto h-[52px] px-7 rounded-full bg-primary hover:bg-primary-hover text-on-primary text-lg font-semibold cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        {busy === offer.id && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
                        Accept job
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby="done-jobs" className="pt-10">
              <h2 id="done-jobs" className="text-[26px] font-semibold">Finished jobs</h2>
              {finished.length > 0 ? (
                <ul>
                  {finished.slice(0, 20).map((job) => (
                    <li key={job.id} className="py-4 border-b border-hairline flex items-baseline justify-between gap-4">
                      <span className="min-w-0">
                        <span className="block text-lg font-medium leading-snug break-words">{job.description}</span>
                        <span className="block text-base text-ink-secondary">{job.neighborhood}, booking {job.id}{job.visitCharge ? '. The customer refused the price. This visit charge is all yours.' : ''}</span>
                      </span>
                      <span className="text-lg font-semibold tabular-nums shrink-0">{job.finalBillAmount ? rupees(job.finalBillAmount) : job.visitCharge ? rupees(job.visitCharge) : 'No bill'}</span>
                    </li>
                  ))}
                </ul>
              ) : loading ? <Waiting text="Loading your jobs" /> : (
                <p className="mt-2 text-lg text-ink-secondary">Jobs you finish are listed here with the bill.</p>
              )}
            </section>
          </div>

          <Money money={money} error={moneyError} service={tech.serviceCategory} />
        </div>
      </main>

      {finishing && (
        <FinishPopup
          job={finishing}
          rules={money?.rules ?? []}
          onClose={() => setFinishing(null)}
          onFinish={async (amount, method) => {
            const problem = await run(finishing.id, () => jobService.complete(tech, finishing.id, amount, method), 'Job finished and saved.');
            if (!problem) setFinishing(null);
            return problem;
          }}
        />
      )}
      {pricing && (
        <PricePopup
          job={pricing}
          onClose={() => setPricing(null)}
          onSend={async (amount) => {
            const problem = await run(pricing.id, () => jobService.sendPrice(tech, pricing, amount), 'Price sent. Ask the customer to open My account and agree.');
            if (!problem) setPricing(null);
            return problem;
          }}
        />
      )}
      {leaving && (
        <LeavePopup
          onClose={() => setLeaving(null)}
          onLeave={async (reason) => {
            const problem = await run(leaving.id, () => jobService.release(tech, leaving.id, reason), 'The job went back to other technicians.');
            if (!problem) setLeaving(null);
            return problem;
          }}
        />
      )}
    </div>
  );
};

const Waiting: React.FC<{ text: string }> = ({ text }) => (
  <p className="mt-3 flex items-center gap-3 text-lg text-ink-secondary">
    <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> {text}
  </p>
);

interface ActiveJobProps {
  job: BookingRecord;
  tech: TechnicianRecord;
  busy: boolean;
  /** Any change is being saved, on this job or another. */
  locked: boolean;
  onTravel: (minutes: number) => void;
  onArrive: () => void;
  onPrice: () => void;
  onFinish: () => void;
  onLeave: () => void;
}

const ActiveJob: React.FC<ActiveJobProps> = ({ job, tech, busy, locked, onTravel, onArrive, onPrice, onFinish, onLeave }) => {
  const waiting = !!job.quoteAmount;
  const working = job.status === 'In Progress' && !!job.approvedAmount;
  const phone = job.phoneNumber.replace(/\D/g, '').slice(-10);
  const [minutes, setMinutes] = useState(20);
  const onTheWay = `Hello, this is ${tech.fullName.trim()} from Nivaro${tech.displayId ? ` (${tech.displayId})` : ''}. I am on the way for your booking ${job.id} and should reach you in about ${minutes} minutes.`;
  const step = 'nv-push w-full sm:w-auto h-[54px] px-8 rounded-full bg-primary hover:bg-primary-hover text-on-primary text-lg font-semibold cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-50';
  const contact = 'h-12 px-5 rounded-full border border-hairline text-lg font-medium inline-flex items-center gap-2 hover:border-ink';
  return (
    <li className="py-6 border-b border-hairline">
      <p className="text-base font-semibold">{waiting ? 'Waiting for the customer to agree' : working ? 'You are working on this' : job.arrivedAt ? 'You have arrived' : job.travelStartedAt ? 'You are on the way' : 'Go to this customer'}</p>
      <h3 className="mt-1 text-2xl font-semibold leading-snug break-words">{job.description}</h3>
      <p className="mt-2 text-lg leading-snug break-words">
        {job.fullName}, <AddressText address={job.address} />
      </p>
      <p className="text-lg text-ink-secondary">{visitText(job.preferredDate, job.timeSlot)}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <a href={`tel:+91${phone}`} className={contact}><Phone className="w-5 h-5" aria-hidden="true" /> Call</a>
        <a href={`https://wa.me/91${phone}`} target="_blank" rel="noopener noreferrer" className={contact}><MessageCircle className="w-5 h-5" aria-hidden="true" /> WhatsApp</a>
      </div>
      {!waiting && job.status !== 'In Progress' && !job.arrivedAt && (
        job.travelStartedAt ? (
          <div className="mt-5">
            <p className="text-lg leading-snug">You left at {clockTime(job.travelStartedAt)} and said {job.travelMinutes} minutes.</p>
            <button type="button" disabled={locked} onClick={onArrive} className={`${step} mt-4`}>I have arrived</button>
          </div>
        ) : (
          <div className="mt-5">
            <fieldset>
              <legend className="text-lg font-semibold">How long will you take?</legend>
              <div className="mt-2 flex gap-2">
                {[10, 20, 30].map((m) => (
                  <label key={m} className="relative cursor-pointer">
                    <input type="radio" name={`minutes-${job.id}`} checked={minutes === m} onChange={() => setMinutes(m)} className="peer sr-only" />
                    <span className="h-12 px-5 rounded-full border border-hairline text-lg font-medium inline-flex items-center hover:border-ink peer-checked:border-2 peer-checked:border-ink peer-checked:font-semibold peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink">{m} min</span>
                  </label>
                ))}
              </div>
            </fieldset>
            {/* A real link, because phones block a WhatsApp window opened after waiting for the save. */}
            <a
              href={`https://wa.me/91${phone}?text=${encodeURIComponent(onTheWay)}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-disabled={locked}
              onClick={(e) => (locked ? e.preventDefault() : onTravel(minutes))}
              className={`${step} mt-4 ${locked ? 'opacity-50' : ''}`}
            >
              I am on the way
            </a>
            <p className="mt-2 text-base text-ink-secondary leading-snug">This opens WhatsApp with a message ready for the customer. Press send there.</p>
          </div>
        )
      )}
      {waiting ? (
        <p className="mt-5 text-lg leading-snug">
          You sent <strong className="font-semibold">{rupees(job.quoteAmount!)}</strong>. {working ? 'Do not do the extra work' : 'Do not start'} until the customer agrees in My account.
        </p>
      ) : working && (
        <p className="mt-5 text-lg leading-snug">The customer agreed to <strong className="font-semibold">{rupees(job.approvedAmount!)}</strong>.</p>
      )}
      <div className="mt-5 flex flex-col sm:flex-row sm:items-center gap-x-6 gap-y-1">
        <button
          type="button"
          disabled={busy}
          onClick={working && !waiting ? onFinish : onPrice}
          className="nv-push h-[54px] px-8 rounded-full bg-primary hover:bg-primary-hover text-on-primary text-lg font-semibold cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {busy && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
          {waiting ? 'Change the price' : working ? 'Finish and enter the bill' : 'Fault checked, send the price'}
        </button>
        {working && !waiting && (
          <button type="button" disabled={busy} onClick={onPrice} className="min-h-[48px] text-lg font-medium underline underline-offset-4 decoration-hairline hover:decoration-ink cursor-pointer">
            Extra work needed
          </button>
        )}
        {job.status !== 'In Progress' && (
          <button type="button" disabled={busy} onClick={onLeave} className="min-h-[48px] text-lg font-medium underline underline-offset-4 decoration-hairline hover:decoration-ink cursor-pointer">
            I cannot go
          </button>
        )}
      </div>
    </li>
  );
};

const Money: React.FC<{ money: { jobs: JobMoney[]; rules: CommissionRule[] } | null; error: string; service: string }> = ({ money, error, service }) => {
  const now = month(new Date());
  const thisMonth = money?.jobs.filter((j) => month(j.created_at) === now) ?? [];
  const sum = (list: JobMoney[], key: 'customer_bill_amount' | 'commission_amount' | 'technician_payout_amount') => list.reduce((t, j) => t + j[key], 0);
  const rule = money?.rules.find((r) => r.service_name === service) ?? money?.rules.find((r) => !r.service_name);
  return (
    <section aria-labelledby="money" className="pt-10 lg:pt-9 lg:sticky lg:top-16 self-start">
      <h2 id="money" className="text-[26px] font-semibold">Your money</h2>
      {error ? <AuthNote tone="error" className="mt-3">{error}</AuthNote> : !money ? <Waiting text="Loading" /> : (
        <>
          <p className="mt-3 text-[44px] font-semibold leading-none tabular-nums">{rupees(sum(thisMonth, 'technician_payout_amount'))}</p>
          <p className="mt-1.5 text-base text-ink-secondary">You kept in {now}</p>
          <dl className="mt-5 text-lg">
            <Line label="Customers paid you" value={rupees(sum(thisMonth, 'customer_bill_amount'))} />
            <Line label="Nivaro's share" value={rupees(sum(thisMonth, 'commission_amount'))} />
            <Line label="Still to pay Nivaro" value={rupees(sum(money.jobs.filter((j) => j.status === 'Due'), 'commission_amount'))} strong />
          </dl>
          {rule && (
            <p className="mt-3 text-base text-ink-secondary leading-snug">
              Nivaro takes {rule.config_type === 'percentage' ? `${Number(rule.rate)}% of each bill` : `${rupees(Number(rule.fixed_fee))} for each job`}. Customers pay you directly.
            </p>
          )}
        </>
      )}
    </section>
  );
};

const Line: React.FC<{ label: string; value: string; strong?: boolean }> = ({ label, value, strong }) => (
  <div className={`flex justify-between gap-4 py-2.5 border-t border-hairline ${strong ? 'font-semibold' : ''}`}>
    <dt>{label}</dt>
    <dd className="tabular-nums">{value}</dd>
  </div>
);

const popupButton = 'h-[52px] rounded-full text-lg font-semibold cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed';

const PricePopup: React.FC<{ job: BookingRecord; onClose: () => void; onSend: (amount: number) => Promise<string | null> }> = ({ job, onClose, onSend }) => {
  const [price, setPrice] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const amount = Number(price);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!(amount >= 1 && amount <= 500_000)) return setError('Enter the price in rupees.');
    if (job.approvedAmount && amount <= job.approvedAmount) return setError(`The customer already agreed to ${rupees(job.approvedAmount)}. Enter the new full price, not only the extra.`);
    setSaving(true);
    setError((await onSend(amount)) ?? '');
    setSaving(false);
  };

  return (
    <Popup
      open size="form" onClose={() => !saving && onClose()}
      title={job.approvedAmount ? 'What is the new full price?' : 'What will this repair cost?'}
      text={job.approvedAmount
        ? 'Enter the first price plus the extra work. If the customer says no, finish the first job for the first price.'
        : `Check the fault first. Enter one price for labour and parts. If the customer says no, collect ${rupees(VISIT_CHARGE)} for the visit.`}
    >
      <form noValidate onSubmit={submit} className="mt-5 space-y-4">
        <div>
          <label htmlFor="job-price" className="nv-label">Price</label>
          <OutlineField>
            <span className="mr-2 text-lg font-medium" aria-hidden="true">₹</span>
            <input
              id="job-price" type="text" inputMode="decimal" autoComplete="off" autoFocus value={price} disabled={saving}
              aria-describedby={error ? 'job-price-error' : undefined}
              onChange={(e) => {
                setError('');
                if (/^\d{0,6}(\.\d{0,2})?$/.test(e.target.value)) setPrice(e.target.value);
              }}
            />
          </OutlineField>
        </div>
        {error && <AuthNote tone="error" id="job-price-error">{error}</AuthNote>}
        <div className="grid grid-cols-2 gap-3 pt-1">
          <button type="button" disabled={saving} onClick={onClose} className={`${popupButton} border border-hairline font-medium hover:bg-surface-subtle`}>Cancel</button>
          <button type="submit" disabled={saving} className={`${popupButton} bg-primary hover:bg-primary-hover text-on-primary`}>
            {saving && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />} Send price
          </button>
        </div>
      </form>
    </Popup>
  );
};

interface FinishPopupProps {
  job: BookingRecord;
  rules: CommissionRule[];
  onClose: () => void;
  onFinish: (amount: number, method: PaymentMethod) => Promise<string | null>;
}

const FinishPopup: React.FC<FinishPopupProps> = ({ job, rules, onClose, onFinish }) => {
  const [bill, setBill] = useState(job.approvedAmount ? String(job.approvedAmount) : '');
  const [method, setMethod] = useState<PaymentMethod | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const amount = Number(bill);
  const fee = amount > 0 ? commissionFor(amount, job.serviceCategory, rules) : null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!(amount > 0 && amount <= 500_000)) return setError('Enter the amount the customer paid, in rupees.');
    if (job.approvedAmount && amount > job.approvedAmount) return setError(`The customer agreed to ${rupees(job.approvedAmount)}. Send a new price if there was extra work.`);
    if (!method) return setError('Choose cash or UPI.');
    setSaving(true);
    setError((await onFinish(amount, method)) ?? '');
    setSaving(false);
  };

  return (
    <Popup open size="form" onClose={() => !saving && onClose()} title="What did the customer pay?" text="Enter the full amount, with parts.">
      <form noValidate onSubmit={submit} className="mt-5 space-y-4">
        <div>
          <label htmlFor="job-bill" className="nv-label">Amount</label>
          <OutlineField>
            <span className="mr-2 text-lg font-medium" aria-hidden="true">₹</span>
            <input
              id="job-bill" type="text" inputMode="decimal" autoComplete="off" autoFocus value={bill} disabled={saving}
              aria-describedby={error ? 'job-bill-error' : undefined}
              onChange={(e) => {
                setError('');
                if (/^\d{0,6}(\.\d{0,2})?$/.test(e.target.value)) setBill(e.target.value);
              }}
            />
          </OutlineField>
        </div>
        <div role="radiogroup" aria-label="How they paid" className="grid grid-cols-2 gap-3">
          {(['Cash on Completion', 'UPI'] as const).map((m) => (
            <button
              key={m} type="button" role="radio" aria-checked={method === m} disabled={saving}
              onClick={() => { setError(''); setMethod(m); }}
              className={`h-14 rounded-2xl border text-lg font-medium cursor-pointer ${method === m ? 'border-ink ring-1 ring-ink' : 'border-hairline'}`}
            >
              {m === 'UPI' ? 'UPI' : 'Cash'}
            </button>
          ))}
        </div>
        {fee !== null && (
          <p className="text-lg leading-snug" aria-live="polite">You keep <strong className="font-semibold">{rupees(amount - fee)}</strong>. Nivaro's share is {rupees(fee)}.</p>
        )}
        {error && <AuthNote tone="error" id="job-bill-error">{error}</AuthNote>}
        <div className="grid grid-cols-2 gap-3 pt-1">
          <button type="button" disabled={saving} onClick={onClose} className={`${popupButton} border border-hairline font-medium hover:bg-surface-subtle`}>Cancel</button>
          <button type="submit" disabled={saving} className={`${popupButton} bg-primary hover:bg-primary-hover text-on-primary`}>
            {saving && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />} Finish job
          </button>
        </div>
      </form>
    </Popup>
  );
};

const LeavePopup: React.FC<{ onClose: () => void; onLeave: (reason: string) => Promise<string | null> }> = ({ onClose, onLeave }) => {
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  return (
    <Popup open size="form" onClose={() => !saving && onClose()} title="Why can't you go?" text="The job goes back to other technicians.">
      <form
        className="mt-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!reason || saving) return;
          setSaving(true);
          setError((await onLeave(reason)) ?? '');
          setSaving(false);
        }}
      >
        <fieldset disabled={saving}>
          <legend className="sr-only">Reason</legend>
          {REASONS.map((r) => (
            <label key={r} className="min-h-[54px] flex items-center gap-3 border-b border-hairline text-lg cursor-pointer">
              <input type="radio" name="leave-reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="w-5 h-5 shrink-0 accent-ink" />
              {r}
            </label>
          ))}
        </fieldset>
        {error && <AuthNote tone="error" className="mt-4">{error}</AuthNote>}
        <div className="mt-6 grid grid-cols-2 gap-3">
          <button type="button" disabled={saving} onClick={onClose} className={`${popupButton} border border-hairline font-medium hover:bg-surface-subtle`}>Keep the job</button>
          <button type="submit" disabled={saving || !reason} className={`${popupButton} bg-primary hover:bg-primary-hover text-on-primary`}>
            {saving && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />} Give it up
          </button>
        </div>
      </form>
    </Popup>
  );
};
