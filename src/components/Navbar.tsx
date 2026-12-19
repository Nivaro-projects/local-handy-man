import React, { useState, useEffect } from 'react';
import { Menu, X, MapPin, Search, User, Sun, Moon, Monitor } from 'lucide-react';
import { customerService } from '../services/customerService';
import { CustomerProfile } from '../types';
import { useTheme, ThemeMode } from '../context/ThemeContext';
import { SERVICE_AREAS } from '../lib/seo';

interface NavbarProps {
  onOpenCustomerAuth?: (mode?: 'login' | 'signup') => void;
  onOpenCustomerDashboard?: () => void;
}

const LOCALITY_STORAGE_KEY = 'nivaro_selected_locality';

const NAV_SEARCH_ITEMS = [
  { label: 'Switches, sockets & MCB', category: 'Electrical Repairs', active: true },
  { label: 'Ceiling fan not working', category: 'Electrical Repairs', active: true },
  { label: 'Electrical wiring problem', category: 'Electrical Repairs', active: true },
  { label: 'Tap & mixer repair', category: 'Plumbing Repairs', active: true },
  { label: 'Water leakage / pipe leak', category: 'Plumbing Repairs', active: true },
  { label: 'Washbasin blockage / drainage', category: 'Plumbing Repairs', active: true },
  { label: 'AC Repair & Services', category: 'AC Repair & Services', active: false },
  { label: 'Carpentry Services', category: 'Carpentry Services', active: false },
];

