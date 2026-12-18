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
  useEffect(() => {
    if (typeof window === 'undefined') return;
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
    <div className="min-h-screen flex flex-col bg-canvas text-ink font-sans overflow-x-hidden">
      <Navbar
        onOpenCustomerAuth={onOpenCustomerAuth}
        onOpenCustomerDashboard={onOpenCustomerDashboard}
      />

      <main id="main-content" className="flex-grow">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-2">
          <nav aria-label="Breadcrumb" className="mb-4">
            <ol className="flex flex-wrap items-center gap-2 text-xs font-semibold text-ink-secondary">
              <li>
                <a href="/" className="hover:text-ink transition-colors">
                  Home
                </a>
              </li>
              <li aria-hidden="true" className="text-ink-tertiary">
                /
              </li>
              <li aria-current="page" className="text-ink">
                Book a Service
              </li>
            </ol>
          </nav>

          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-ink">
            Book an Electrical or Plumbing Repair
          </h1>
          <p className="mt-2 text-sm sm:text-base text-ink-secondary max-w-2xl">
            Submit your repair request online. Approved local electricians and plumbers inspect the
            issue on site and share a clear quote before starting work.
          </p>

          {!configured && (
            <div
              role="alert"
              className="mt-5 p-4 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-sm"
            >
              <strong className="font-bold">Online booking is temporarily unavailable.</strong>{' '}
              The booking database is not configured in this environment. No request will be saved
              until live configuration is enabled.
            </div>
          )}

          {!customer && configured && (
            <div className="mt-5 p-4 rounded-xl border border-hairline bg-surface flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs sm:text-sm text-ink-secondary">
              <span>
                Have a Nivaro account? Sign in to track this request in your customer dashboard and
                return straight to your booking.
              </span>
              <a
                href={buildLoginReturnUrl()}
                onClick={handleSignInClick}
                className="shrink-0 inline-flex items-center justify-center px-4 py-2 rounded-lg bg-surface-elevated border border-hairline font-semibold text-ink hover:opacity-90 transition-opacity min-h-[40px]"
              >
                Sign In &amp; Continue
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
