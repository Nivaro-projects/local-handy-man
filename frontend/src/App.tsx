import React, { useState, useEffect, Suspense, lazy } from 'react';
import { Navbar } from './components/Navbar';
import { isOpenService } from './services/serviceCatalog';
import { Hero } from './components/Hero';
import { Services } from './components/Services';
import { HowItWorks } from './components/HowItWorks';
import { PlatformBenefits } from './components/PlatformBenefits';
import { MyBookingsPreview } from './components/MyBookingsPreview';
import { HOME_FAQS, TrustSupport } from './components/TrustSupport';
import { TechnicianJoinSection } from './components/TechnicianJoinSection';
import { Footer } from './components/Footer';
import { BottomDock } from './components/BottomDock';
import { NotFound } from './components/NotFound';
import { AdminGate } from './components/AdminGate';
import { CookieBanner } from './components/CookieBanner';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SupabaseStatusBanner } from './components/SupabaseStatusBanner';
import { ServiceCategory } from './types';
import { authService } from './services/authService';
import { hasRecoveryParam } from './lib/recovery';
import { navigateTo } from './lib/navigate';
import { customerService } from './services/customerService';
import { isSupabaseConfigured } from './services/supabase';
import { HOME_TITLE, SeoInput, businessLd, faqLd, serviceLd, useSeo, websiteLd } from './lib/seo';
import { INFO_META, NOT_FOUND_META, type InfoPath } from './lib/pageMeta';
import { ThemeProvider } from './context/ThemeContext';
import { CartProvider } from './context/CartContext';
import { CartBar } from './components/cart/CartBar';
import { CategoryPicker } from './components/cart/CategoryPicker';
import { TRADES } from './services/repairCatalog';
import { PageSkeleton } from './components/ui/Skeleton';
import { OfflineBanner } from './components/ui/OfflineState';
import { useNetworkStatus } from './hooks/useNetworkStatus';

// Lazy-load heavy components for better initial load performance
const TechnicianPortal = lazy(() => import('./components/TechnicianPortal').then(m => ({ default: m.TechnicianPortal })));
const CustomerDashboard = lazy(() => import('./components/CustomerDashboard').then(m => ({ default: m.CustomerDashboard })));
const ServicesCatalogPage = lazy(() => import('./pages/ServicesCatalogPage').then(m => ({ default: m.ServicesCatalogPage })));
const TradePage = lazy(() => import('./pages/TradePage').then(m => ({ default: m.TradePage })));
const BookPage = lazy(() => import('./pages/BookPage').then(m => ({ default: m.BookPage })));
const LoginPage = lazy(() => import('./components/LoginPage').then(m => ({ default: m.LoginPage })));
const EmailLoginPage = lazy(() => import('./components/EmailLoginPage').then(m => ({ default: m.EmailLoginPage })));
const InfoPage = lazy(() => import('./pages/InfoPage').then(m => ({ default: m.InfoPage })));
const AcceptInvitePage = lazy(() => import('./pages/AcceptInvitePage').then(m => ({ default: m.AcceptInvitePage })));

const HOME_SEO: SeoInput = {
  title: HOME_TITLE,
  description:
    'Book an approved electrician or plumber in Chirala, Andhra Pradesh. On-site quotes before work, and doorstep repairs for switches, fans, wiring, taps, leaks and blocked drains.',
  path: '/',
  jsonLd: [businessLd(), ...serviceLd(), websiteLd(), faqLd(HOME_FAQS)],
};

