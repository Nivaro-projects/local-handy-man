import React from 'react';
import { ClipboardList, CalendarCheck2, Wrench, ArrowRight } from 'lucide-react';
import { Tilt3D } from './ui';

const STEPS = [
  {
    number: '01',
    title: 'Customer submits a service request',
    description:
      'Pick Electrical or Plumbing, describe the issue, and share your Chirala neighbourhood and street address.',
    icon: ClipboardList,
  },
  {
    number: '02',
    title: 'Nivaro confirms the request',
    description:
      'Our local desk reviews your request and coordinates with an approved technician near your area.',
    icon: CalendarCheck2,
  },
  {
    number: '03',
    title: 'Technician inspects the problem',
    description:
      'The assigned professional visits your home to inspect the fault before any work is quoted.',
    icon: Wrench,
  },
  {
    number: '04',
    title: 'Technician provides a quote',
    description:
      'You receive a clear on-site estimate covering labour and any required replacement parts.',
    icon: ClipboardList,
  },
  {
    number: '05',
    title: 'Customer approves the quote',
    description:
      'You review the quote and decide whether to proceed—no advance platform payment is required.',
    icon: CalendarCheck2,
  },
  {
    number: '06',
    title: 'Work begins',
    description:
      'Once you approve, the technician completes the repair and you settle directly after the job is done.',
    icon: Wrench,
  },
];

export const HowItWorks: React.FC = () => {
  return (
    <section id="how-it-works" className="py-16 md:py-24 bg-canvas border-b border-hairline">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-start">

          <div className="lg:col-span-5 lg:sticky lg:top-28">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-secondary mb-3">
              How Nivaro Works
            </p>
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-ink leading-tight mb-4">
              From request to doorstep repair in six simple steps.
            </h2>
            <p className="text-sm sm:text-base text-ink-secondary leading-relaxed mb-6">
              Simple online scheduling backed by local coordination. You approve the on-site quote
              before any repair begins.
            </p>
            <Tilt3D maxTilt={12} className="inline-block">
              <a
                href="#booking"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-black text-white text-sm font-semibold min-h-[44px]"
              >
                <span>Start a Booking</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </a>
            </Tilt3D>
          </div>

          <ol className="lg:col-span-7 space-y-3">
            {STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <li key={step.number}>
                  <Tilt3D maxTilt={6}>
                    <div className="grid grid-cols-[auto,1fr,auto] items-start gap-5 p-6 rounded-2xl bg-surface border border-hairline shadow-subtle">
                      <span className="text-2xl sm:text-3xl font-semibold tracking-tight text-ink-muted tabular-nums leading-none pt-1">
                        {step.number}
                      </span>
                      <div>
                        <h3 className="text-base sm:text-lg font-semibold text-ink mb-1.5">
                          {step.title}
                        </h3>
                        <p className="text-sm text-ink-secondary leading-relaxed max-w-xl">
                          {step.description}
                        </p>
                      </div>
                      <div className="hidden sm:flex w-10 h-10 rounded-xl bg-canvas border border-hairline items-center justify-center text-cta shrink-0">
                        <Icon className="w-4 h-4" aria-hidden="true" />
                      </div>
                    </div>
                  </Tilt3D>
                </li>
              );
            })}
          </ol>

        </div>
      </div>
    </section>
  );
};
