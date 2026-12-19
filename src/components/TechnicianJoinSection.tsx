import React from 'react';
import { Wrench, LogIn, UserPlus, CheckCircle2, ShieldCheck, MapPin, ArrowRight } from 'lucide-react';
import { Card } from './ui';

interface TechnicianJoinSectionProps {
  onOpenTechnician?: (tab: 'login' | 'register') => void;
}

export const TechnicianJoinSection: React.FC<TechnicianJoinSectionProps> = ({
  onOpenTechnician,
}) => {
  const handleNavigate = (e: React.MouseEvent, tab: 'login' | 'register') => {
    e.preventDefault();
    if (onOpenTechnician) {
      onOpenTechnician(tab);
    } else {
      const url = tab === 'register' ? '/technician?tab=register' : '/technician';
      window.history.pushState({}, '', url);
      window.dispatchEvent(new PopStateEvent('popstate'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <section
      id="technicians"
      className="py-16 md:py-24 bg-surface border-b border-hairline"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">

        {/* I. Final Conversion Banner (Reference-inspired dark editorial card) */}
        <div className="rounded-3xl bg-[#1D1D1F] text-white p-8 sm:p-12 lg:p-14 flex flex-col lg:flex-row lg:items-center justify-between gap-8 border border-hairline/20 shadow-hover">
          <div className="max-w-2xl space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/70">
              Chirala Home Services
            </p>
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight leading-tight">
              Your Home Deserves Better Care.
            </h2>
            <p className="text-base text-white/80 leading-relaxed">
              Book reliable home services with Nivaro. Transparent on-site pricing and local
              coordination across Chirala.
            </p>
          </div>
          <div className="shrink-0">
            <a
              href="/book"
              className="inline-flex items-center justify-center gap-2 px-7 py-4 rounded-full bg-[#E27D60] hover:bg-[#D46B4D] active:bg-[#C45E41] text-white font-semibold text-sm sm:text-base transition-colors shadow-subtle min-h-[48px]"
            >
              <span>Book Your Service</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* For Professionals Partnership Block */}
        <Card surface="subtle" className="p-7 sm:p-10 lg:p-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16">
            <div className="lg:col-span-7">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-ink-secondary mb-4">
                <Wrench className="w-3.5 h-3.5 text-cta" aria-hidden="true" />
                For Professionals
              </p>

              <h2 className="text-2xl sm:text-3xl font-semibold text-ink tracking-tight leading-tight mb-4">
                For Electricians &amp; Plumbers in Chirala
              </h2>

              <p className="text-sm sm:text-base text-ink-secondary leading-relaxed mb-7">
                Are you a skilled electrician or plumber? Join our local network to receive service requests in Paparajuthota, Perala, Kothapeta, and Srinivas Colony.
              </p>

              <div className="flex flex-col sm:flex-row flex-wrap gap-x-6 gap-y-3 border-t border-hairline pt-5 text-sm font-medium text-ink">
                <span className="inline-flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-status-success-text" aria-hidden="true" />
                  <span>Direct customer settlement</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-cta" aria-hidden="true" />
                  <span>Neighbourhood-based dispatch</span>
                </span>
                <span className="inline-flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-status-success-text" aria-hidden="true" />
                  <span>Reviewed local network</span>
                </span>
              </div>
            </div>

            <div className="lg:col-span-5 lg:border-l lg:border-hairline lg:pl-10">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-secondary mb-2">
                Professional portal
              </p>
              <h3 className="text-xl font-semibold text-ink mb-2">
                Sign in or register your trade.
              </h3>
              <p className="text-sm text-ink-secondary leading-relaxed mb-6">
                New registrations are reviewed by our team before job requests are shared. Keep your
                trade details and service area up to date in the portal.
              </p>

              <div className="flex flex-col sm:flex-row lg:flex-col gap-3">
                <a
                  href="/technician"
                  onClick={(e) => handleNavigate(e, 'login')}
                  className="flex-1 inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl bg-ink hover:opacity-90 text-surface font-semibold text-sm sm:text-base transition-opacity cursor-pointer min-h-[48px] text-center"
                >
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                  <span>Professional Login</span>
                </a>

                <a
                  href="/technician?tab=register"
                  onClick={(e) => handleNavigate(e, 'register')}
                  className="flex-1 inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl bg-surface hover:bg-canvas text-ink font-semibold text-sm sm:text-base border border-hairline transition-colors cursor-pointer min-h-[48px] text-center"
                >
                  <UserPlus className="w-4 h-4 text-cta" aria-hidden="true" />
                  <span>Join as a Professional</span>
                </a>
              </div>
            </div>
          </div>
        </Card>

      </div>
    </section>
  );
};