// Private shells and unknown paths stay out of the index.
const PRIVATE_SEO: SeoInput = {
  title: 'Nivaro | Account Access',
  path: '/',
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
  const [customerAuthMode, setCustomerAuthMode] = useState<'login' | 'signup'>(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('mode=signup')) {
      return 'signup';
    }
    return 'login';
  });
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
  const [picking, setPicking] = useState(false);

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
    // Matches ?code= and #type=recovery by exact key, not by substring.
    (hasRecoveryParam(window.location.search, window.location.hash) ||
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

  // An electrician's or plumber's own page, where the cart is filled
  const trade = TRADES.find((t) => currentPath.replace(/\/$/, '') === `/services/${t.slug}`);

  // About, contact, pricing and the legal pages
  const infoPath = currentPath.replace(/\/$/, '') in INFO_META ? (currentPath.replace(/\/$/, '') as InfoPath) : null;

  // Determine if on the dedicated booking route
  const isBook = currentPath === '/book' || currentPath === '/book/' || currentPath.startsWith('/book/');

  // Determine if on accept-invite route
  const isAcceptInvite = currentPath === '/accept-invite' || currentPath === '/accept-invite/';

  // A password reset link, whoever it belongs to
  const isPasswordReset = currentPath === '/reset-password' || (isRecoveryParam && !isTechnician && !isCustomer);

  // Determine if on admin route. AdminGate shows the not-found page to everyone but an admin.
  const isAdmin = currentPath === '/admin' || currentPath.startsWith('/admin/') || isPasswordReset;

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

  // /services, /book and the info pages own their own metadata; private shells and 404 get route-specific titles + noindex.
  const routeSeo: SeoInput | null =
    isServices || trade || isBook || infoPath || isAdmin
      ? null
      : isTechnician
      ? { ...PRIVATE_SEO, title: 'Technician Portal | Nivaro', path: '/technician' }
      : isCustomer
      ? { ...PRIVATE_SEO, title: 'My Account | Nivaro', path: '/customer' }
      : isLogin
      ? { ...PRIVATE_SEO, title: 'Sign In | Nivaro', path: '/login' }
      : !isHome
      ? NOT_FOUND_META
      : HOME_SEO;
  useSeo(routeSeo);

  const openDashboard = () => navigateTo('/customer');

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
    if (!isOpenService(category)) return;
    handleGoToBooking(category, problemDescription);
  };

  if (isAdmin) {
    return (
      <AdminGate recovery={isPasswordReset} onGoHome={handleGoHome} />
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

  if (isCustomer) {
    return (
      <Suspense fallback={<PageSkeleton variant="dashboard" />}>
        <CustomerDashboard
          onBackToHome={handleGoHome}
          onOpenBooking={() => handleGoToBooking()}
        />
      </Suspense>
    );
  }

  if (currentPath.replace(/\/$/, '') === '/login/email') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
        <EmailLoginPage />
      </Suspense>
    );
  }

  if (isLogin) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
        <LoginPage
          initialMode={customerAuthMode}
          onBackToHome={handleGoHome}
          onLoginSuccess={() => {
            const next = getSafeReturnPath();
            if (next) {
              window.history.replaceState({}, '', next);
              setCurrentPath(new URL(next, window.location.origin).pathname);
              setCurrentHash('');
              window.scrollTo({ top: 0, behavior: 'smooth' });
              return;
            }
            window.history.replaceState({}, '', '/customer');
            setCurrentPath('/customer');
          }}
          onBookService={() => handleGoToBooking()}
        />
      </Suspense>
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
            onOpenCustomerAuth={handleOpenCustomerLogin}
            onOpenCustomerDashboard={openDashboard}
          />
        </Suspense>
        <CookieBanner noCartBar />
      </>
    );
  }

  if (trade) {
    return (
      <>
        <Suspense fallback={<PageSkeleton variant="services" />}>
          <TradePage
            key={trade.slug}
            trade={trade}
            onOpenCustomerAuth={handleOpenCustomerLogin}
            onOpenCustomerDashboard={openDashboard}
          />
        </Suspense>
        <CartBar phoneOnly />
        <CookieBanner noCartBar />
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
            onOpenCustomerDashboard={openDashboard}
          />
        </Suspense>
        <BottomDock
          active="services"
          onBook={() => setPicking(true)}
          onOpenCustomerAuth={() => handleOpenCustomerLogin()}
          onOpenCustomerDashboard={openDashboard}
        />
        <CartBar aboveDock />
        <CookieBanner />
        {picking && <CategoryPicker onClose={() => setPicking(false)} />}
      </>
    );
  }

  if (infoPath) {
    return (
      <>
        <Suspense fallback={<div className="min-h-screen bg-surface" />}>
          <InfoPage path={infoPath} onOpenCustomerAuth={handleOpenCustomerLogin} onOpenCustomerDashboard={openDashboard} />
        </Suspense>
        <CartBar />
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
        onOpenCustomerDashboard={openDashboard}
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
          onStartBooking={() => setPicking(true)}
        />

        {/* Section 2: Our Services (Electrical & Plumbing only) */}
        <Services onSelectService={handleSelectServiceFromCatalog} />

        {/* Section 3: How It Works */}
        <HowItWorks />

        {/* Section 4: My Bookings Preview */}
        <MyBookingsPreview
          onOpenCustomerAuth={handleOpenCustomerLogin}
          onOpenCustomerDashboard={openDashboard}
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
        onOpenCustomerDashboard={openDashboard}
      />

      <BottomDock
        active="home"
        onBook={() => setPicking(true)}
        onOpenCustomerAuth={() => handleOpenCustomerLogin()}
        onOpenCustomerDashboard={openDashboard}
      />

      <CartBar aboveDock />

      {/* Essential Cookie & Storage Consent Banner */}
      <CookieBanner />
      {picking && <CategoryPicker onClose={() => setPicking(false)} />}
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <ErrorBoundary>
        <CartProvider>
          <AppContent />
        </CartProvider>
      </ErrorBoundary>
    </ThemeProvider>
  );
};

export default App;





