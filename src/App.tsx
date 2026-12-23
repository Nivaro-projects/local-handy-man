import React, { useState, useEffect, Suspense, lazy } from 'react';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { Services } from './components/Services';
import { HowItWorks } from './components/HowItWorks';
import { PlatformBenefits } from './components/PlatformBenefits';
import { MyBookingsPreview } from './components/MyBookingsPreview';
import { TrustSupport } from './components/TrustSupport';
import { TechnicianJoinSection } from './components/TechnicianJoinSection';
import { Footer } from './components/Footer';
import { BottomDock } from './components/BottomDock';
import { NotFound } from './components/NotFound';
import { CustomerAuthModal } from './components/CustomerAuthModal';
import { LoginPage } from './components/LoginPage';
import { LegalPolicyModal, LegalPolicyTab } from './components/LegalPolicyModal';
import { CookieBanner } from './components/CookieBanner';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SupabaseStatusBanner } from './components/SupabaseStatusBanner';
import { BookingFormData, ServiceCategory } from './types';
import { authService } from './services/authService';
import { customerService } from './services/customerService';
import { isSupabaseConfigured } from './services/supabase';
import { SeoInput, businessLd, serviceLd, useSeo, websiteLd } from './lib/seo';
import { ThemeProvider } from './context/ThemeContext';
import { PageSkeleton } from './components/ui/Skeleton';
import { OfflineBanner } from './components/ui/OfflineState';
import { useNetworkStatus } from './hooks/useNetworkStatus';

// Lazy-load heavy components for better initial load performance
const AdminDashboard = lazy(() => import('./components/AdminDashboard').then(m => ({ default: m.AdminDashboard })));
const TechnicianPortal = lazy(() => import('./components/TechnicianPortal').then(m => ({ default: m.TechnicianPortal })));
const CustomerDashboard = lazy(() => import('./components/CustomerDashboard').then(m => ({ default: m.CustomerDashboard })));
const ServicesCatalogPage = lazy(() => import('./pages/ServicesCatalogPage').then(m => ({ default: m.ServicesCatalogPage })));
const BookPage = lazy(() => import('./pages/BookPage').then(m => ({ default: m.BookPage })));
const AcceptInvitePage = lazy(() => import('./pages/AcceptInvitePage').then(m => ({ default: m.AcceptInvitePage })));

const HOME_SEO: SeoInput = {
  title: 'Electrician & Plumber at Your Doorstep | Nivaro Home Services',
  description:
    'Book an approved electrician or plumber. On-site estimates before work, local technicians and doorstep repairs for switches, fans, wiring, taps, leaks and blocked drains.',
  path: '/',
  jsonLd: [businessLd(), ...serviceLd(), websiteLd()],
};

// Private shells and unknown paths stay out of the index.
const PRIVATE_SEO: SeoInput = {
  title: 'Nivaro | Account Access',
  path: '/',
  noindex: true,
};

const NOT_FOUND_SEO: SeoInput = {
  title: '404 – Page Not Found | Nivaro',
  description: 'The requested page could not be found on Nivaro.',
  path: '/404',
  noindex: true,
};

const getSafeReturnPath = (): string | null => {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const next = params.get('next') || params.get('redirect') || '';
  if (!next || !next.startsWith('/') || next.startsWith('//') || next.includes('\\')) return null;
  try {
    const parsed = new URL(next, window.location.origin);
    if (parsed.origin !== window.location.origin) return null;
    if (parsed.pathname !== '/book' && parsed.pathname !== '/book/' && parsed.pathname !== '/customer') {
      return null;
    }
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return null;
  }
};

