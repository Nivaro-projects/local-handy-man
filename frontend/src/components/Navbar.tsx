import React, { useState, useEffect } from 'react';
import { Menu, X, User, Sun, Moon, Monitor, LocateFixed, MapPin } from 'lucide-react';
import { customerService } from '../services/customerService';
import { CustomerProfile } from '../types';
import { useTheme, ThemeMode } from '../context/ThemeContext';
import { locationMessage, usePlace } from '../lib/location';
import { ServiceSearch } from './ServiceSearch';

interface NavbarProps {
  onOpenCustomerAuth?: (mode?: 'login' | 'signup') => void;
  onOpenCustomerDashboard?: () => void;
  /** The service and booking pages: no search row on phones and no theme button. Both stay on the other pages. */
  compact?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  onOpenCustomerAuth,
  onOpenCustomerDashboard,
  compact = false,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { place, detecting, problem, detect } = usePlace();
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
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 h-16 md:h-20 flex items-center gap-4 md:gap-8">
        <a href="/" aria-label="Nivaro home" className="shrink-0">
          <img
            src="/brand/nivaro-icon-144.webp"
            alt="Nivaro"
            width={144}
            height={144}
            className="nv-logo h-10 md:h-12 w-auto"
          />
        </a>

        <button
          type="button"
          onClick={() => void detect()}
          disabled={detecting}
          aria-label={place ? `Your location: ${place.label}. Update` : 'Use my current location'}
          className="min-w-0 max-w-[13rem] h-11 inline-flex items-center gap-2 text-base font-medium text-ink cursor-pointer disabled:cursor-wait"
        >
          {place ? (
            <MapPin className="w-5 h-5 text-brand shrink-0" aria-hidden="true" />
          ) : (
            <LocateFixed className={`w-5 h-5 text-brand shrink-0 ${detecting ? 'animate-spin' : ''}`} aria-hidden="true" />
          )}
          <span className="truncate" aria-live="polite">
            {detecting ? 'Finding you' : place ? place.label : problem ? 'Try location again' : 'Set location'}
          </span>
        </button>

        <ServiceSearch id="navbar-service-search" className="hidden md:block flex-1 max-w-xl ml-auto" />

        <div className="flex items-center gap-2 shrink-0 ml-auto md:ml-0">
          {!compact && <button
            type="button"
            onClick={cycleTheme}
            title={`Theme: ${theme}`}
            aria-label={`Switch theme (current: ${theme})`}
            className="hidden lg:flex w-11 h-11 rounded-full border border-hairline text-ink items-center justify-center hover:bg-surface-subtle cursor-pointer"
          >
            <ThemeIcon className="w-[18px] h-[18px]" aria-hidden="true" />
          </button>}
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

      {problem && !detecting && (
        <p role="alert" className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pb-3 text-base text-ink">
          {locationMessage[problem]}
        </p>
      )}

      {/* Phones get their own row for search. */}
      {!compact && (
        <div className="md:hidden px-4 sm:px-6 pb-3">
          <ServiceSearch id="navbar-service-search-mobile" />
        </div>
      )}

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
              className="w-full mt-2 flex items-center justify-center h-12 px-4 rounded-full text-base font-semibold text-on-primary bg-primary hover:bg-primary-hover transition-colors cursor-pointer"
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