export const Navbar: React.FC<NavbarProps> = ({
  onOpenCustomerAuth,
  onOpenCustomerDashboard,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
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

  const searchMatches = searchQuery.trim()
    ? NAV_SEARCH_ITEMS.filter(
        (item) =>
          item.label.toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
          item.category.toLowerCase().includes(searchQuery.trim().toLowerCase())
      )
    : [];

  const handleSelectSearchItem = () => {
    setSearchQuery('');
    window.history.pushState({}, '', '/book');
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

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
    { name: 'How It Works', href: '/#how-it-works' },
    { name: 'Help & Support', href: '/#help' },
  ];

  return (
    <header className="sticky top-0 z-40 px-4 sm:px-6 lg:px-8 pt-3 pb-2 bg-canvas/90 backdrop-blur-xl border-b border-hairline/70">
      <div className="max-w-7xl mx-auto space-y-2">
        <div className="flex items-center justify-between gap-3 h-14">
          {/* Left: Logo + Location Selector */}
          <div className="flex items-center gap-2.5 min-w-0 shrink-0">
            <a
              href="/#home"
              className="flex items-center rounded-xl p-0.5 shrink-0 group"
              aria-label="Nivaro - Home"
            >
              <div className="h-9 rounded-xl bg-[#1D1D1F] overflow-hidden flex items-center shadow-subtle group-hover:ring-2 group-hover:ring-[#E27D60] transition-shadow">
                <img
                  src="/brand/nivaro-logo.png"
                  alt="Nivaro"
                  className="h-full w-auto object-contain"
                  width={1024}
                  height={342}
                  loading="eager"
                />
              </div>
            </a>

            <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-surface border border-hairline max-w-[180px]">
              <MapPin className="w-3.5 h-3.5 text-[#E27D60] shrink-0" aria-hidden="true" />
              <label htmlFor="navbar-locality-select" className="sr-only">
                Select service locality
              </label>
              <select
                id="navbar-locality-select"
                value={selectedLocality}
                onChange={(e) => handleLocalityChange(e.target.value)}
                className="w-full bg-transparent text-xs font-medium text-ink focus:outline-none cursor-pointer truncate"
              >
                {SERVICE_AREAS.map((area) => (
                  <option key={area} value={area}>
                    {area}, Chirala
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Center: Wide Service Search Bar (Desktop) */}
          <div className="hidden md:block relative flex-1 max-w-xl mx-2">
            <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-surface border border-hairline focus-within:border-[#E27D60] focus-within:shadow-[0_0_0_3px_rgba(226,125,96,0.18)] transition-[border-color,box-shadow] duration-150">
              <Search className="w-4 h-4 text-ink-secondary shrink-0" aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search for a service..."
                aria-label="Search for a service"
                className="w-full bg-transparent text-sm text-ink placeholder:text-ink-secondary focus:outline-none"
              />
            </div>
            {searchQuery.trim() && (
              <ul
                role="listbox"
                aria-label="Header service search results"
                className="absolute left-0 right-0 mt-1.5 rounded-xl border border-hairline bg-surface-elevated shadow-hover divide-y divide-hairline max-h-60 overflow-y-auto z-50"
              >
                {searchMatches.length === 0 ? (
                  <li className="px-4 py-2.5 text-xs text-ink-secondary">
                    No matching services found.
                  </li>
                ) : (
                  searchMatches.map((item) => (
                    <li key={item.label}>
                      {item.active ? (
                        <button
                          type="button"
                          onClick={handleSelectSearchItem}
                          className="w-full px-4 py-2.5 text-left text-xs sm:text-sm flex items-center justify-between hover:bg-canvas cursor-pointer"
                        >
                          <span className="font-medium text-ink">{item.label}</span>
                          <span className="text-[11px] font-semibold text-[#E27D60]">Book &rarr;</span>
                        </button>
                      ) : (
                        <div className="w-full px-4 py-2.5 text-left text-xs sm:text-sm flex items-center justify-between opacity-75">
                          <span className="font-medium text-ink-secondary">{item.label}</span>
                          <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-surface-subtle border border-hairline text-ink-secondary">
                            Coming Soon
                          </span>
                        </div>
                      )}
                    </li>
                  ))
                )}
              </ul>
            )}
          </div>

          {/* Right: Theme Toggle + Profile Icon + Mobile Menu */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={cycleTheme}
              title={`Theme: ${theme}`}
              aria-label={`Switch theme (current: ${theme})`}
              className="p-2 rounded-full bg-surface border border-hairline text-ink hover:bg-surface-subtle transition-colors min-h-[40px] min-w-[40px] inline-flex items-center justify-center cursor-pointer"
            >
              <ThemeIcon className="w-4 h-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={handleProfileClick}
              aria-label={customer ? `Open profile (${customer.fullName})` : 'Open profile / Log in or sign up'}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-surface border border-hairline text-ink hover:bg-surface-subtle transition-colors min-h-[40px] cursor-pointer"
            >
              <User className="w-4 h-4" aria-hidden="true" />
              {customer && (
                <span className="hidden sm:inline text-xs font-semibold">
                  {customer.fullName.split(' ')[0]}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden p-2 rounded-xl text-ink hover:bg-surface-subtle bg-surface border border-hairline min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Close main menu' : 'Open main menu'}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" aria-hidden="true" /> : <Menu className="w-5 h-5" aria-hidden="true" />}
            </button>
          </div>
        </div>

        {/* Mobile Search Bar */}
        <div className="md:hidden relative pb-1">
          <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-surface border border-hairline focus-within:border-[#E27D60]">
            <Search className="w-4 h-4 text-ink-secondary shrink-0" aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search for a service..."
              aria-label="Search for a service"
              className="w-full bg-transparent text-xs text-ink placeholder:text-ink-secondary focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Mobile Menu Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden mt-2 rounded-2xl border border-hairline bg-surface-elevated shadow-hover px-4 pt-3 pb-5 max-w-7xl mx-auto">
          <nav className="flex flex-col space-y-1" aria-label="Mobile Navigation">
            {navLinks.map((link) => (
              <a
                key={link.name}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="px-3.5 py-2.5 rounded-xl text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors min-h-[44px] flex items-center"
              >
                {link.name}
              </a>
            ))}
            <button
              type="button"
              onClick={handleProfileClick}
              className="w-full mt-2 flex items-center justify-center px-4 py-3 rounded-xl text-sm font-semibold text-white bg-[#E27D60] hover:bg-[#D46B4D] transition-colors min-h-[44px] cursor-pointer"
            >
              {customer ? 'My Account & Bookings' : 'Log in or sign up'}
            </button>
            <div className="pt-3 mt-2 border-t border-hairline">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-secondary mb-2">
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