export const AppContent: React.FC = () => {
  const [currentPath, setCurrentPath] = useState<string>(window.location.pathname);
  const [currentHash, setCurrentHash] = useState<string>(window.location.hash);
  const { isOffline, isRetrying, errorMessage: offlineMessage, retry: retryNetwork } = useNetworkStatus();
  const [customerAuthOpen, setCustomerAuthOpen] = useState<boolean>(false);
  const [customerAuthMode, setCustomerAuthMode] = useState<'login' | 'signup'>(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('mode=signup')) {
      return 'signup';
    }
    return 'login';
  });
  const [showCustomerDashboard, setShowCustomerDashboard] = useState<boolean>(false);
  const [activePolicyTab, setActivePolicyTab] = useState<LegalPolicyTab | null>(null);
  const [technicianInitialTab, setTechnicianInitialTab] = useState<'login' | 'register'>(() => {
    if (typeof window !== 'undefined') {
      const search = window.location.search;
      const hash = window.location.hash;
      if (search.includes('tab=register') || search.includes('register') || hash.includes('register')) {
        return 'register';
      }
    }
    return 'login';
  });
  const [formData, setFormData] = useState<BookingFormData>({
    fullName: '',
    phoneNumber: '',
    serviceCategory: '',
    neighborhood: '',
    address: '',
    description: '',
    preferredDate: '',
    timeSlot: '',
    serviceRating: 0,
  });

  // Simple router logic: handle path changes, hash changes, admin & 404
  useEffect(() => {
    const handleLocationChange = () => {
      setCurrentPath(window.location.pathname);
      setCurrentHash(window.location.hash);
      if (window.location.search.includes('mode=signup')) {
        setCustomerAuthMode('signup');
      } else if (window.location.pathname.startsWith('/login')) {
        setCustomerAuthMode('login');
      }
      if (window.location.search.includes('tab=register') || window.location.search.includes('register')) {
        setTechnicianInitialTab('register');
      } else if (window.location.pathname.startsWith('/technician')) {
        setTechnicianInitialTab('login');
      }
    };
    window.addEventListener('popstate', handleLocationChange);
    window.addEventListener('hashchange', handleLocationChange);
    return () => {
      window.removeEventListener('popstate', handleLocationChange);
      window.removeEventListener('hashchange', handleLocationChange);
    };
  }, []);

  // Resolve section hashes after React mounts; the browser resolves them too early.
  useEffect(() => {
    const id = window.location.hash.replace('#', '');
    const sectionIds = ['home', 'services', 'how-it-works', 'benefits', 'my-bookings', 'booking', 'help', 'technicians'];
    if (!sectionIds.includes(id)) return;
    const timer = window.setTimeout(() => {
      const target = document.getElementById(id);
      if (!target) return;
      const header = document.querySelector('header');
      const offset = header instanceof HTMLElement ? header.offsetHeight : 0;
      window.scrollTo({ top: target.getBoundingClientRect().top + window.scrollY - offset, behavior: 'auto' });
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  // Determine if URL contains password recovery tokens, authorization code, or error states
  const isRecoveryParam = 
    typeof window !== 'undefined' && 
    (window.location.search.includes('code=') || 
     window.location.search.includes('type=recovery') || 
     window.location.hash.includes('type=recovery') ||
     window.location.search.includes('error=') ||
     window.location.hash.includes('error=') ||
     authService.isRecoveryMode());

  // Determine if on technician route
  const isTechnician = 
    currentPath === '/technician' || 
    currentPath === '/technician/' || 
    currentPath.startsWith('/technician') ||
    currentHash === '#technician';

  // Determine if on customer account route
  const isCustomer = 
    currentPath === '/customer' || 
    currentPath === '/customer/' || 
    currentPath.startsWith('/customer') ||
    currentHash === '#customer';

  // Determine if on customer login route
  const isLogin = 
    currentPath === '/login' || 
    currentPath === '/login/' || 
    currentPath.startsWith('/login') ||
    currentHash === '#login';

  // Determine if on the public services catalog route
  const isServices = currentPath === '/services' || currentPath === '/services/';

  // Determine if on the dedicated booking route
  const isBook = currentPath === '/book' || currentPath === '/book/' || currentPath.startsWith('/book/');

  // Determine if on accept-invite route
  const isAcceptInvite = currentPath === '/accept-invite' || currentPath === '/accept-invite/';

  // Determine if on admin route
  const isAdmin = 
    currentPath === '/admin' || 
    currentPath === '/admin/' || 
    currentPath.startsWith('/admin') ||
    currentPath === '/reset-password' ||
    currentPath === '/admin/reset-password' ||
    currentHash === '#admin' ||
    (isRecoveryParam && !isTechnician && !isCustomer);

  // Determine if on valid homepage route
  const isHome = 
    isAdmin ||
    isTechnician ||
    isCustomer ||
    isLogin ||
    isBook ||
    currentPath === '/' || 
    currentPath === '' || 
    currentPath.endsWith('index.html');

  // /services and /book own their own metadata; private shells and 404 get route-specific titles + noindex.
  const routeSeo: SeoInput | null =
    isServices || isBook
      ? null
      : isAdmin
      ? { ...PRIVATE_SEO, title: 'Admin Console | Nivaro', path: '/admin' }
      : isTechnician
      ? { ...PRIVATE_SEO, title: 'Technician Portal | Nivaro', path: '/technician' }
      : isCustomer
      ? { ...PRIVATE_SEO, title: 'My Account | Nivaro', path: '/customer' }
      : isLogin
      ? { ...PRIVATE_SEO, title: 'Sign In | Nivaro', path: '/login' }
      : !isHome
      ? NOT_FOUND_SEO
      : HOME_SEO;
  useSeo(routeSeo);

  const handleGoHome = () => {
    window.history.pushState({}, '', '/');
    setCurrentPath('/');
    setCurrentHash('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenCustomerLogin = (mode: 'login' | 'signup' = 'login') => {
    const targetUrl = mode === 'signup' ? '/login?mode=signup' : '/login';
    window.history.pushState({}, '', targetUrl);
    setCurrentPath('/login');
    setCurrentHash('');
    setCustomerAuthMode(mode);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenTechnician = (tab: 'login' | 'register' = 'login') => {
    window.history.pushState({}, '', tab === 'register' ? '/technician?tab=register' : '/technician');
    setCurrentPath('/technician');
    setCurrentHash('');
    setTechnicianInitialTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectService = (category: ServiceCategory, problemDescription?: string) => {
    if (category !== 'Electrical Repairs' && category !== 'Plumbing Repairs') {
      return;
    }
    const defaultDesc =
      category === 'Electrical Repairs' ? 'Electrical problem' : 'Plumbing problem';

    setFormData((prev) => {
      const targetDesc = problemDescription || defaultDesc;
      const isKnownDefault = [
        '',
        'Electrical problem',
        'Plumbing problem',
        'Fan is not working',
        'Switch or socket is not working',
        'Water leakage problem',
        'Tap repair required',
        'AC service or repair required',
        'Carpentry service or repair required',
      ].includes(prev.description.trim());

      return {
        ...prev,
        serviceCategory: category,
        description: isKnownDefault ? targetDesc : prev.description,
      };
    });
  };

  const handleGoToBooking = (category?: ServiceCategory, problemDescription?: string) => {
    const params = new URLSearchParams();
    if (category) params.set('category', category);
    if (problemDescription) params.set('problem', problemDescription);
    const url = `/book${params.toString() ? `?${params.toString()}` : ''}`;
    // Booking needs an account. Signed-out customers log in or sign up first and come straight back.
    const needsLogin = isSupabaseConfigured() && !customerService.getCurrentCustomer();
    window.history.pushState({}, '', needsLogin ? `/login?next=${encodeURIComponent(url)}` : url);
    if (needsLogin) setCustomerAuthMode('login');
    setCurrentPath(needsLogin ? '/login' : '/book');
    setCurrentHash('');
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleSelectServiceFromCatalog = (category: ServiceCategory, problemDescription?: string) => {
    handleSelectService(category, problemDescription);
    handleGoToBooking(category, problemDescription);
  };

  if (isAdmin) {
    return (
      <Suspense fallback={<PageSkeleton variant="dashboard" />}>
        <AdminDashboard onBackToHome={handleGoHome} />
      </Suspense>
    );
  }

  if (isTechnician) {
    return (
      <Suspense fallback={<PageSkeleton variant="dashboard" />}>
        <TechnicianPortal 
          onBackToHome={handleGoHome} 
          initialTab={technicianInitialTab} 
        />
      </Suspense>
    );
  }

  if (isCustomer || showCustomerDashboard) {
    return (
      <Suspense fallback={<PageSkeleton variant="dashboard" />}>
        <CustomerDashboard
          onBackToHome={() => {
            setShowCustomerDashboard(false);
            handleGoHome();
          }}
          onOpenBooking={() => {
            setShowCustomerDashboard(false);
            handleGoToBooking();
          }}
        />
      </Suspense>
    );
  }

  if (isLogin) {
    return (
      <LoginPage
        initialMode={customerAuthMode}
        onBackToHome={handleGoHome}
        onLoginSuccess={() => {
          const next = getSafeReturnPath();
          if (next) {
            window.history.pushState({}, '', next);
            setCurrentPath(new URL(next, window.location.origin).pathname);
            setCurrentHash('');
            window.scrollTo({ top: 0, behavior: 'smooth' });
            return;
          }
          window.history.pushState({}, '', '/customer');
          setCurrentPath('/customer');
          setShowCustomerDashboard(true);
        }}
        onBookService={() => handleGoToBooking()}
      />
    );
  }

  if (isAcceptInvite) {
    return (
      <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><div className="animate-spin rounded-full h-8 w-8 border-4 border-brand border-t-transparent" /></div>}>
        <AcceptInvitePage onBackToHome={handleGoHome} />
      </Suspense>
    );
  }

  if (isBook) {
    return (
      <>
        <Suspense fallback={<PageSkeleton variant="home" />}>
          <BookPage
            formData={formData}
            setFormData={setFormData}
            onOpenCustomerAuth={handleOpenCustomerLogin}
            onOpenCustomerDashboard={() => setShowCustomerDashboard(true)}
            onOpenPolicy={setActivePolicyTab}
          />
        </Suspense>
        <CookieBanner onOpenPolicy={(tab) => setActivePolicyTab(tab)} />
        <LegalPolicyModal
          isOpen={activePolicyTab !== null}
          activeTab={activePolicyTab || 'privacy'}
          onTabChange={setActivePolicyTab}
          onClose={() => setActivePolicyTab(null)}
        />
      </>
    );
  }

  if (isServices) {
    return (
      <>
        <Suspense fallback={<PageSkeleton variant="services" />}>
          <ServicesCatalogPage
            onSelectService={handleSelectServiceFromCatalog}
            onOpenCustomerAuth={handleOpenCustomerLogin}
            onOpenCustomerDashboard={() => setShowCustomerDashboard(true)}
            onOpenPolicy={setActivePolicyTab}
          />
        </Suspense>
        <BottomDock
          active="services"
          onBook={() => handleGoToBooking()}
          onOpenCustomerAuth={() => handleOpenCustomerLogin()}
          onOpenCustomerDashboard={() => setShowCustomerDashboard(true)}
        />
        <CookieBanner onOpenPolicy={(tab) => setActivePolicyTab(tab)} />
        <LegalPolicyModal
          isOpen={activePolicyTab !== null}
          activeTab={activePolicyTab || 'privacy'}
          onTabChange={setActivePolicyTab}
          onClose={() => setActivePolicyTab(null)}
        />
      </>
    );
  }

  if (!isHome) {
    return <NotFound onGoHome={handleGoHome} />;
  }

  return (
    <div className="nv-site min-h-screen flex flex-col bg-surface text-ink overflow-x-clip">
      {/* Skip to main content link for accessibility */}
      <a 
        href="#main-content" 
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:p-4 focus:bg-primary focus:text-on-primary focus:top-2 focus:left-2"
      >
        Skip to main content
      </a>
      
      {/* Navigation Bar */}
      <Navbar 
        onOpenCustomerAuth={handleOpenCustomerLogin}
        onOpenCustomerDashboard={() => setShowCustomerDashboard(true)}
      />

      {/* Offline / Retry Banner */}
      {(isOffline || isRetrying) && (
        <OfflineBanner
          variant={isServices ? 'services' : isAdmin || isTechnician || isCustomer ? 'dashboard' : 'home'}
          message={offlineMessage}
          isRetrying={isRetrying}
          onRetry={retryNetwork}
        />
      )}

      {/* Supabase Status Banner */}
      <SupabaseStatusBanner />

      <main id="main-content" className="flex-grow">
        {/* Section 1: Hero */}
        <Hero
          onSelectService={handleSelectServiceFromCatalog}
          onStartBooking={() => handleGoToBooking()}
        />

        {/* Section 2: Our Services (Electrical & Plumbing only) */}
        <Services onSelectService={handleSelectServiceFromCatalog} />

        {/* Section 3: How It Works */}
        <HowItWorks />

        {/* Section 4: My Bookings Preview */}
        <MyBookingsPreview
          onOpenCustomerAuth={handleOpenCustomerLogin}
          onOpenCustomerDashboard={() => setShowCustomerDashboard(true)}
        />

        {/* Section 5: About Nivaro and where we work */}
        <PlatformBenefits />

        {/* Section 6: Help & FAQ */}
        <TrustSupport />

        {/* Section 8: Dedicated Technician Join & Login Section */}
        <TechnicianJoinSection onOpenTechnician={handleOpenTechnician} />
      </main>

      {/* Footer */}
      <Footer 
        onOpenCustomerAuth={handleOpenCustomerLogin}
        onOpenCustomerDashboard={() => setShowCustomerDashboard(true)}
        onOpenPolicy={(tab) => setActivePolicyTab(tab)}
      />

      <BottomDock
        active="home"
        onBook={() => handleGoToBooking()}
        onOpenCustomerAuth={() => handleOpenCustomerLogin()}
        onOpenCustomerDashboard={() => setShowCustomerDashboard(true)}
      />

      {/* Customer Account Auth Modal (Login / Signup) */}
      <CustomerAuthModal
        isOpen={customerAuthOpen}
        onClose={() => setCustomerAuthOpen(false)}
        onSuccess={() => setShowCustomerDashboard(true)}
      />

      {/* Essential Cookie & Storage Consent Banner */}
      <CookieBanner onOpenPolicy={(tab) => setActivePolicyTab(tab)} />

      {/* Dedicated Legal Policies Modal (Privacy, Terms, Cookies, Refund) */}
      <LegalPolicyModal
        isOpen={activePolicyTab !== null}
        activeTab={activePolicyTab || 'privacy'}
        onTabChange={(tab) => setActivePolicyTab(tab)}
        onClose={() => setActivePolicyTab(null)}
      />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <ErrorBoundary>
        <AppContent />
      </ErrorBoundary>
    </ThemeProvider>
  );
};

export default App;





