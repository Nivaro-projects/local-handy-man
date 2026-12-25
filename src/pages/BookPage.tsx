import React, { useEffect, useState } from 'react';
import { Navbar } from '../components/Navbar';
import { BookingSection } from '../components/BookingSection';
import { Footer } from '../components/Footer';
import { LegalPolicyTab } from '../components/LegalPolicyModal';
import { BookingFormData, CustomerProfile, ServiceCategory } from '../types';
import { isSupabaseConfigured } from '../services/supabase';
import { authService } from '../services/authService';
import { customerService } from '../services/customerService';
import { SeoInput, useSeo } from '../lib/seo';

/** Short names used in older links. The form itself ignores a service that is not open. */
const SHORT_NAMES: Record<string, ServiceCategory> = {
  electrical: 'Electrical Repairs',
  plumbing: 'Plumbing Repairs',
};

const BOOK_SEO: SeoInput = {
  title: 'Book an Electrician or Plumber | Nivaro',
  description:
    'Book an approved local electrician or plumber in Chirala. Share your location, and we call to agree the time.',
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

  const [customer, setCustomer] = useState<CustomerProfile | null>(() => customerService.getCurrentCustomer());
  const configured = isSupabaseConfigured();

  useEffect(() => customerService.subscribe((c) => setCustomer(c ? { ...c } : null)), []);

  // Every booking belongs to an account. Signed-out visitors log in or sign up first, then come back here.
  useEffect(() => {
    if (customer || !configured) return;
    let left = false;
    void authService.restoreSession().finally(() => {
      if (left || customerService.getCurrentCustomer()) return;
      const next = `/book${window.location.search}`;
      window.history.replaceState({}, '', `/login?next=${encodeURIComponent(next)}`);
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    return () => {
      left = true;
    };
  }, [customer, configured]);

  // The chosen repair travels in the address, so it survives the login step.
  // Runs again on popstate, so a repair picked from the header search updates an open page.
  useEffect(() => {
    const hydrate = () => {
      const params = new URLSearchParams(window.location.search);
      const asked = (params.get('category') || '').slice(0, 60);
      const category = SHORT_NAMES[asked] ?? asked;
      const problem = (params.get('problem') || '').slice(0, 200);
      if (!category && !problem) return;
      setFormData((prev) => ({
        ...prev,
        serviceCategory: category || prev.serviceCategory,
        description: problem || prev.description,
      }));
    };
    hydrate();
    window.addEventListener('popstate', hydrate);
    return () => window.removeEventListener('popstate', hydrate);
  }, [setFormData]);

  return (
    <div className="nv-site min-h-screen flex flex-col bg-canvas text-ink overflow-x-clip">
      <Navbar onOpenCustomerAuth={onOpenCustomerAuth} onOpenCustomerDashboard={onOpenCustomerDashboard} />

      <main id="main-content" className="flex-grow">
        {!configured && (
          <p role="alert" className="max-w-xl mx-auto mt-8 px-4 sm:px-6 text-base text-ink">
            <strong className="font-semibold">Online booking is temporarily unavailable.</strong> The booking
            database is not configured here, so no request can be saved.
          </p>
        )}
        {customer ? (
          <BookingSection
            formData={formData}
            setFormData={setFormData}
            customer={customer}
            onOpenPrivacyPolicy={() => onOpenPolicy('privacy')}
            onOpenBookings={onOpenCustomerDashboard}
          />
        ) : (
          configured && (
            <p role="status" className="max-w-xl mx-auto px-4 sm:px-6 py-24 text-lg text-ink-secondary">
              Checking your account
            </p>
          )
        )}
      </main>

      <Footer
        onOpenCustomerAuth={onOpenCustomerAuth}
        onOpenCustomerDashboard={onOpenCustomerDashboard}
        onOpenPolicy={onOpenPolicy}
      />
    </div>
  );
};
