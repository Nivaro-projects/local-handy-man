import React, { useEffect, useRef, useState } from 'react';
import { Check, Loader2, Menu } from 'lucide-react';
import type { TechnicianRecord } from '../../types';
import { HomeLogo } from '../ui/HomeLogo';
import { Popup } from '../ui/Popup';
import { PartyBlast } from './PartyBlast';

interface TechnicianWelcomeProps {
  tech: TechnicianRecord;
  /** True only right after somebody registers. */
  justRegistered: boolean;
  onCelebrated: () => void;
  /** Reads the status from the database again. */
  onCheck: () => Promise<void>;
  onOpenMenu: () => void;
}

/** What a technician sees until they can receive jobs, and if their account is refused or blocked. */
export const TechnicianWelcome: React.FC<TechnicianWelcomeProps> = ({ tech, justRegistered, onCelebrated, onCheck, onOpenMenu }) => {
  const [blast, setBlast] = useState(false);
  useEffect(() => {
    if (justRegistered) setBlast(true);
  }, [justRegistered]);
  const [checking, setChecking] = useState(false);
  const [answer, setAnswer] = useState('');
  const pending = tech.status === 'Pending Approval';
  const firstName = tech.fullName.trim().split(/\s+/)[0];
  const trade = tech.serviceCategory === 'Electrical Repairs' ? 'electrician' : tech.serviceCategory === 'Plumbing Repairs' ? 'plumber' : 'technician';

  const check = useRef(onCheck);
  check.current = onCheck;
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => {
      if (!document.hidden) check.current().catch(() => {});
    }, 30_000);
    return () => clearInterval(timer);
  }, [pending]);

  const handleCheck = async () => {
    setChecking(true);
    setAnswer('');
    try {
      await onCheck();
      setAnswer('No change yet. This page checks again by itself.');
    } catch {
      setAnswer('We could not check just now. Try again in a minute.');
    } finally {
      setChecking(false);
    }
  };

  const title = pending
    ? `You're registered, ${firstName}`
    : tech.status === 'Blocked'
      ? 'Your account is paused'
      : 'We could not approve your account';

  return (
    <div className="nv-site nv-welcome">
      <img src="/images/login/technician.webp" alt="" className="nv-welcome-photo" />
      <header className="relative flex items-center justify-between p-4 sm:p-6">
        <HomeLogo />
        <button type="button" onClick={onOpenMenu} aria-label="Open account menu" className="nv-welcome-glass w-12 h-12 rounded-full grid place-items-center cursor-pointer">
          <Menu className="w-6 h-6" aria-hidden="true" />
        </button>
      </header>

      <main className="relative flex-1 grid place-items-center px-4 pb-10">
        <section className="nv-welcome-glass w-full max-w-[34rem] rounded-[32px] p-6 sm:p-10">
          <h1 className="text-[38px] sm:text-5xl font-semibold leading-[1.05]">{title}</h1>
          {pending ? (
            <>
              <p className="mt-3 text-lg leading-snug">Welcome to Nivaro as {trade === 'electrician' ? 'an' : 'a'} {trade}. One check is left before your first job.</p>
              <ol className="mt-7 space-y-1">
                <Step done title="Phone number confirmed" text={`+91 ${tech.phoneNumber.slice(0, 5)} ${tech.phoneNumber.slice(5)}`} />
                <Step current title="Nivaro checks who you are" text="We may call you on this number." />
                <Step title="Jobs near you start" text="The first technician to accept a job gets it." last />
              </ol>
              <button type="button" onClick={handleCheck} disabled={checking} className="nv-push mt-7 w-full h-[54px] rounded-full bg-[#1D1D1F] text-white text-lg font-semibold cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-60">
                {checking && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
                Check my status
              </button>
              <p role="status" className="mt-3 min-h-[1.5rem] text-base text-center">{answer}</p>
            </>
          ) : (
            <div className="mt-4 space-y-4 text-lg leading-snug">
              <p>
                {tech.status === 'Blocked'
                  ? 'You cannot receive new jobs right now.'
                  : tech.rejectedReason
                    ? `Reason: ${tech.rejectedReason}`
                    : 'Your details could not be confirmed.'}
              </p>
              <p>
                If you think this is a mistake, write to{' '}
                <a href="mailto:contact@nivaro.in" className="font-semibold underline underline-offset-4">contact@nivaro.in</a>
                {' '}and include your ID, {tech.displayId || tech.id}.
              </p>
            </div>
          )}
        </section>
      </main>

      <Popup
        open={justRegistered}
        onClose={onCelebrated}
        title={`Hooray, ${firstName}!`}
        text={`You are registered as a Nivaro professional ${trade}.`}
      >
        <button type="button" className="font-semibold" onClick={onCelebrated} autoFocus>See what happens next</button>
      </Popup>
      {blast && <PartyBlast onEnd={() => setBlast(false)} />}
    </div>
  );
};

const Step: React.FC<{ title: string; text: string; done?: boolean; current?: boolean; last?: boolean }> = ({ title, text, done, current, last }) => (
  <li className="flex gap-4" aria-current={current ? 'step' : undefined}>
    <span className="flex flex-col items-center" aria-hidden="true">
      <span className={`w-8 h-8 rounded-full grid place-items-center border-2 border-[#1D1D1F] ${done ? 'bg-[#1D1D1F] text-white' : ''}`}>
        {done ? <Check className="w-4 h-4" strokeWidth={3} /> : current ? <span className="nv-welcome-now" /> : null}
      </span>
      {!last && <span className="w-0.5 flex-1 min-h-5 bg-[#1D1D1F]/30" />}
    </span>
    <span className={`pb-4 ${done || current ? '' : 'opacity-70'}`}>
      <span className="block text-lg font-semibold leading-8">{title}</span>
      <span className="block text-base leading-snug">{text}</span>
    </span>
  </li>
);
