import React, { useState } from 'react';
import { Check, ShieldCheck } from 'lucide-react';
import { ServiceCategory } from '../types';
import { HERO_SLIDES, HeroBanner } from './HeroBanner';
import { ServiceSearch } from './ServiceSearch';
import { Tilt3D } from './ui/Tilt3D';

interface HeroProps {
  /** Opens the booking form with this repair filled in. */
  onSelectService: (category: ServiceCategory, problemDescription?: string) => void;
  /** Opens an empty booking form. */
  onStartBooking: () => void;
}

// Only what the booking process really does today. No warranty, rating or "verified" claims.
const PROMISES = [
  'Quote before work starts',
  'No advance payment',
  'Pay after the job is done',
  'Technicians approved by our team',
];

export const Hero: React.FC<HeroProps> = ({ onSelectService, onStartBooking }) => {
  const [wash, setWash] = useState(HERO_SLIDES[0].wash);

  return (
    <section id="home" className="nv-wash" style={{ backgroundColor: wash }}>
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pt-6 pb-10 md:pt-12 md:pb-16">
        <div className="grid lg:grid-cols-12 gap-6 lg:gap-10 lg:items-center">
          {/* z-10: search results open over the banner. */}
          <div className="lg:col-span-5 relative z-10 pt-2 lg:pt-0">
            <h1 className="nv-hero-title text-[40px] sm:text-[56px] lg:text-[64px] font-semibold text-ink">
              Local electricians and plumbers, at your door in Chirala
            </h1>
            <p className="mt-5 text-lg sm:text-xl text-ink-secondary leading-relaxed max-w-md">
              Approved technicians. You see the price before work starts, and pay after the job.
            </p>
            <div className="mt-7 max-w-md">
              <ServiceSearch id="hero-service-search" />
              <button
                type="button"
                onClick={onStartBooking}
                className="mt-4 h-12 px-7 rounded-full bg-primary text-on-primary text-[17px] font-medium hover:bg-primary-hover transition-colors cursor-pointer"
              >
                Book a repair
              </button>
            </div>
          </div>

          {/* Rotating banner and promises */}
          <div className="lg:col-span-7 flex flex-col gap-5 min-w-0">
            <HeroBanner onSelectService={onSelectService} onStartBooking={onStartBooking} onWash={setWash} />

            <Tilt3D maxTilt={6}>
            <div className="rounded-3xl bg-surface px-5 py-5 sm:px-8">
              <h2 className="flex items-center gap-2.5 text-xl sm:text-2xl font-semibold text-ink">
                <ShieldCheck
                  className="w-8 h-8 shrink-0 fill-[#1E8E3E] stroke-white"
                  strokeWidth={2}
                  aria-hidden="true"
                />
                Our promises
              </h2>
              <ul className="mt-4 grid grid-cols-1 min-[420px]:grid-cols-2 gap-x-6 gap-y-3">
                {PROMISES.map((promise) => (
                  <li key={promise} className="flex items-start gap-2.5 text-base sm:text-lg text-ink leading-snug">
                    <Check className="w-5 h-5 mt-0.5 text-[#1E8E3E] dark:text-[#4CC46A] shrink-0" strokeWidth={2.5} aria-hidden="true" />
                    {promise}
                  </li>
                ))}
              </ul>
            </div>
            </Tilt3D>
          </div>
        </div>
      </div>
    </section>
  );
};
