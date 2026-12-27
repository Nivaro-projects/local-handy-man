import React from 'react';
import { customerService } from '../services/customerService';
import { BUSINESS } from '../lib/seo';
import { ContactLink } from './ContactLink';
import { Tilt3D } from './ui/Tilt3D';

interface FooterProps {
  onOpenCustomerAuth?: () => void;
  onOpenCustomerDashboard?: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  onOpenCustomerAuth,
  onOpenCustomerDashboard,
}) => {
  const openAccount = () => {
    if (customerService.getCurrentCustomer() && onOpenCustomerDashboard) {
      onOpenCustomerDashboard();
    } else {
      onOpenCustomerAuth?.();
    }
  };

  const linkClass =
    'inline-block py-1.5 text-base text-ink-secondary hover:text-ink transition-colors text-left cursor-pointer';

  return (
    <footer className="bg-surface-subtle text-ink">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-32">
        <a href="/" aria-label="Nivaro home" className="nv-logo-link inline-block">
          <img
            src="/brand/nivaro-logo-full-288.webp"
            alt="Nivaro. Your Home. Our Hands."
            width={386}
            height={288}
            loading="lazy"
            className="nv-logo h-32 md:h-36 w-auto"
          />
        </a>
        <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-10">
          <Tilt3D maxTilt={10} perspective={700}>
            <h3 className="text-xl font-semibold mb-2">Company</h3>
            <ul>
              <li><a href="/about" className={linkClass}>About us</a></li>
              <li><a href="/#how-it-works" className={linkClass}>How it works</a></li>
              <li><a href="/terms" className={linkClass}>Terms and conditions</a></li>
              <li><a href="/privacy" className={linkClass}>Privacy policy</a></li>
              <li><a href="/refund" className={linkClass}>Cancellation and refunds</a></li>
              <li><a href="/cookies" className={linkClass}>Cookies</a></li>
            </ul>
          </Tilt3D>
          <Tilt3D maxTilt={10} perspective={700}>
            <h3 className="text-xl font-semibold mb-2">For customers</h3>
            <ul>
              <li><a href="/book" className={linkClass}>Book a service</a></li>
              <li><a href="/services" className={linkClass}>All services</a></li>
              <li><a href="/pricing" className={linkClass}>Pricing</a></li>
              <li><button type="button" onClick={openAccount} className={linkClass}>My account</button></li>
              <li><a href="/#help" className={linkClass}>Help</a></li>
            </ul>
          </Tilt3D>
          <Tilt3D maxTilt={10} perspective={700}>
            <h3 className="text-xl font-semibold mb-2">For professionals</h3>
            <ul>
              <li><a href="/technician?tab=register" className={linkClass}>Join as a professional</a></li>
              <li><a href="/technician" className={linkClass}>Professional login</a></li>
            </ul>
          </Tilt3D>
          <Tilt3D maxTilt={10} perspective={700} className="col-span-2 sm:col-span-1">
            <h3 className="text-xl font-semibold mb-2">Contact</h3>
            <ul>
              <li><ContactLink className={linkClass} /></li>
              <li className="py-1.5 text-base text-ink-secondary">Every day, 8:00 AM to 7:30 PM</li>
              <li className="py-1.5 text-base text-ink-secondary">{BUSINESS.address || 'Chirala, Andhra Pradesh'}</li>
              {BUSINESS.grievanceOfficer && (
                <li className="py-1.5 text-base text-ink-secondary">Grievance officer: {BUSINESS.grievanceOfficer}</li>
              )}
            </ul>
          </Tilt3D>
        </div>
        <p className="mt-12 pt-6 border-t border-hairline text-base text-ink-secondary">
          © 2026 {BUSINESS.legalName || 'Nivaro'}. All rights reserved.
        </p>
      </div>
    </footer>
  );
};
