import React from 'react';

const STEPS = [
  {
    number: '01',
    title: 'Send your request',
    description:
      'Choose electrical or plumbing, pick a preferred date and time window, and add your address.',
  },
  {
    number: '02',
    title: 'We coordinate the visit',
    description:
      'Our local desk confirms your request with a verified technician who calls you to confirm.',
  },
  {
    number: '03',
    title: 'Inspect, quote, and repair',
    description:
      'The technician examines the problem, explains the labour and parts cost, and completes the repair. You pay only after the work is done.',
  },
];

export const HowItWorks: React.FC = () => {
  return (
    <section id="how-it-works" className="py-20 md:py-28 bg-[#F5F5F7]">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          {/* Left: section heading and policy notes */}
          <div className="lg:col-span-4 lg:sticky lg:top-28">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#86868B] mb-3">
              How it works
            </p>
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-[-0.035em] text-[#1D1D1F] leading-tight mb-4">
              From request to repair in three steps.
            </h2>
            <p className="text-[15px] text-[#86868B] leading-relaxed mb-6">
              No call-centre runaround. A local desk coordinates the visit, and the technician who
              arrives quotes the job before starting any work.
            </p>

            <div className="space-y-3 border-t border-black/[0.06] pt-5 text-[13px] text-[#86868B]">
              <p className="flex items-start gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#34C759]" aria-hidden="true" />
                No advance booking or platform deposit.
              </p>
              <p className="flex items-start gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#34C759]" aria-hidden="true" />
                Pay the technician directly by cash or UPI after the work.
              </p>
              <p className="flex items-start gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#34C759]" aria-hidden="true" />
                Cancel free of charge before a technician is dispatched.
              </p>
            </div>

            <a
              href="#booking"
              className="mt-6 inline-flex items-center gap-1 text-[15px] font-medium text-[#0066CC] hover:underline underline-offset-4 transition-all"
            >
              <span>Start a booking</span>
              <span aria-hidden="true" className="transition-transform duration-300 group-hover:translate-x-0.5">
                &rsaquo;
              </span>
            </a>
          </div>

          {/* Right: numbered process */}
          <ol className="lg:col-span-8 divide-y divide-black/[0.06]">
            {STEPS.map((step) => (
              <li
                key={step.number}
                className="group grid grid-cols-[auto,1fr] gap-5 sm:gap-8 py-7 sm:py-8 transition-all duration-300"
              >
                <span className="text-3xl sm:text-4xl font-semibold tracking-[-0.035em] text-[#D2D2D7] tabular-nums leading-none pt-0.5 group-hover:text-[#0071E3] transition-colors duration-300">
                  {step.number}
                </span>
                <div>
                  <h3 className="text-base sm:text-lg font-semibold text-[#1D1D1F] mb-2 tracking-[-0.01em]">
                    {step.title}
                  </h3>
                  <p className="text-sm text-[#86868B] leading-relaxed max-w-2xl">
                    {step.description}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
};




