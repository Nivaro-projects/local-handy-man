import React from 'react';
import { Mail, Clock, MapPin } from 'lucide-react';
import { Card } from './ui';

const FAQS = [
  {
    question: 'How does Nivaro work?',
    answer:
      'Submit your request with your Chirala area, service category (Electrical, Plumbing, AC Repair, or Carpentry), and preferred time slot. An approved local professional visits to inspect the issue, provides a clear quote before starting, and you settle directly after the job is done.',
  },
  {
    question: 'How do I book an electrician?',
    answer:
      'Select Electrical Repairs in the hero search bar or Services section, choose a common issue or describe your problem, pick your Chirala neighbourhood and date/time slot, and submit your request.',
  },
  {
    question: 'How do I book a plumber?',
    answer:
      'Select Plumbing Repairs in the hero search bar or Services section, choose your issue (such as a leaking tap, pipe joint, or drain clearing), confirm your address, and submit.',
  },
  {
    question: 'Can I also book AC repair or carpentry services?',
    answer:
      'Yes. Select AC Repair & Services or Carpentry Services in the hero search bar or Our Core Services section, review the covered subservices, and submit your preferred date and Chirala neighbourhood.',
  },
  {
    question: 'How does transparent pricing work?',
    answer:
      'There is no advance platform payment. The assigned professional inspects the problem on site and explains the labour and replacement-part quote before work begins. You pay only after approving the quote and completing the service.',
  },
  {
    question: 'How can I cancel a booking?',
    answer:
      'You can cancel free of charge from your Customer Dashboard before a professional is dispatched, or contact support if your visit is already scheduled.',
  },
  {
    question: 'How can I contact support?',
    answer:
      'Email us at contact@nivaro.in during operating hours (Daily, 8:00 AM to 7:30 PM) or raise a support ticket directly inside your Customer Dashboard for booking-specific help.',
  },
];

export const TrustSupport: React.FC = () => {
  return (
    <section id="help" className="py-16 md:py-24 bg-canvas border-b border-hairline">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16 items-start">

          {/* Left: Heading & genuine support desk card */}
          <div className="lg:col-span-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-secondary mb-3">
              Help &amp; Support
            </p>
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-3">
              Questions? We&rsquo;ve got answers.
            </h2>
            <p className="text-sm sm:text-base text-ink-secondary leading-relaxed mb-8">
              Everything below reflects how bookings, quotes, and support actually work on Nivaro.
            </p>

            <Card surface="elevated" className="p-6 space-y-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-secondary">
                Support Desk
              </p>

              <a
                href="mailto:contact@nivaro.in"
                className="flex items-center gap-2.5 text-base font-semibold text-ink hover:text-link transition-colors"
              >
                <Mail className="w-4 h-4 text-cta shrink-0" aria-hidden="true" />
                <span>contact@nivaro.in</span>
              </a>

              <dl className="space-y-3 pt-2 border-t border-hairline text-xs sm:text-sm">
                <div className="flex items-center justify-between gap-4">
                  <dt className="flex items-center gap-2 text-ink-secondary">
                    <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Hours</span>
                  </dt>
                  <dd className="font-semibold text-ink text-right">
                    Daily, 8:00 AM &ndash; 7:30 PM
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-4 border-t border-hairline/60 pt-3">
                  <dt className="flex items-center gap-2 text-ink-secondary">
                    <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Service Area</span>
                  </dt>
                  <dd className="font-semibold text-ink text-right">
                    Chirala, Andhra Pradesh
                  </dd>
                </div>
              </dl>

              <a
                href="mailto:contact@nivaro.in"
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-xl bg-ink text-surface font-semibold text-sm hover:opacity-90 transition-opacity min-h-[44px]"
              >
                Email Support Desk
              </a>
            </Card>
          </div>

          {/* Right: Accordion FAQ cards */}
          <div className="lg:col-span-7 space-y-3">
            {FAQS.map((faq) => (
              <details
                key={faq.question}
                className="group rounded-2xl border border-hairline bg-surface-elevated px-5 sm:px-6 transition-colors"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 sm:py-5 text-left text-sm sm:text-base font-semibold text-ink [&::-webkit-details-marker]:hidden">
                  <span>{faq.question}</span>
                  <span
                    aria-hidden="true"
                    className="w-7 h-7 rounded-full bg-surface-subtle border border-hairline flex items-center justify-center text-ink shrink-0 transition-transform duration-fast group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <p className="pb-5 pr-8 text-sm text-ink-secondary leading-relaxed">
                  {faq.answer}
                </p>
              </details>
            ))}
          </div>

        </div>
      </div>
    </section>
  );
};
