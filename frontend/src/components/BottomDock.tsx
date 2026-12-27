import React from 'react';
import { CalendarCheck2, CircleHelp, House, Plus, Wrench } from 'lucide-react';
import { customerService } from '../services/customerService';

interface BottomDockProps {
  active: 'home' | 'services';
  onBook: () => void;
  onOpenCustomerAuth: () => void;
  onOpenCustomerDashboard: () => void;
}

const itemClass =
  'w-[52px] min-[360px]:w-[64px] sm:w-[76px] h-14 rounded-2xl flex flex-col items-center justify-center gap-1 text-xs min-[360px]:text-sm font-medium leading-none cursor-pointer transition-colors hover:bg-surface-subtle';

export const BottomDock: React.FC<BottomDockProps> = ({
  active,
  onBook,
  onOpenCustomerAuth,
  onOpenCustomerDashboard,
}) => {
  const openBookings = () =>
    customerService.getCurrentCustomer() ? onOpenCustomerDashboard() : onOpenCustomerAuth();

  return (
    <nav
      aria-label="Main"
      className="fixed z-30 bottom-3 sm:bottom-5 left-1/2 -translate-x-1/2 flex items-center p-1.5 rounded-[22px] bg-surface border border-hairline shadow-[0_10px_40px_-8px_rgba(0,0,0,0.28)]"
    >
      <a href="/" aria-current={active === 'home' ? 'page' : undefined} className={`${itemClass} ${active === 'home' ? 'text-ink' : 'text-ink-secondary'}`}>
        <House className="w-5 h-5" strokeWidth={active === 'home' ? 2.4 : 1.8} aria-hidden="true" />
        Home
      </a>
      <a href="/services" aria-current={active === 'services' ? 'page' : undefined} className={`${itemClass} ${active === 'services' ? 'text-ink' : 'text-ink-secondary'}`}>
        <Wrench className="w-5 h-5" strokeWidth={active === 'services' ? 2.4 : 1.8} aria-hidden="true" />
        Services
      </a>
      <button
        type="button"
        onClick={onBook}
        className="mx-0.5 min-[360px]:mx-1 h-14 px-3 min-[360px]:px-4 sm:px-6 rounded-full bg-primary text-on-primary text-base font-semibold inline-flex items-center gap-1.5 hover:bg-primary-hover transition-colors cursor-pointer"
      >
        <Plus className="w-5 h-5 -ml-1" aria-hidden="true" />
        Book
      </button>
      <button type="button" onClick={openBookings} className={`${itemClass} text-ink-secondary`}>
        <CalendarCheck2 className="w-5 h-5" strokeWidth={1.8} aria-hidden="true" />
        Bookings
      </button>
      <a href="/#help" className={`${itemClass} text-ink-secondary`}>
        <CircleHelp className="w-5 h-5" strokeWidth={1.8} aria-hidden="true" />
        Help
      </a>
    </nav>
  );
};
