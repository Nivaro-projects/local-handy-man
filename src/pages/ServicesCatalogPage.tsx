import React from 'react';
import { Plus } from 'lucide-react';
import { Navbar } from '../components/Navbar';
import { Tilt3D } from '../components/ui/Tilt3D';
import { Services } from '../components/Services';
import { HowItWorks } from '../components/HowItWorks';
import { PlatformBenefits } from '../components/PlatformBenefits';
import { Footer } from '../components/Footer';
import { LegalPolicyTab } from '../components/LegalPolicyModal';
import { ServiceCategory } from '../types';
import {
  SITE,
  SeoInput,
  breadcrumbLd,
  businessLd,
  faqLd,
  serviceLd,
  useSeo,
} from '../lib/seo';

const FAQS = [
  {
    question: 'Which areas does Nivaro cover?',
    answer:
      'We currently dispatch electricians and plumbers across Paparajuthota, Perala, Kothapeta, Srinivas Colony and Vadarevu. If your street is just outside these neighbourhoods, email us to confirm before booking.',
  },
  {
    question: 'How is the price of a repair decided?',
    answer:
      'Every visit starts with an on-site physical inspection. The technician explains a clear quote covering labour and any required replacement parts before work begins. You settle directly with the technician after the job is completed.',
  },
  {
    question: 'Who are the technicians on Nivaro?',
    answer:
      'Technicians are local electricians and plumbers who register on Nivaro and are reviewed and approved by our team before they can take bookings. Each job is handled by an approved technician for your neighbourhood.',
  },
  {
    question: 'How do I book an electrician or plumber?',
    answer:
      'Choose the electrical or plumbing category, pick your preferred date and neighbourhood, and confirm your contact details. We assign an approved local technician who inspects the problem and shares a quote before starting the repair.',
  },
];

const CATALOG_SEO: SeoInput = {
  title: 'Electrician & Plumber Services | Nivaro',
  description:
    'Book an electrician or plumber for switchboards, fans, wiring, leaking taps, pipe joints and blocked drains. Approved local technicians, on-site quotes.',
  path: '/services',
  jsonLd: [
    businessLd(),
    ...serviceLd(),
    breadcrumbLd([
      { name: 'Home', path: '/' },
      { name: 'Services', path: '/services' },
    ]),
    faqLd(FAQS),
  ],
};

interface ServicesCatalogPageProps {
  onSelectService: (category: ServiceCategory, problemDescription?: string) => void;
  onOpenCustomerAuth: (mode?: 'login' | 'signup') => void;
  onOpenCustomerDashboard: () => void;
  onOpenPolicy: (tab: LegalPolicyTab) => void;
}

export const ServicesCatalogPage: React.FC<ServicesCatalogPageProps> = ({
  onSelectService,
  onOpenCustomerAuth,
  onOpenCustomerDashboard,
  onOpenPolicy,
}) => {
  useSeo(CATALOG_SEO);

  return (
    <div className="nv-site min-h-screen flex flex-col bg-surface text-ink overflow-x-clip">
      <Navbar
        onOpenCustomerAuth={onOpenCustomerAuth}
        onOpenCustomerDashboard={onOpenCustomerDashboard}
      />

      <main className="flex-grow">
        <section className="pt-10 md:pt-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <Tilt3D maxTilt={5} className="max-w-4xl">
            <h1 className="max-w-4xl text-4xl md:text-6xl font-semibold leading-[1.05]">
              Electrical and plumbing repairs, at home in Chirala
            </h1>
            <p className="mt-4 max-w-2xl text-lg md:text-xl text-ink-secondary leading-relaxed">
              There is no fixed price list, because the cost depends on the fault. The technician checks it
              first and quotes before starting. You pay after the job.
            </p>
            </Tilt3D>
          </div>
        </section>

        <Services onSelectService={onSelectService} />
        <HowItWorks />
        <PlatformBenefits />

        <section aria-labelledby="services-faq-heading" className="py-16 md:py-24 border-t border-hairline">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-12 gap-10 lg:gap-16">
            <Tilt3D maxTilt={8} className="lg:col-span-4">
              <h2 id="services-faq-heading" className="text-[28px] md:text-4xl font-semibold leading-tight">
                Common questions
              </h2>
              <a
                href={`mailto:${SITE.email}`}
                className="mt-6 inline-flex items-center h-12 px-6 rounded-lg border border-hairline text-base font-semibold hover:border-ink transition-colors"
              >
                Email {SITE.email}
              </a>
            </Tilt3D>
            <Tilt3D maxTilt={4} className="lg:col-span-8">
            <div className="border-t border-hairline">
              {FAQS.map((faq) => (
                <details key={faq.question} className="group border-b border-hairline">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-xl font-medium [&::-webkit-details-marker]:hidden">
                    {faq.question}
                    <Plus className="w-6 h-6 shrink-0 transition-transform duration-200 group-open:rotate-45" aria-hidden="true" />
                  </summary>
                  <p className="pb-6 pr-10 text-lg text-ink-secondary leading-relaxed max-w-prose">{faq.answer}</p>
                </details>
              ))}
            </div>
            </Tilt3D>
          </div>
        </section>
      </main>

      <Footer
        onOpenCustomerAuth={onOpenCustomerAuth}
        onOpenCustomerDashboard={onOpenCustomerDashboard}
        onOpenPolicy={onOpenPolicy}
      />
    </div>
  );
};
