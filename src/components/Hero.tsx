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
    <section
      id="home"
      className="relative pt-20 pb-24 md:pt-28 md:pb-32 overflow-hidden bg-[#F5F5F7] text-[#1D1D1F] antialiased selection:bg-[#192A56] selection:text-white"
    >
      {/* Subtle Apple-style ambient background lighting */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div
          className="absolute -top-40 -left-40 w-[520px] h-[520px] rounded-full opacity-40 blur-[110px]"
          style={{ background: 'radial-gradient(circle, rgba(242,184,75,0.35) 0%, transparent 70%)' }}
        />
        <div
          className="absolute top-1/4 -right-48 w-[640px] h-[640px] rounded-full opacity-25 blur-[130px]"
          style={{ background: 'radial-gradient(circle, rgba(25,42,86,0.28) 0%, transparent 70%)' }}
        />
        <div
          className="absolute -bottom-32 left-1/3 w-[460px] h-[460px] rounded-full opacity-30 blur-[100px]"
          style={{ background: 'radial-gradient(circle, rgba(242,184,75,0.22) 0%, transparent 70%)' }}
        />
      </div>

      <div className="relative max-w-7xl mx-auto px-5 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          
          {/* Left Column: Apple Editorial Typography & Actions */}
          <div className="lg:col-span-7">
            {/* Eyebrow Pill */}
            <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white/70 backdrop-blur-md border border-white/80 shadow-[0_2px_10px_rgba(0,0,0,0.03)] mb-7">
              <span className="h-2 w-2 rounded-full bg-[#F2B84B] animate-pulse" aria-hidden="true" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#1D1D1F]/80">
                On-Demand Home Services
              </span>
            </div>

            {/* Display Headline */}
            <h1 className="text-4xl sm:text-6xl lg:text-[64px] font-semibold tracking-[-0.035em] text-[#1D1D1F] leading-[1.05] mb-6">
              Electricians &amp; plumbers.{' '}
              <span className="text-[#86868B]">Right in your area.</span>
            </h1>

            {/* Editorial Lead Copy */}
            <p className="text-lg sm:text-xl text-[#86868B] font-normal leading-[1.55] tracking-[-0.01em] max-w-xl mb-10">
              Book a home repair and an approved local technician will inspect the problem on site.
              Get a clear quote before work begins, and pay only after the job is done.
            </p>

            {/* Apple Pill Action Row */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 mb-7">
              <a
                href="#booking"
                className="inline-flex items-center justify-center gap-2.5 px-8 py-4 rounded-full font-medium text-[15px] bg-[#192A56] text-white shadow-[0_10px_25px_-5px_rgba(25,42,86,0.3)] hover:bg-[#192A56]/90 hover:scale-[1.015] active:scale-[0.99] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer"
              >
                <span>Book a Service</span>
                <svg
                  className="w-4 h-4 text-white/90"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
                </svg>
              </a>

              <a
                href="/technician?tab=register"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenTechnician?.('register');
                }}
                className="inline-flex items-center justify-center px-7 py-4 rounded-full font-medium text-[15px] text-[#1D1D1F] bg-white/75 backdrop-blur-xl border border-white/80 shadow-[0_4px_20px_rgba(0,0,0,0.04)] hover:bg-white hover:scale-[1.015] active:scale-[0.99] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer"
              >
                Join as a Technician
              </a>
            </div>

            {/* Secondary Link */}
            <a
              href="/services"
              className="group inline-flex items-center gap-1.5 text-sm font-medium text-[#192A56] hover:opacity-75 transition-opacity"
            >
              <span>Explore everything we repair</span>
              <span
                aria-hidden="true"
                className="transition-transform duration-300 group-hover:translate-x-1"
              >
                &rarr;
              </span>
            </a>

            {/* Mini Bento Trust Metrics */}
            <dl className="mt-12 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {[
                { label: 'Transparent Pricing', value: 'On-site quote before work' },
                { label: 'Simple Payment', value: 'Cash or UPI after completion' },
                { label: 'Local Support', value: 'Daily, 8:00 AM – 7:30 PM' },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-[22px] p-5 bg-white/65 backdrop-blur-xl border border-white/80 shadow-[0_4px_24px_rgba(0,0,0,0.03)] hover:bg-white/85 hover:-translate-y-0.5 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
                >
                  <dt className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#86868B] mb-1.5">
                    {item.label}
                  </dt>
                  <dd className="text-[14px] font-semibold text-[#1D1D1F] leading-snug tracking-[-0.01em]">
                    {item.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Right Column: Spatial Glass Service Selector Card */}
          <div className="lg:col-span-5 w-full">
            <div className="rounded-[32px] p-7 sm:p-8 bg-white/75 backdrop-blur-2xl saturate-150 border border-white/90 shadow-[0_24px_60px_rgba(0,0,0,0.06)]">
              
              {/* Card Header */}
              <div className="flex items-start justify-between gap-4 pb-5 border-b border-black/[0.06]">
                <div>
                  <h2 className="text-xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                    What needs fixing?
                  </h2>
                  <p className="text-xs text-[#86868B] mt-1">
                    Select a trade to pre-fill your repair request.
                  </p>
                </div>
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold tracking-wide bg-black/[0.04] text-[#86868B]">
                  Step 1 of 3
                </span>
              </div>

              {/* Interactive Trade Bento Tiles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mt-5">
                {[
                  {
                    category: 'Electrical Repairs' as ServiceCategory,
                    desc: 'Electrical problem',
                    label: 'Electrical',
                    sub: 'Switches, fans, wiring & fittings',
                    icon: (
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M13 10V3L4 14h7v7l9-11h-7z"
                      />
                    ),
                  },
                  {
                    category: 'Plumbing Repairs' as ServiceCategory,
                    desc: 'Plumbing problem',
                    label: 'Plumbing',
                    sub: 'Taps, leaks, drains & tank fittings',
                    icon: (
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z"
                      />
                    ),
                  },
                ].map((svc) => (
                  <button
                    key={svc.label}
                    type="button"
                    onClick={() => chooseService(svc.category, svc.desc)}
                    className="group relative rounded-[22px] p-5 text-left bg-white/70 hover:bg-white border border-black/[0.05] hover:border-[#192A56]/20 shadow-[0_2px_12px_rgba(0,0,0,0.02)] hover:shadow-[0_12px_28px_rgba(0,0,0,0.07)] hover:-translate-y-0.5 active:scale-[0.99] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#86868B]">
                          {svc.label}
                        </span>
                        <span className="w-7 h-7 rounded-full bg-[#192A56]/[0.06] text-[#192A56] flex items-center justify-center group-hover:bg-[#192A56] group-hover:text-white transition-colors duration-300">
                          <svg
                            className="w-3.5 h-3.5"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth="2"
                          >
                            {svc.icon}
                          </svg>
                        </span>
                      </div>
                      <span className="block text-[15px] font-semibold text-[#1D1D1F] leading-snug tracking-[-0.01em]">
                        {svc.sub}
                      </span>
                    </div>

                    <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#192A56]">
                      Start request
                      <span
                        aria-hidden="true"
                        className="transition-transform duration-300 group-hover:translate-x-1"
                      >
                        &rarr;
                      </span>
                    </span>
                  </button>
                ))}
              </div>

              {/* Clean Process Timeline */}
              <ol className="mt-6 pt-2 border-t border-black/[0.06] divide-y divide-black/[0.05]">
                {[
                  {
                    num: '01',
                    title: 'Send the request',
                    desc: 'Choose your trade, preferred time window, and address.',
                  },
                  {
                    num: '02',
                    title: 'We call to coordinate',
                    desc: 'Our local desk confirms your visit with a verified technician.',
                  },
                  {
                    num: '03',
                    title: 'Inspect, quote & repair',
                    desc: 'Approve the on-site quote first, then pay directly upon completion.',
                  },
                ].map((step) => (
                  <li key={step.num} className="flex items-start gap-3.5 py-3.5">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-black/[0.04] text-[11px] font-semibold text-[#86868B] tabular-nums shrink-0 mt-0.5">
                      {step.num}
                    </span>
                    <p className="text-xs text-[#86868B] leading-relaxed">
                      <strong className="text-[#1D1D1F] font-semibold">{step.title}.</strong>{' '}
                      {step.desc}
                    </p>
                  </li>
                ))}
              </ol>

              {/* Direct Call Footer Bar */}
              <div className="mt-4 pt-4 border-t border-black/[0.06] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#86868B]">Prefer to talk it through?</span>
                <a
                  href="tel:+919491242781"
                  className="inline-flex items-center gap-1.5 font-semibold text-[#192A56] hover:opacity-75 transition-opacity"
                >
                  <svg
                    className="w-3.5 h-3.5 text-[#F2B84B]"
                    fill="currentColor"
                    viewBox="0 0 20 20"
                    aria-hidden="true"
                  >
                    <path d="M2 3a1 1 0 011-1h2.153a1 1 0 01.986.836l.74 4.435a1 1 0 01-.54 1.06l-1.548.773a11.037 11.037 0 006.105 6.105l.774-1.548a1 1 0 011.059-.54l4.435.74a1 1 0 01.836.986V17a1 1 0 01-1 1h-2C7.82 18 2 12.18 2 5V3z" />
                  </svg>
                  <span>+91 94912 42781</span>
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