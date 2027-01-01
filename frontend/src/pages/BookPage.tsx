import React, { useEffect, useLayoutEffect, useState } from 'react';
import { Navbar } from '../components/Navbar';
import { BookingSection } from '../components/BookingSection';
import { Footer } from '../components/Footer';
import { useCart } from '../context/CartContext';
import { requestedItem } from '../services/repairCatalog';
import { isOpenService, loadServices } from '../services/serviceCatalog';
import { CustomerProfile, ServiceCategory } from '../types';
import { isSupabaseConfigured } from '../services/supabase';
import { authService } from '../services/authService';
import { clearCachedCustomerData } from '../services/clearCachedData';
import { customerService } from '../services/customerService';
import { SeoInput, useSeo } from '../lib/seo';

/** Short names used in older links. */
const SHORT_NAMES: Record<string, ServiceCategory> = {
  electrical: 'Electrical Repairs',
  plumbing: 'Plumbing Repairs',
};

const BOOK_SEO: SeoInput = {
  title: 'Book an Electrician or Plumber in Chirala | Nivaro',
  description:
    'Book an approved local electrician or plumber in Chirala, Andhra Pradesh. Share your location, and we call to agree the time.',
  path: '/book',
  // Signed-out visitors cannot use this page, so a search result must not open it.
  noindex: true,
};

interface BookPageProps {
  onOpenCustomerAuth: () => void;
  onOpenCustomerDashboard: () => void;
}

export const BookPage: React.FC<BookPageProps> = ({
  onOpenCustomerAuth,
  onOpenCustomerDashboard,
}) => {
  useSeo(BOOK_SEO);
  const { items, addOnce } = useCart();

  const [customer, setCustomer] = useState<CustomerProfile | null>(() => customerService.getCurrentCustomer());
  const configured = isSupabaseConfigured();
  // Signed in, but with no customer account: a technician or an admin.
  const [notCustomer, setNotCustomer] = useState(false);

  // Came from Google, a shared link or a typed address, with nothing chosen yet.
  const [justArrived] = useState(
    () =>
      !document.referrer.startsWith(`${window.location.origin}/`) &&
      !items.length &&
      !new URLSearchParams(window.location.search).get('category')
  );

  useEffect(() => customerService.subscribe((c) => setCustomer(c ? { ...c } : null)), []);

  const goToLogin = () => {
    const next = `/book${window.location.search}`;
    window.history.replaceState({}, '', `/login?next=${encodeURIComponent(next)}`);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  const switchAccount = async () => {
    clearCachedCustomerData();
    await customerService.logout();
    goToLogin();
  };

  // Every booking belongs to an account. Signed-out visitors log in or sign up first, then come back here.
  // Somebody new to Nivaro sees the home page before being asked to log in.
  useEffect(() => {
    if (customer || !configured) return;
    let left = false;
    void authService.restoreSession().finally(() => {
      if (left || customerService.getCurrentCustomer()) return;
      // The login page sends anybody already signed in straight back here, so going there would never end.
      if (authService.getCurrentUser()) setNotCustomer(true);
      else if (justArrived) {
        window.history.replaceState({}, '', '/');
        window.dispatchEvent(new PopStateEvent('popstate'));
      } else goToLogin();
    });
    return () => {
      left = true;
    };
  }, [customer, configured]);

  // A repair chosen elsewhere arrives in the address and moves into the cart, which outlives the login.
  // The address is cleaned, so a reload does not add it twice.
  // Runs again on popstate, so a repair picked from the header search updates an open page.
  useLayoutEffect(() => {
    const hydrate = () => {
      const params = new URLSearchParams(window.location.search);
      const asked = (params.get('category') || '').slice(0, 60);
      const category = SHORT_NAMES[asked] ?? asked;
      const problem = (params.get('problem') || '').trim().slice(0, 150);
      if (!category) return;
      window.history.replaceState({}, '', '/book');
      const add = () => isOpenService(category) && addOnce(requestedItem(category, problem));
      // A service the admin added is only known once the list has loaded.
      if (!add()) void loadServices().then(add, () => undefined);
    };
    hydrate();
    window.addEventListener('popstate', hydrate);
    return () => window.removeEventListener('popstate', hydrate);
  }, [addOnce]);

  return (
    <div className="nv-site min-h-screen flex flex-col bg-canvas text-ink overflow-x-clip">
      <Navbar compact onOpenCustomerAuth={onOpenCustomerAuth} onOpenCustomerDashboard={onOpenCustomerDashboard} />

      <main id="main-content" className="flex-grow">
        {!configured && (
          <p role="alert" className="max-w-xl mx-auto mt-8 px-4 sm:px-6 text-base text-ink">
            <strong className="font-semibold">Online booking is temporarily unavailable.</strong> The booking
            database is not configured here, so no request can be saved.
          </p>
        )}
        {customer ? (
          <BookingSection
            customer={customer}
            onOpenBookings={onOpenCustomerDashboard}
          />
        ) : notCustomer ? (
          <section className="max-w-xl mx-auto px-4 sm:px-6 pt-8 md:pt-14 pb-20">
            <h1 className="text-4xl md:text-5xl font-semibold text-ink leading-tight">You need a customer account</h1>
            <p className="mt-3 text-lg text-ink-secondary leading-relaxed">
              You are signed in with a technician or staff account, which cannot book a repair. Log out, then log in
              or sign up as a customer. We keep the repair you chose.
            </p>
            <button
              type="button"
              onClick={() => void switchAccount()}
              className="mt-8 h-12 px-6 rounded-full bg-primary text-on-primary text-base font-semibold hover:bg-primary-hover transition-colors cursor-pointer"
            >
              Log out and continue
            </button>
          </section>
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
      />
    </div>
  );
};
