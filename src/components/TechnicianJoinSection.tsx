import React from 'react';
import { Tilt3D } from './ui/Tilt3D';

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
    <section id="technicians" className="bg-surface pb-16 md:pb-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <Tilt3D maxTilt={5}>
        <div className="rounded-3xl border bg-surface border-hairline p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="max-w-2xl">
            <h2 className="text-[28px] md:text-4xl font-semibold text-ink leading-tight">
              For Electricians &amp; Plumbers in Chirala
            </h2>
            <p className="mt-3 text-lg text-ink-secondary leading-relaxed">
              Are you a skilled electrician or plumber? Join our local network to receive service requests in Paparajuthota, Perala, Kothapeta, and Srinivas Colony.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 shrink-0">
            <a
              href="/technician?tab=register"
              onClick={(e) => handleNavigate(e, 'register')}
              className="inline-flex items-center justify-center h-12 px-6 rounded-lg bg-primary text-on-primary text-base font-semibold hover:bg-primary-hover transition-colors"
            >
              Join as a Professional
            </a>
            <a
              href="/technician"
              onClick={(e) => handleNavigate(e, 'login')}
              className="inline-flex items-center justify-center h-12 px-6 rounded-lg border border-hairline text-ink text-base font-semibold hover:border-ink transition-colors"
            >
              Professional Login
            </a>
          </div>
        </div>
        </Tilt3D>
      </div>
    </section>
  );
};
