import React from 'react';
import { Plus } from 'lucide-react';
import { ContactLink } from './ContactLink';
import { Pop3D, PopWords } from './ui/Pop3D';

export const HOME_FAQS = [
  {
    question: 'What can I book today?',
    answer:
      'Electrical and plumbing repairs at home in Chirala. AC repair and carpentry are coming later and cannot be booked yet.',
  },
  {
    question: 'How much will it cost?',
    answer:
      'We cannot give a fixed price online, because it depends on the fault. The technician checks it at your home and sends you one price for labour and parts. Work starts only after you agree. If you refuse, you pay the technician ₹99 for the visit.',
  },
  {
    question: 'When do I pay?',
    answer: 'After the job is done, directly to the technician. Nivaro does not take any advance payment.',
  },
  {
    question: 'Who comes to my home?',
    answer:
      'A local electrician or plumber who has registered with Nivaro and been approved by our team. You can see their name in your account once the visit is assigned.',
  },
  {
    question: 'How do I cancel?',
    answer:
      'Open the booking in your account and press Cancel. If a technician has already taken the job, report it from your account instead. Cancelling before the visit is free.',
  },
];

/** The questions and answers, on the home page and inside the customer's account. */
export const HelpAnswers: React.FC = () => (
  <>
    {HOME_FAQS.map((faq) => (
      <details key={faq.question} className="group border-b border-hairline">
        <summary className="nv-pop-area flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-xl font-medium text-ink [&::-webkit-details-marker]:hidden">
          <span className="nv-pop">{faq.question}</span>
          <Plus className="w-6 h-6 shrink-0 transition-transform duration-200 group-open:rotate-45" aria-hidden="true" />
        </summary>
        <p className="pb-6 pr-10 text-lg text-ink-secondary leading-relaxed max-w-prose">{faq.answer}</p>
      </details>
    ))}
  </>
);

export const TrustSupport: React.FC = () => (
  <section id="help" className="py-16 md:py-24 bg-surface border-t border-hairline">
    <Pop3D className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-10 lg:gap-16">
      <div className="lg:col-span-4">
        <h2 className="text-[28px] md:text-4xl font-semibold text-ink leading-tight"><PopWords text="Questions before you book" /></h2>
        <p className="mt-4 text-lg text-ink-secondary leading-relaxed">
          We answer every day from 8:00 AM to 7:30 PM.
        </p>
        <ContactLink className="mt-6 inline-flex items-center h-12 px-6 rounded-lg border border-hairline text-base font-semibold text-ink hover:border-ink transition-colors" />
      </div>
      <div className="lg:col-span-8 border-t border-hairline">
        <HelpAnswers />
      </div>
    </Pop3D>
  </section>
);
