import React, { useEffect, useState } from 'react';
import { Navbar } from '../components/Navbar';
import { BookingSection } from '../components/BookingSection';
import { Footer } from '../components/Footer';
import { LegalPolicyTab } from '../components/LegalPolicyModal';
import { BookingFormData, CustomerProfile, Neighborhood, ServiceCategory } from '../types';
import { isSupabaseConfigured } from '../services/supabase';
import { customerService } from '../services/customerService';
import { SeoInput, useSeo } from '../lib/seo';

const VALID_CATEGORIES: ServiceCategory[] = ['Electrical Repairs', 'Plumbing Repairs'];
const VALID_NEIGHBORHOODS: Neighborhood[] = [
  'Paparajuthota',
  'Perala',
  'Kothapeta',
  'Srinivas Colony',
  'Vadarevu',
];

const BOOK_SEO: SeoInput = {
  title: 'Book an Electrician or Plumber | Nivaro',
  description:
    'Request an approved local electrician or plumber in Chirala. Choose your service category, locality, and preferred visit window.',
  path: '/book',
};

interface BookPageProps {
  formData: BookingFormData;
  setFormData: React.Dispatch<React.SetStateAction<BookingFormData>>;
  onOpenCustomerAuth: () => void;
  onOpenCustomerDashboard: () => void;
  onOpenPolicy: (tab: LegalPolicyTab) => void;
}

export const BookPage: React.FC<BookPageProps> = ({
  formData,
  setFormData,
  onOpenCustomerAuth,
  onOpenCustomerDashboard,
  onOpenPolicy,
}) => {
  useSeo(BOOK_SEO);

  const [customer, setCustomer] = useState<CustomerProfile | null>(() =>
    customerService.getCurrentCustomer()
  );
  const configured = isSupabaseConfigured();

  useEffect(() => {
    const unsub = customerService.subscribe((c) => {
      setCustomer(c ? { ...c } : null);
    });
    return () => unsub();
  }, []);

  // Hydrate service selection from URL query parameters on direct navigation or return from login.
  // Runs again on popstate, so a repair picked from the header search updates an open form.
  useEffect(() => {
    const hydrate = () => {
      const params = new URLSearchParams(window.location.search);
      const rawCategory = params.get('category');
      const rawProblem = params.get('problem');
      const rawNeighborhood = params.get('neighborhood');

      const category =
        rawCategory && VALID_CATEGORIES.includes(rawCategory as ServiceCategory)
          ? (rawCategory as ServiceCategory)
          : rawCategory === 'electrical'
          ? 'Electrical Repairs'
          : rawCategory === 'plumbing'
          ? 'Plumbing Repairs'
          : '';

      const neighborhood =
        rawNeighborhood && VALID_NEIGHBORHOODS.includes(rawNeighborhood as Neighborhood)
          ? (rawNeighborhood as Neighborhood)
          : '';

      if (category || rawProblem || neighborhood) {
        setFormData((prev) => ({
          ...prev,
          serviceCategory: category || prev.serviceCategory,
          description: rawProblem || prev.description,
          neighborhood: neighborhood || prev.neighborhood,
        }));
      }
    };
    hydrate();
    window.addEventListener('popstate', hydrate);
    return () => window.removeEventListener('popstate', hydrate);
  }, [setFormData]);

  // Pre-fill customer name/phone when signed in and fields are empty.
  useEffect(() => {
    if (!customer) return;
    setFormData((prev) => ({
      ...prev,
      fullName: prev.fullName || customer.fullName || '',
      phoneNumber: prev.phoneNumber || customer.phoneNumber || '',
    }));
  }, [customer, setFormData]);

  const buildLoginReturnUrl = () => {
    const params = new URLSearchParams();
    if (formData.serviceCategory) params.set('category', formData.serviceCategory);
    if (formData.description) params.set('problem', formData.description);
    if (formData.neighborhood) params.set('neighborhood', formData.neighborhood);
    const next = `/book${params.toString() ? `?${params.toString()}` : ''}`;
    return `/login?next=${encodeURIComponent(next)}`;
  };

  const handleSignInClick = (e: React.MouseEvent) => {
    e.preventDefault();
    const url = buildLoginReturnUrl();
    window.history.pushState({}, '', url);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  return (
    <div className="nv-site min-h-screen flex flex-col bg-canvas text-ink overflow-x-clip">
      <Navbar
        onOpenCustomerAuth={onOpenCustomerAuth}
        onOpenCustomerDashboard={onOpenCustomerDashboard}
      />

      <main id="main-content" className="flex-grow">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-2">
          <h1 className="text-4xl md:text-5xl font-semibold text-ink leading-tight">
            Book a repair visit
          </h1>
          <p className="mt-2 text-lg text-ink-secondary max-w-2xl leading-relaxed">
            Tell us the problem and when to come. The technician checks it at your home and quotes before
            starting. No advance payment.
          </p>

          {!configured && (
            <div
              role="alert"
              className="mt-5 p-4 rounded-xl border border-status-warning bg-surface text-ink text-sm"
            >
              <strong className="font-bold">Online booking is temporarily unavailable.</strong>{' '}
              The booking database is not configured in this environment. No request will be saved
              until live configuration is enabled.
            </div>
          )}

          {!customer && configured && (
            <div className="mt-5 p-4 rounded-xl border border-hairline bg-surface flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-base text-ink-secondary">
              <span>
                Log in to follow this visit from your account. You will come straight back here.
              </span>
              <a
                href={buildLoginReturnUrl()}
                onClick={handleSignInClick}
                className="shrink-0 inline-flex items-center justify-center px-4 py-2 rounded-lg bg-surface-elevated border border-hairline font-semibold text-ink hover:opacity-90 transition-opacity min-h-[40px]"
              >
                Log in and continue
              </a>
            </div>
          )}
        </div>

        <BookingSection
          formData={formData}
          setFormData={setFormData}
          onOpenPrivacyPolicy={() => onOpenPolicy('privacy')}
          hideHeader
        />
      </main>

      <Footer
        onOpenCustomerAuth={onOpenCustomerAuth}
        onOpenCustomerDashboard={onOpenCustomerDashboard}
        onOpenPolicy={onOpenPolicy}
      />
    </div>
  );
};
