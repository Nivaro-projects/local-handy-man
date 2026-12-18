import React from 'react';
import { customerService } from '../services/customerService';
import { LegalPolicyTab } from './LegalPolicyModal';

interface FooterProps {
  onOpenCustomerAuth?: () => void;
  onOpenCustomerDashboard?: () => void;
  onOpenPolicy?: (tab: LegalPolicyTab) => void;
}

export const Footer: React.FC<FooterProps> = ({
  onOpenCustomerAuth,
  onOpenCustomerDashboard,
  onOpenPolicy,
}) => {
  return (
    <footer className="w-full pt-16 pb-12 bg-canvas text-ink border-t border-hairline relative z-10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Main Footer Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-10 pb-12 border-b border-hairline">

          {/* Brand Column */}
          <div className="lg:col-span-2 space-y-4">
            <a
              href="/#home"
              className="inline-flex flex-col items-start gap-2 rounded-xl p-1 group"
              aria-label="Nivaro - Back to Top"
            >
              <div className="h-10 rounded-xl bg-[#1D1D1F] overflow-hidden flex items-center shadow-subtle group-hover:ring-2 group-hover:ring-cta transition-shadow">
                <img
                  src="/brand/nivaro-logo.png"
                  alt="Nivaro"
                  className="h-full w-auto object-contain"
                  width={1024}
                  height={342}
                  loading="lazy"
                />
              </div>
              <span className="text-xs font-semibold uppercase tracking-wider text-ink pl-0.5">
                Home Services, Made Simple
              </span>
            </a>
            <p className="text-sm leading-relaxed text-ink-secondary max-w-sm">
              Connecting households across Chirala, Andhra Pradesh, with approved local technicians
              for electrical, plumbing, AC repair, and carpentry services.
            </p>
            <p className="text-xs text-ink-secondary">
              Support email:{' '}
              <a
                href="mailto:contact@nivaro.in"
                className="font-semibold text-ink hover:text-link transition-colors"
              >
                contact@nivaro.in
              </a>
            </p>
          </div>

          {/* Company */}
          <div className="text-left">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink mb-4">
              Company
            </h3>
            <ul className="space-y-2.5 text-sm list-none p-0 m-0">
              <li>
                <a href="/#benefits" className="text-ink-secondary hover:text-ink transition-colors py-1 inline-block font-medium">
                  About Us
                </a>
              </li>
              <li>
                <a href="/#how-it-works" className="text-ink-secondary hover:text-ink transition-colors py-1 inline-block font-medium">
                  How It Works
                </a>
              </li>
              <li>
                <a href="/#technicians" className="text-ink-secondary hover:text-ink transition-colors py-1 inline-block font-medium">
                  For Professionals
                </a>
              </li>
              <li>
                <a href="/technician" className="text-ink-secondary hover:text-ink transition-colors py-1 inline-block font-medium">
                  Professional Portal
                </a>
              </li>
            </ul>
          </div>

          {/* Services */}
          <div className="text-left">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink mb-4">
              Services
            </h3>
            <ul className="space-y-2.5 text-sm list-none p-0 m-0">
              <li>
                <a href="/services" className="text-ink-secondary hover:text-ink transition-colors py-1 inline-block font-medium">
                  All Services
                </a>
              </li>
              <li>
                <a href="/#services" className="text-ink-secondary hover:text-ink transition-colors py-1 inline-block font-medium">
                  Electrical &amp; Plumbing
                </a>
              </li>
              <li>
                <a href="/#services" className="text-ink-secondary hover:text-ink transition-colors py-1 inline-block font-medium">
                  AC Repair &amp; Carpentry
                </a>
              </li>
              <li>
                <a href="/#booking" className="text-link hover:underline transition-colors py-1 inline-block font-semibold">
                  Book a Service &rarr;
                </a>
              </li>
            </ul>
          </div>

          {/* Customer Support & Legal */}
          <div className="text-left">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink mb-4">
              Support &amp; Legal
            </h3>
            <ul className="space-y-2.5 text-sm list-none p-0 m-0">
              <li>
                <a href="/#help" className="text-ink-secondary hover:text-ink transition-colors py-1 inline-block font-medium">
                  Help &amp; Support
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    const current = customerService.getCurrentCustomer();
                    if (current && onOpenCustomerDashboard) {
                      onOpenCustomerDashboard();
                    } else if (onOpenCustomerAuth) {
                      onOpenCustomerAuth();
                    }
                  }}
                  className="text-ink-secondary hover:text-ink transition-colors py-1 inline-block font-medium bg-transparent border-none p-0 cursor-pointer text-left"
                >
                  My Account / Login
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPolicy?.('privacy')}
                  className="text-ink-secondary hover:text-ink transition-colors py-1 inline-block font-medium bg-transparent border-none p-0 cursor-pointer text-left"
                >
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPolicy?.('terms')}
                  className="text-ink-secondary hover:text-ink transition-colors py-1 inline-block font-medium bg-transparent border-none p-0 cursor-pointer text-left"
                >
                  Terms &amp; Conditions
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onOpenPolicy?.('refund')}
                  className="text-ink-secondary hover:text-ink transition-colors py-1 inline-block font-medium bg-transparent border-none p-0 cursor-pointer text-left"
                >
                  Cancellation Policy
                </button>
              </li>
            </ul>
          </div>

        </div>

        {/* Operating Hours & Coverage Note */}
        <div className="pt-6 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-ink-secondary border-b border-hairline">
          <span>
            Operating Hours: Monday &ndash; Sunday, 8:00 AM &ndash; 7:30 PM
          </span>
          <span>
            Local dispatch coverage: Paparajuthota, Perala, Kothapeta, Srinivas Colony &amp; Vadarevu
          </span>
        </div>

        {/* Copyright Bar */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-center sm:text-left">
          <p className="font-semibold text-ink">
            &copy; 2026 Nivaro. All rights reserved.
          </p>
          <p className="font-medium text-ink-secondary">
            Home Services, Made Simple &bull; Chirala, AP.
          </p>
        </div>

      </div>
    </footer>
  );
};
