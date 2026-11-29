import React from 'react';
import { ServiceCategory } from '../types';

interface HeroProps {
  onSelectService?: (category: ServiceCategory, problemDescription?: string) => void;
  onOpenTechnician?: (tab: 'login' | 'register') => void;
}

export const Hero: React.FC<HeroProps> = ({ onSelectService, onOpenTechnician }) => {
  const chooseService = (category: ServiceCategory, problemDescription: string) => {
    onSelectService?.(category, problemDescription);
    const bookingSection = document.getElementById('booking');
    if (bookingSection) {
      bookingSection.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <section id="home" className="relative pt-12 pb-16 md:pt-20 md:pb-24 overflow-hidden" style={{ background: '#F5F5F7' }}>
      {/* Ambient gradient orbs for glass refraction */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full opacity-30 blur-3xl" style={{ background: 'radial-gradient(circle, rgba(242,184,75,0.4) 0%, transparent 70%)' }} />
        <div className="absolute top-1/2 -right-40 w-[500px] h-[500px] rounded-full opacity-20 blur-3xl" style={{ background: 'radial-gradient(circle, rgba(29,42,86,0.3) 0%, transparent 70%)' }} />
        <div className="absolute -bottom-20 left-1/3 w-80 h-80 rounded-full opacity-25 blur-3xl" style={{ background: 'radial-gradient(circle, rgba(242,184,75,0.25) 0%, transparent 70%)' }} />
      </div>

      <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">

          {/* Left Column: Headline, supporting copy and actions */}
          <div className="lg:col-span-7">
            <p className="flex items-center gap-2.5 text-xs font-bold uppercase tracking-[0.18em] text-slate-500 mb-5">
              <span className="h-1.5 w-1.5 rounded-full bg-gold" aria-hidden="true" />
              
            </p>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-navy leading-[1.08] mb-5">
              Electricians &amp; plumbers in your area.
            </h1>

            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl mb-8">
              Book a repair for your home and an approved local technician will inspect the problem
              on site. You get a clear quote before any work begins, then settle directly after the
              job is done.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 mb-5">
              <a
                href="#booking"
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-2xl font-bold text-sm sm:text-base min-h-[48px] transition-all duration-300 cursor-pointer"
                style={{
                  background: 'rgba(255, 255, 255, 0.65)',
                  backdropFilter: 'blur(20px) saturate(180%)',
                  WebkitBackdropFilter: 'blur(20px) saturate(180%)',
                  border: '1px solid rgba(255, 255, 255, 0.18)',
                  boxShadow: '0 8px 32px rgba(0, 0, 0, 0.12)',
                  color: '#192A56',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.015)'; e.currentTarget.style.boxShadow = '0 12px 40px rgba(0, 0, 0, 0.16)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.boxShadow = '0 8px 32px rgba(0, 0, 0, 0.12)'; }}
              >
                <span>Book a Service</span>
                <svg className="w-4 h-4 text-navy" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
                </svg>
              </a>
              <a
                href="/technician?tab=register"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenTechnician?.('register');
                }}
                className="inline-flex items-center justify-center px-6 py-3.5 rounded-2xl font-semibold text-sm sm:text-base min-h-[48px] transition-all duration-300 cursor-pointer"
                style={{
                  background: 'rgba(255, 255, 255, 0.4)',
                  backdropFilter: 'blur(20px) saturate(180%)',
                  WebkitBackdropFilter: 'blur(20px) saturate(180%)',
                  border: '1px solid rgba(255, 255, 255, 0.18)',
                  boxShadow: '0 8px 32px rgba(0, 0, 0, 0.08)',
                  color: '#192A56',
                }}
                onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.015)'; e.currentTarget.style.boxShadow = '0 12px 40px rgba(0, 0, 0, 0.12)'; }}
                onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.boxShadow = '0 8px 32px rgba(0, 0, 0, 0.08)'; }}
              >
                Join as a Technician
              </a>
            </div>

            <a
              href="/services"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy underline decoration-gold decoration-2 underline-offset-4 hover:decoration-navy transition-colors"
            >
              See everything we repair
              <span aria-hidden="true">&rarr;</span>
            </a>

            {/* Glass fact cards */}
            <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[
                { label: 'Pricing', value: 'On-site quote before work' },
                { label: 'Payment', value: 'Cash or UPI after completion' },
                { label: 'Support', value: 'Daily, 8:00 AM – 7:30 PM' },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-2xl p-4 transition-all duration-300"
                  style={{
                    background: 'rgba(255, 255, 255, 0.5)',
                    backdropFilter: 'blur(20px) saturate(180%)',
                    WebkitBackdropFilter: 'blur(20px) saturate(180%)',
                    border: '1px solid rgba(255, 255, 255, 0.18)',
                    boxShadow: '0 8px 32px rgba(0, 0, 0, 0.08)',
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.015)'; e.currentTarget.style.boxShadow = '0 12px 40px rgba(0, 0, 0, 0.12)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.boxShadow = '0 8px 32px rgba(0, 0, 0, 0.08)'; }}
                >
                  <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                    {item.label}
                  </dt>
                  <dd className="text-sm font-semibold text-navy leading-snug">
                    {item.value}
                  </dd>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column: Glass service selector */}
          <div className="lg:col-span-5 w-full">
            <div
              className="rounded-3xl p-6 sm:p-7 transition-all duration-300"
              style={{
                background: 'rgba(255, 255, 255, 0.65)',
                backdropFilter: 'blur(20px) saturate(180%)',
                WebkitBackdropFilter: 'blur(20px) saturate(180%)',
                border: '1px solid rgba(255, 255, 255, 0.18)',
                boxShadow: '0 8px 32px rgba(0, 0, 0, 0.12)',
                borderRadius: '24px',
              }}
            >
              <div className="flex items-baseline justify-between gap-4 pb-4 border-b border-slate-200/50">
                <div>
                  <h2 className="text-base font-bold text-navy">What needs fixing?</h2>
                  <p className="text-xs text-slate-600 mt-1">
                    Pick a trade to pre-fill your request.
                  </p>
                </div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Step 1 of 3
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
                {[
                  { category: 'Electrical Repairs' as ServiceCategory, desc: 'Electrical problem', label: 'Electrical', sub: 'Switches, fans, wiring and fittings' },
                  { category: 'Plumbing Repairs' as ServiceCategory, desc: 'Plumbing problem', label: 'Plumbing', sub: 'Taps, leaks, drains and tank fittings' },
                ].map((svc) => (
                  <button
                    key={svc.label}
                    type="button"
                    onClick={() => chooseService(svc.category, svc.desc)}
                    className="group rounded-2xl p-4 text-left transition-all duration-300 cursor-pointer"
                    style={{
                      background: 'rgba(255, 255, 255, 0.5)',
                      backdropFilter: 'blur(20px) saturate(180%)',
                      WebkitBackdropFilter: 'blur(20px) saturate(180%)',
                      border: '1px solid rgba(255, 255, 255, 0.18)',
                      boxShadow: '0 4px 16px rgba(0, 0, 0, 0.06)',
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.015)'; e.currentTarget.style.boxShadow = '0 8px 32px rgba(0, 0, 0, 0.12)'; e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.3)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.boxShadow = '0 4px 16px rgba(0, 0, 0, 0.06)'; e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.18)'; }}
                  >
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      {svc.label}
                    </span>
                    <span className="block text-sm font-bold text-navy mt-1 leading-snug">
                      {svc.sub}
                    </span>
                    <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-navy">
                      Start request
                      <span aria-hidden="true" className="transition-transform group-hover:translate-x-0.5">&rarr;</span>
                    </span>
                  </button>
                ))}
              </div>

              <ol className="mt-6 border-t border-slate-200/50 divide-y divide-slate-200/50">
                {[
                  { num: '01', title: 'Send the request', desc: 'choose the trade, date and time window, then add your address.' },
                  { num: '02', title: 'We call to coordinate', desc: 'our local desk confirms the visit with an approved technician.' },
                  { num: '03', title: 'Inspect, quote, repair', desc: 'you approve the on-site quote, then pay the technician directly.' },
                ].map((step) => (
                  <li key={step.num} className="flex gap-3 py-3.5">
                    <span className="text-xs font-bold text-slate-500 tabular-nums shrink-0 pt-0.5">{step.num}</span>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      <strong className="text-navy font-semibold">{step.title}</strong> &mdash; {step.desc}
                    </p>
                  </li>
                ))}
              </ol>

              <div className="mt-4 pt-4 border-t border-slate-200/50 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-slate-600">Prefer to talk it through?</span>
                <a
                  href="tel:+919491242781"
                  className="font-bold text-navy underline decoration-gold decoration-2 underline-offset-2 hover:decoration-navy transition-colors"
                >
                  +91 94912 42781
                </a>
              </div>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
};
path">
C:\Users\SATYANARAYANA\Documents\local-handy-man\src\components\Hero.tsx