import React, { useState, useEffect } from 'react';
import { Menu, X, User, Sun, Moon, Monitor, ChevronDown } from 'lucide-react';
import { customerService } from '../services/customerService';
import { CustomerProfile } from '../types';
import { useTheme, ThemeMode } from '../context/ThemeContext';
import { SERVICE_AREAS } from '../lib/seo';
import { ServiceSearch } from './ServiceSearch';

interface NavbarProps {
  onOpenCustomerAuth?: (mode?: 'login' | 'signup') => void;
  onOpenCustomerDashboard?: () => void;
}

const LOCALITY_STORAGE_KEY = 'nivaro_selected_locality';

export const Navbar: React.FC<NavbarProps> = ({
  onOpenCustomerAuth,
  onOpenCustomerDashboard,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedLocality, setSelectedLocality] = useState<string>(() => {
    if (typeof window === 'undefined') return 'Paparajuthota';
    return localStorage.getItem(LOCALITY_STORAGE_KEY) || 'Paparajuthota';
  });
  const [customer, setCustomer] = useState<CustomerProfile | null>(() => {
    return customerService.getCurrentCustomer();
  });
  const { theme, setTheme } = useTheme();

  useEffect(() => {
    const unsub = customerService.subscribe((c) => {
      setCustomer(c ? { ...c } : null);
    });
    return () => unsub();
  }, []);

  const handleLocalityChange = (val: string) => {
    setSelectedLocality(val);
    if (typeof window !== 'undefined') {
      localStorage.setItem(LOCALITY_STORAGE_KEY, val);
    }
  };

  const cycleTheme = () => {
    const order: ThemeMode[] = ['system', 'light', 'dark'];
    setTheme(order[(order.indexOf(theme) + 1) % order.length]);
  };
  const ThemeIcon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor;

  const handleProfileClick = () => {
    setMobileMenuOpen(false);
    if (customer && onOpenCustomerDashboard) {
      onOpenCustomerDashboard();
    } else if (onOpenCustomerAuth) {
      onOpenCustomerAuth('login');
    } else {
      window.history.pushState({}, '', '/login');
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
  };

  const navLinks = [
    { name: 'Home', href: '/#home' },
    { name: 'Services', href: '/services' },
    { name: 'How it works', href: '/#how-it-works' },
    { name: 'Help', href: '/#help' },
    { name: 'For professionals', href: '/technician' },
  ];

  return (
    <header className="sticky top-0 z-40 bg-surface border-b border-hairline">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 md:h-20 flex items-center gap-4 md:gap-8">
        <a href="/" aria-label="Nivaro home" className="shrink-0">
          <img
            src="/brand/nivaro-wordmark.png"
            alt="Nivaro"
            width={887}
            height={158}
            className="h-[22px] md:h-7 w-auto invert dark:invert-0 mix-blend-multiply dark:mix-blend-screen"
          />
        </a>

        <div className="relative min-w-0 max-w-[11rem]">
          <label htmlFor="navbar-locality-select" className="sr-only">
            Your area
          </label>
          <select
            id="navbar-locality-select"
            value={selectedLocality}
            onChange={(e) => handleLocalityChange(e.target.value)}
            className="w-full h-11 pr-6 appearance-none bg-transparent text-base font-medium text-ink truncate cursor-pointer"
          >
            {SERVICE_AREAS.map((area) => (
              <option key={area} value={area} className="bg-surface text-ink">
                {area}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-secondary" aria-hidden="true" />
        </div>

        <ServiceSearch id="navbar-service-search" className="hidden md:block flex-1 max-w-xl ml-auto" />

        <div className="flex items-center gap-2 shrink-0 ml-auto md:ml-0">
          <button
            type="button"
            onClick={cycleTheme}
            title={`Theme: ${theme}`}
            aria-label={`Switch theme (current: ${theme})`}
            className="hidden lg:flex w-11 h-11 rounded-full border border-hairline text-ink items-center justify-center hover:bg-surface-subtle cursor-pointer"
          >
            <ThemeIcon className="w-[18px] h-[18px]" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleProfileClick}
            aria-label={customer ? `Open profile (${customer.fullName})` : 'Log in or sign up'}
            className="h-11 min-w-[44px] px-3 rounded-full border border-hairline text-ink inline-flex items-center justify-center gap-2 hover:bg-surface-subtle cursor-pointer"
          >
            <User className="w-[18px] h-[18px]" aria-hidden="true" />
            <span className="hidden sm:inline text-base font-medium">
              {customer ? customer.fullName.split(' ')[0] : 'Log in'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="lg:hidden w-11 h-11 rounded-full border border-hairline text-ink flex items-center justify-center hover:bg-surface-subtle cursor-pointer"
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close main menu' : 'Open main menu'}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" aria-hidden="true" /> : <Menu className="w-5 h-5" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden absolute inset-x-0 top-full bg-surface border-b border-hairline shadow-hover px-4 sm:px-6 pt-2 pb-6">
          <nav className="flex flex-col space-y-1" aria-label="Mobile Navigation">
            {navLinks.map((link) => (
              <a
                key={link.name}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="py-2.5 text-xl font-medium text-ink min-h-[48px] flex items-center"
              >
                {link.name}
              </a>
            ))}
            <button
              type="button"
              onClick={handleProfileClick}
              className="w-full mt-2 flex items-center justify-center h-12 px-4 rounded-lg text-base font-semibold text-on-primary bg-primary hover:bg-primary-hover transition-colors cursor-pointer"
            >
              {customer ? 'My account and bookings' : 'Log in or sign up'}
            </button>
            <div className="pt-3 mt-2 border-t border-hairline">
              <p className="text-base text-ink-secondary mb-2">
                Appearance
              </p>
              <div
                role="radiogroup"
                aria-label="Theme preference"
                className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-surface border border-hairline"
              >
                {([
                  { mode: 'system' as ThemeMode, label: 'System', Icon: Monitor },
                  { mode: 'light' as ThemeMode, label: 'Light', Icon: Sun },
                  { mode: 'dark' as ThemeMode, label: 'Dark', Icon: Moon },
                ]).map(({ mode, label, Icon }) => {
                  const active = theme === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setTheme(mode)}
                      className={`flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold transition-colors min-h-[40px] cursor-pointer ${
                        active
                          ? 'bg-ink text-surface'
                          : 'text-ink-secondary hover:text-ink hover:bg-surface-subtle'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
};
