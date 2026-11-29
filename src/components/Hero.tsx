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
      className="relative pt-20 pb-24 md:pt-28 md:pb-32 overflow-hidden bg-[#F5F5F7] text-[#1D1D1F] antialiased selection:bg-[#0071E3] selection:text-white"
      style={{
        fontFamily:
          '-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", "Helvetica Neue", Arial, sans-serif',
      }}
    >
      {/* Subtle Apple-style cool ambient lighting */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div
          className="absolute -top-40 -left-40 w-[520px] h-[520px] rounded-full opacity-35 blur-[120px]"
          style={{ background: 'radial-gradient(circle, rgba(0,113,227,0.18) 0%, transparent 70%)' }}
        />
        <div
          className="absolute top-1/4 -right-48 w-[640px] h-[640px] rounded-full opacity-30 blur-[140px]"
          style={{ background: 'radial-gradient(circle, rgba(134,134,139,0.20) 0%, transparent 70%)' }}
        />
        <div
          className="absolute -bottom-32 left-1/3 w-[460px] h-[460px] rounded-full opacity-25 blur-[110px]"
          style={{ background: 'radial-gradient(circle, rgba(0,113,227,0.14) 0%, transparent 70%)' }}
        />
      </div>

      <div className="relative max-w-7xl mx-auto px-5 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          
          {/* Left Column: Apple Editorial Typography & Actions */}
          <div className="lg:col-span-7">
            {/* Eyebrow Pill with Apple System Green indicator */}
            <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-white/80 backdrop-blur-md border border-black/[0.06] shadow-[0_2px_10px_rgba(0,0,0,0.02)] mb-7">
              <span className="h-2 w-2 rounded-full bg-[#34C759]" aria-hidden="true" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#1D1D1F]">
                On-Demand Home Services
              </span>
            </div>

            {/* Display Headline (#1D1D1F primary + #86868B secondary) */}
            <h1 className="text-4xl sm:text-6xl lg:text-[64px] font-semibold tracking-[-0.035em] text-[#1D1D1F] leading-[1.05] mb-6">
              Electricians &amp; plumbers.{' '}
              <span className="text-[#86868B]">Right in your area.</span>
            </h1>

            {/* Editorial Lead Copy */}
            <p className="text-lg sm:text-xl text-[#86868B] font-normal leading-[1.55] tracking-[-0.01em] max-w-xl mb-10">
              Book a home repair and an approved local technician will inspect the problem on site.
              Get a clear quote before work begins, and pay only after the job is done.
            </p>

            {/* Apple Pill Action Row (#0071E3 primary button) */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 mb-7">
              <a
                href="#booking"
                className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-full font-medium text-[15px] bg-[#0071E3] text-white shadow-[0_4px_14px_rgba(0,113,227,0.3)] hover:bg-[#0077ED] active:bg-[#0068D1] hover:scale-[1.01] active:scale-[0.99] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer"
              >
                <span>Book a Service</span>
                <svg
                  className="w-4 h-4 text-white"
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
                className="inline-flex items-center justify-center px-7 py-3.5 rounded-full font-medium text-[15px] text-[#0066CC] bg-white/80 backdrop-blur-xl border border-black/[0.08] shadow-[0_2px_12px_rgba(0,0,0,0.03)] hover:bg-white hover:text-[#0071E3] hover:scale-[1.01] active:scale-[0.99] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer"
              >
                Join as a Technician
              </a>
            </div>

            {/* Apple Interactive Link (#0066CC with chevron) */}
            <a
              href="/services"
              className="group inline-flex items-center gap-1 text-[15px] font-normal text-[#0066CC] hover:underline underline-offset-4 transition-all"
            >
              <span>See everything we repair</span>
              <span
                aria-hidden="true"
                className="transition-transform duration-300 group-hover:translate-x-0.5"
              >
                &rsaquo;
              </span>
            </a>

            {/* Mini Bento Trust Metrics */}
            <dl className="mt-12 grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {[
                { label: 'Pricing', value: 'On-site quote before work' },
                { label: 'Payment', value: 'Cash or UPI after completion' },
                { label: 'Support', value: 'Daily, 8:00 AM – 7:30 PM' },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-[22px] p-5 bg-white/75 backdrop-blur-xl border border-black/[0.06] shadow-[0_4px_20px_rgba(0,0,0,0.03)] hover:bg-white hover:-translate-y-0.5 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]"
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
            <div className="rounded-[28px] p-7 sm:p-8 bg-white/80 backdrop-blur-2xl saturate-150 border border-black/[0.06] shadow-[0_20px_50px_rgba(0,0,0,0.06)]">
              
              {/* Card Header */}
              <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#D2D2D7]/60">
                <div>
                  <h2 className="text-xl font-semibold tracking-[-0.02em] text-[#1D1D1F]">
                    What needs fixing?
                  </h2>
                  <p className="text-xs text-[#86868B] mt-1">
                    Pick a trade to pre-fill your request.
                  </p>
                </div>
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold tracking-wide bg-[#F5F5F7] text-[#86868B]">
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
                    className="group relative rounded-[22px] p-5 text-left bg-[#F5F5F7]/70 hover:bg-white border border-black/[0.05] hover:border-[#0071E3]/30 shadow-[0_2px_10px_rgba(0,0,0,0.01)] hover:shadow-[0_12px_28px_rgba(0,0,0,0.06)] hover:-translate-y-0.5 active:scale-[0.99] transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] cursor-pointer flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[#86868B]">
                          {svc.label}
                        </span>
                        <span className="w-7 h-7 rounded-full bg-[#0071E3]/10 text-[#0071E3] flex items-center justify-center group-hover:bg-[#0071E3] group-hover:text-white transition-colors duration-300">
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

                    <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-[#0066CC] group-hover:underline">
                      Start request
                      <span
                        aria-hidden="true"
                        className="transition-transform duration-300 group-hover:translate-x-0.5"
                      >
                        &rsaquo;
                      </span>
                    </span>
                  </button>
                ))}
              </div>

              {/* Clean Process Timeline */}
              <ol className="mt-6 pt-2 border-t border-[#D2D2D7]/60 divide-y divide-[#D2D2D7]/50">
                {[
                  {
                    num: '01',
                    title: 'Send the request',
                    desc: 'Choose the trade, date and time window, then add your address.',
                  },
                  {
                    num: '02',
                    title: 'We call to coordinate',
                    desc: 'Our local desk confirms the visit with an approved technician.',
                  },
                  {
                    num: '03',
                    title: 'Inspect, quote, repair',
                    desc: 'Approve the on-site quote first, then pay the technician directly.',
                  },
                ].map((step) => (
                  <li key={step.num} className="flex items-start gap-3.5 py-3.5">
                    <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#F5F5F7] text-[11px] font-semibold text-[#86868B] tabular-nums shrink-0 mt-0.5">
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
              <div className="mt-4 pt-4 border-t border-[#D2D2D7]/60 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#86868B]">Prefer to talk it through?</span>
                <a
                  href="tel:+919491242781"
                  className="inline-flex items-center gap-1.5 font-medium text-[#0066CC] hover:underline"
                >
                  <svg
                    className="w-3.5 h-3.5 text-[#0071E3]"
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

