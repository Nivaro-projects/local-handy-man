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
    <footer 
      className="w-full pt-16 pb-12 bg-[#F5F5F7] text-[#1D1D1F] border-t border-black/[0.06] relative z-10"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Main Footer Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 pb-12 border-b border-black/[0.06]">
          
          {/* Col 1: Brand Column & Wordmark */}
          <div className="space-y-4">
            <a 
              href="/#home"
              className="inline-flex flex-col items-start gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] rounded-xl p-1 group"
              aria-label="Nivaro - Back to Top"
            >
              {/* Official Nivaro Wordmark on Dark Backing */}
              <div className="h-11 rounded-xl bg-[#1D1D1F] overflow-hidden flex items-center shadow-[0_2px_10px_rgba(0,0,0,0.03)] group-hover:ring-2 group-hover:ring-[#0071E3] transition-shadow">
                <img
                  src="/brand/nivaro-logo.png"
                  alt="Nivaro"
                  className="h-full w-auto object-contain"
                  width={1024}
                  height={342}
                  loading="lazy"
                />
              </div>
              <span 
                className="text-xs font-semibold uppercase tracking-wider text-[#1D1D1F] pl-0.5"
              >
                Home Services, Made Simple
              </span>
            </a>
            <p 
              className="text-sm leading-relaxed text-left font-normal text-[#86868B]"
            >
              Connecting households with approved local electricians and plumbers for home repairs.
            </p>
          </div>

          {/* Col 2: Navigation Links */}
          <div className="text-left">
            <h3 
              className="text-xs font-semibold uppercase tracking-wider text-[#1D1D1F] mb-4"
            >
              Navigation
            </h3>
            <ul 
              className="space-y-2.5 text-sm list-none p-0 m-0"
            >
              <li>
                <a 
                  href="/#home"
                  className="text-[#86868B] hover:text-[#1D1D1F] transition-colors py-1 inline-block font-medium"
                >
                  Home
                </a>
              </li>
              <li>
                <a 
                  href="/services"
                  className="text-[#86868B] hover:text-[#1D1D1F] transition-colors py-1 inline-block font-medium"
                >
                  Our Services
                </a>
              </li>
              <li>
                <a 
                  href="/#how-it-works"
                  className="text-[#86868B] hover:text-[#1D1D1F] transition-colors py-1 inline-block font-medium"
                >
                  How It Works
                </a>
              </li>
              <li>
                <a 
                  href="/#my-bookings"
                  className="text-[#86868B] hover:text-[#1D1D1F] transition-colors py-1 inline-block font-medium"
                >
                  My Bookings
                </a>
              </li>
              <li>
                <a 
                  href="/#help"
                  className="text-[#86868B] hover:text-[#1D1D1F] transition-colors py-1 inline-block font-medium"
                >
                  Help &amp; Support
                </a>
              </li>
              <li>
                <a 
                  href="/#booking"
                  className="text-[#1D1D1F] hover:underline transition-colors py-1 inline-flex items-center gap-1.5 font-semibold"
                >
                  <span>&rarr; Book a Service</span>
                </a>
              </li>
              <li className="pt-2 border-t border-black/[0.06]">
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
                  className="text-[#1D1D1F] hover:text-[#1D1D1F]/80 transition-colors py-1 inline-flex items-center gap-1.5 font-semibold text-xs cursor-pointer text-left bg-transparent border-none p-0"
                >
                  <span>Customer Login / Account</span>
                </button>
              </li>
              <li className="pt-1">
                <a 
                  href="/technician" 
                  className="text-[#86868B] hover:text-[#1D1D1F] transition-colors py-1 inline-flex items-center gap-1.5 font-semibold text-xs"
                >
                  <span>Technician Portal</span>
                </a>
              </li>
            </ul>
          </div>

          {/* Col 3: Support Contact */}
          <div className="text-left">
            <h3 
              className="text-xs font-semibold uppercase tracking-wider text-[#1D1D1F] mb-4"
            >
              Support
            </h3>
            <ul 
              className="space-y-3.5 text-sm list-none p-0 m-0"
            >
              <li className="flex items-start gap-3">
                <span className="text-[#1D1D1F] font-semibold">&bull;</span>
                <span className="text-[#1D1D1F] font-medium">
                  
                </span>
              </li>

              <li className="flex items-start gap-3">
                <span className="text-[#1D1D1F] font-semibold">&bull;</span>
                <div>
                  <span className="text-xs text-[#86868B] block">Telephone Helpline</span>
                  <a 
                    href="tel:" 
                    className="text-[#1D1D1F] hover:text-[#1D1D1F]/80 font-semibold transition-colors"
                    title="Call Nivaro directly"
                  >
                    
                  </a>
                </div>
              </li>

              <li className="flex items-start gap-3">
                <span className="text-[#1D1D1F] font-semibold">&bull;</span>
                <div>
                  <span className="text-xs text-[#86868B] block">Direct Email</span>
                  <a 
                    href="mailto:contact@nivaro.in" 
                    className="text-[#1D1D1F] hover:text-[#1D1D1F]/80 font-semibold transition-colors"
                    title="Email Nivaro"
                  >
                    contact@nivaro.in
                  </a>
                </div>
              </li>
            </ul>
          </div>

          {/* Col 4: Service Hours & Local Coverage */}
          <div className="text-left">
            <h3 
              className="text-xs font-semibold uppercase tracking-wider text-[#1D1D1F] mb-4"
            >
              Operating Hours
            </h3>
            <div 
              className="border-t border-black/[0.06] pt-4 text-xs text-[#86868B] space-y-1.5"
            >
              <p className="font-semibold text-[#1D1D1F] text-sm mb-1">Monday &ndash; Sunday</p>
              <p className="text-[#86868B]">8:00 AM &ndash; 7:30 PM</p>
              <div 
                className="pt-2 border-t border-black/[0.06] mt-2 text-[11px] font-medium text-[#86868B]"
              >
                Local dispatch coverage across Paparajuthota, Perala, Kothapeta, Srinivas Colony, and Vadarevu.
              </div>
            </div>
          </div>

        </div>

        {/* Legal Policies & Compliance Modal Triggers */}
        <div className="pt-8 pb-4 flex flex-wrap items-center justify-center sm:justify-start gap-y-2 gap-x-5 text-xs border-b border-black/[0.06]">
          <span className="text-[#1D1D1F] font-semibold uppercase tracking-wider text-[11px]">
            Policies:
          </span>
          <button
            type="button"
            onClick={() => onOpenPolicy?.('privacy')}
            className="text-[#86868B] hover:text-[#1D1D1F] transition-colors font-medium bg-transparent border-none p-0 cursor-pointer underline-offset-4 hover:underline"
          >
            Privacy Policy
          </button>
          <span className="text-[#D2D2D7]" aria-hidden="true">&bull;</span>
          <button
            type="button"
            onClick={() => onOpenPolicy?.('terms')}
            className="text-[#86868B] hover:text-[#1D1D1F] transition-colors font-medium bg-transparent border-none p-0 cursor-pointer underline-offset-4 hover:underline"
          >
            Terms of Service
          </button>
          <span className="text-[#D2D2D7]" aria-hidden="true">&bull;</span>
          <button
            type="button"
            onClick={() => onOpenPolicy?.('cookies')}
            className="text-[#86868B] hover:text-[#1D1D1F] transition-colors font-medium bg-transparent border-none p-0 cursor-pointer underline-offset-4 hover:underline"
          >
            Cookie Policy
          </button>
          <span className="text-[#D2D2D7]" aria-hidden="true">&bull;</span>
          <button
            type="button"
            onClick={() => onOpenPolicy?.('refund')}
            className="text-[#86868B] hover:text-[#1D1D1F] transition-colors font-medium bg-transparent border-none p-0 cursor-pointer underline-offset-4 hover:underline"
          >
            Refund &amp; Cancellation Policy
          </button>
        </div>

        {/* Copyright Bar */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-center sm:text-left">
          <p className="font-semibold text-[#1D1D1F]">
            &copy; 2026 Nivaro. All rights reserved.
          </p>
          <p className="font-medium text-[#6E6E73]">
            Home Services, Made Simple.
          </p>
        </div>

      </div>
    </footer>
  );
};






