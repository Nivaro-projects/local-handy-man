import React, { useState, useEffect } from 'react';
import { Menu, X, ChevronDown } from 'lucide-react';
import { customerService } from '../services/customerService';
import { CustomerProfile } from '../types';

interface NavbarProps {
  onOpenCustomerAuth?: (mode?: 'login' | 'signup') => void;
  onOpenCustomerDashboard?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  onOpenCustomerAuth,
  onOpenCustomerDashboard,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [customer, setCustomer] = useState<CustomerProfile | null>(() => {
    return customerService.getCurrentCustomer();
  });

  useEffect(() => {
    const unsub = customerService.subscribe((c) => {
      setCustomer(c ? { ...c } : null);
    });
    return () => unsub();
  }, []);

  const navLinks = [
    { name: 'Home', href: '/#home' },
    { name: 'Services', href: '/services' },
    { name: 'How It Works', href: '/#how-it-works' },
    { name: 'About Us', href: '/#benefits' },
    { name: 'Help & Support', href: '/#help' },
  ];

  const handleLinkClick = () => {
    setMobileMenuOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 px-4 sm:px-6 lg:px-8 pt-3 pb-2 bg-canvas/80 backdrop-blur-xl border-b border-hairline/60">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center justify-between gap-4 h-16">
          {/* Brand Wordmark */}
          <a
            href="/#home"
            onClick={handleLinkClick}
            className="flex items-center gap-2.5 rounded-xl p-1 shrink-0 group"
            aria-label="Nivaro - Home"
          >
            <div className="h-9 sm:h-10 rounded-xl bg-[#1D1D1F] overflow-hidden flex items-center shadow-subtle group-hover:ring-2 group-hover:ring-cta transition-shadow">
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

          {/* Desktop Navigation Links */}
          <nav className="hidden lg:flex items-center gap-6" aria-label="Main Navigation">
            {navLinks.map((link) => (
              <a
                key={link.name}
                href={link.href}
                className="text-sm font-medium text-ink-secondary hover:text-ink transition-colors py-1.5 rounded whitespace-nowrap"
              >
                {link.name}
              </a>
            ))}
          </nav>

          {/* Desktop Actions */}
          <div className="hidden lg:flex items-center gap-2.5 shrink-0">
            {customer ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  aria-expanded={profileMenuOpen}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold text-ink bg-surface hover:bg-surface-subtle border border-hairline rounded-full transition-colors min-h-[40px] cursor-pointer"
                  title="Open Account Menu"
                >
                  <span>{customer.fullName.split(' ')[0]}</span>
                  <ChevronDown className="w-3.5 h-3.5 text-ink-secondary" aria-hidden="true" />
                </button>
                {profileMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-48 rounded-2xl bg-surface-elevated border border-hairline shadow-hover py-1.5 z-50"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onOpenCustomerDashboard?.();
                      }}
                      className="w-full px-4 py-2 text-left text-xs sm:text-sm font-medium text-ink hover:bg-surface-subtle cursor-pointer"
                    >
                      My Account &amp; Bookings
                    </button>
                    <a
                      href="/#help"
                      role="menuitem"
                      onClick={() => setProfileMenuOpen(false)}
                      className="block w-full px-4 py-2 text-left text-xs sm:text-sm font-medium text-ink hover:bg-surface-subtle"
                    >
                      Help &amp; Support
                    </a>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        customerService.logout();
                      }}
                      className="w-full px-4 py-2 text-left text-xs sm:text-sm font-semibold text-status-error-text hover:bg-surface-subtle border-t border-hairline mt-1 pt-2 cursor-pointer"
                    >
                      Logout
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onOpenCustomerAuth?.('login')}
                  className="inline-flex items-center px-3.5 py-2 text-xs sm:text-sm font-semibold text-ink hover:text-cta transition-colors min-h-[40px] cursor-pointer"
                >
                  Log in
                </button>
                <button
                  type="button"
                  onClick={() => onOpenCustomerAuth?.('signup')}
                  className="inline-flex items-center px-4 py-2 text-xs sm:text-sm font-semibold text-surface bg-ink hover:opacity-90 rounded-full transition-all min-h-[40px] cursor-pointer"
                >
                  Sign up
                </button>
              </>
            )}

            <a
              href="/#booking"
              className="inline-flex items-center justify-center px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-cta hover:bg-cta-hover active:bg-cta-active rounded-full transition-colors shadow-subtle min-h-[40px] whitespace-nowrap"
            >
              Book a Service
            </a>
          </div>

          {/* Mobile Hamburger Toggle */}
          <div className="flex lg:hidden items-center gap-2">
            <a
              href="/#booking"
              className="inline-flex items-center justify-center px-3.5 py-2 text-xs font-semibold text-white bg-cta hover:bg-cta-hover rounded-full transition-colors min-h-[40px]"
            >
              Book
            </a>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-2.5 rounded-xl text-ink hover:bg-surface-subtle bg-surface border border-hairline min-h-[40px] min-w-[40px] flex items-center justify-center cursor-pointer"
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Close main menu' : 'Open main menu'}
            >
              {mobileMenuOpen ? (
                <X className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Menu className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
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
                onClick={handleLinkClick}
                className="px-3.5 py-2.5 rounded-xl text-sm font-semibold text-ink hover:bg-surface-subtle transition-colors min-h-[44px] flex items-center"
              >
                {link.name}
              </a>
            ))}

            <div className="pt-3 mt-2 border-t border-hairline flex flex-col gap-2.5">
              {customer ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenCustomerDashboard?.();
                    }}
                    className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold text-ink bg-surface-subtle border border-hairline cursor-pointer min-h-[44px]"
                  >
                    <span>My Account ({customer.fullName.split(' ')[0]})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      customerService.logout();
                      setMobileMenuOpen(false);
                    }}
                    className="px-3.5 py-2.5 rounded-xl text-ink bg-surface-subtle border border-hairline cursor-pointer min-h-[44px]"
                    title="Sign Out"
                    aria-label="Sign Out"
                  >
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                    </svg>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenCustomerAuth?.('login');
                    }}
                    className="flex items-center justify-center px-4 py-2.5 rounded-xl text-sm font-semibold text-ink bg-surface border border-hairline hover:bg-surface-subtle cursor-pointer min-h-[44px]"
                  >
                    Log in
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onOpenCustomerAuth?.('signup');
                    }}
                    className="flex items-center justify-center px-4 py-2.5 rounded-xl text-sm font-semibold text-surface bg-ink hover:opacity-90 cursor-pointer min-h-[44px]"
                  >
                    Sign up
                  </button>
                </div>
              )}

              <a
                href="/#booking"
                onClick={handleLinkClick}
                className="w-full flex items-center justify-center px-4 py-3 rounded-xl text-sm font-semibold text-white bg-cta hover:bg-cta-hover transition-colors min-h-[44px]"
              >
                Book a Service
              </a>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
};
