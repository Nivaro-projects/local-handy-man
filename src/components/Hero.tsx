import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Check } from 'lucide-react';
import { ServiceCategory } from '../types';
import { COMING_SOON_SERVICES } from './Services';
import { ServiceSearch } from './ServiceSearch';
import { ComingSoonBadge } from './ComingSoonBadge';
import { Tilt3D } from './ui/Tilt3D';

interface HeroProps {
  /** Opens the booking form with this repair filled in. */
  onSelectService: (category: ServiceCategory, problemDescription?: string) => void;
  /** Opens an empty booking form. */
  onStartBooking: () => void;
}

const SLIDES: {
  key: string;
  title: string;
  text: string;
  image: string;
  imageAlt: string;
  position: string;
  wash: string;
  light: boolean;
  category?: ServiceCategory;
}[] = [
  {
    key: 'approve',
    title: 'You approve the price before any work starts',
    text: 'The technician looks at the fault first, then gives you a quote.',
    image: '/images/home/technician.webp',
    imageAlt: 'Technician holding a tool case',
    position: 'object-[76%_0%] max-sm:h-[68%]',
    wash: 'var(--color-wash-approve)',
    light: true,
  },
  {
    key: 'electrical',
    title: 'Switch sparking? Fan stopped?',
    text: 'Book an electrician for a visit at home.',
    image: '/images/home/electrical.webp',
    imageAlt: 'Electrician working on a wall switchboard',
    position: 'object-[50%_30%]',
    wash: 'var(--color-wash-electrical)',
    light: false,
    category: 'Electrical Repairs',
  },
  {
    key: 'plumbing',
    title: 'Tap dripping? Pipe leaking?',
    text: 'Book a plumber for a visit at home.',
    image: '/images/home/plumbing.webp',
    imageAlt: 'Plumber fixing a kitchen tap',
    position: 'object-[50%_35%]',
    wash: 'var(--color-wash-plumbing)',
    light: false,
    category: 'Plumbing Repairs',
  },
];

// Only what the booking process really does today. No warranty, rating or "verified" claims.
const PROMISES = [
  'Quote before work starts',
  'No advance payment',
  'Pay after the job is done',
  'Technicians approved by our team',
];

const BOOKABLE: { label: string; category: ServiceCategory; problem: string; image: string }[] = [
  { label: 'Electrician', category: 'Electrical Repairs', problem: 'Electrical problem', image: '/images/home/tile-electrical.webp' },
  { label: 'Plumber', category: 'Plumbing Repairs', problem: 'Plumbing problem', image: '/images/home/tile-plumbing.webp' },
];

export const Hero: React.FC<HeroProps> = ({ onSelectService, onStartBooking }) => {
  const [slideIdx, setSlideIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => setSlideIdx((i) => (i + 1) % SLIDES.length), 6000);
    return () => window.clearInterval(id);
  }, [paused, slideIdx]);

  const slide = SLIDES[slideIdx];
  const move = (by: number) => setSlideIdx((i) => (i + by + SLIDES.length) % SLIDES.length);

  return (
    <section id="home" className="nv-wash" style={{ backgroundColor: slide.wash }}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 md:py-8">
        <div className="grid lg:grid-cols-12 gap-4 md:gap-6">
          {/* What do you need? */}
          {/* z-10: search results open over the banner. The panel itself does not tilt: a tilt
              inside a tilt makes the browser drop taps on the inner tiles. */}
          <div className="lg:col-span-5 relative z-10 rounded-3xl bg-surface p-5 sm:p-7 lg:p-8 flex flex-col">
            <Tilt3D maxTilt={9}>
            <h1 className="text-[32px] sm:text-[40px] lg:text-[44px] font-semibold text-ink leading-[1.08]">
              Local electricians and plumbers, at your door in Chirala
            </h1>
            </Tilt3D>

            <ServiceSearch id="hero-service-search" className="relative z-10 mt-5 md:hidden" />

            <ul className="mt-6 lg:mt-auto lg:pt-8 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-x-3 gap-y-4 lg:gap-4">
              {BOOKABLE.map((item) => (
                <li key={item.label}>
                  <Tilt3D maxTilt={14} perspective={700}>
                  <button
                    type="button"
                    onClick={() => onSelectService(item.category, item.problem)}
                    className="group w-full text-left cursor-pointer"
                  >
                    <img
                      src={item.image}
                      alt=""
                      width={480}
                      height={480}
                      className="w-full aspect-[5/3] sm:aspect-square lg:aspect-[5/3] object-cover rounded-2xl"
                    />
                    <span className="block mt-2 text-base sm:text-lg font-medium text-ink leading-tight group-hover:underline underline-offset-4">
                      {item.label}
                    </span>
                  </button>
                  </Tilt3D>
                </li>
              ))}
              {COMING_SOON_SERVICES.map((svc) => (
                <li key={svc.key}>
                  <Tilt3D maxTilt={14} perspective={700}>
                    <span className="nv-3d relative block">
                      <img
                        src={svc.tile}
                        alt=""
                        width={480}
                        height={480}
                        className="w-full aspect-[5/3] sm:aspect-square lg:aspect-[5/3] object-cover rounded-2xl"
                      />
                      <ComingSoonBadge className="absolute left-2 bottom-2" />
                    </span>
                    <span className="block mt-2 text-base sm:text-lg font-medium text-ink leading-tight">{svc.title}</span>
                  </Tilt3D>
                </li>
              ))}
            </ul>
          </div>

          {/* Rotating banner and promises */}
          <div className="lg:col-span-7 flex flex-col gap-4 md:gap-6 min-w-0">
            <Tilt3D maxTilt={6}>
            <div
              role="group"
              aria-roledescription="carousel"
              aria-label="Highlights"
              onMouseEnter={() => setPaused(true)}
              onMouseLeave={() => setPaused(false)}
              onFocusCapture={() => setPaused(true)}
              onBlurCapture={() => setPaused(false)}
              className="relative h-[420px] sm:h-[400px] lg:h-[440px] rounded-3xl overflow-hidden bg-[#E9EAEC]"
            >
              {SLIDES.map((s, i) => (
                <img
                  key={s.key}
                  src={s.image}
                  alt={i === slideIdx ? s.imageAlt : ''}
                  aria-hidden={i !== slideIdx}
                  width={1344}
                  height={756}
                  loading={i === 0 ? 'eager' : 'lazy'}
                  className={`absolute inset-0 w-full h-full object-cover ${s.position} transition-opacity duration-700 ${
                    i === slideIdx ? 'opacity-100' : 'opacity-0'
                  }`}
                />
              ))}
              <div
                className={`absolute inset-0 ${
                  slide.light
                    ? 'bg-gradient-to-t from-[#E9EAEC] from-45% via-[#E9EAEC]/80 via-55% to-transparent to-70% sm:bg-none'
                    : 'bg-gradient-to-t from-black/80 via-black/30 to-transparent'
                }`}
              />
              <div
                aria-live={paused ? 'polite' : 'off'}
                className={`absolute left-0 bottom-0 p-5 sm:p-8 max-w-[21rem] sm:max-w-sm ${
                  slide.light ? 'text-[#101012]' : 'text-white sm:max-w-md'
                }`}
              >
                <h2 className="text-[26px] sm:text-4xl font-semibold leading-[1.1]">{slide.title}</h2>
                <p className="mt-2 text-base sm:text-lg leading-snug opacity-90 sm:max-w-[17rem]">{slide.text}</p>
                <button
                  type="button"
                  onClick={() => (slide.category ? onSelectService(slide.category) : onStartBooking())}
                  className={`mt-5 h-12 px-6 rounded-lg text-base font-semibold cursor-pointer transition-colors ${
                    slide.light ? 'bg-[#1D1D1F] text-white hover:bg-[#3A3A3C]' : 'bg-[#FFFFFF] text-[#101012] hover:bg-[#E8E8ED]'
                  }`}
                >
                  Book now
                </button>
              </div>
              <div className="absolute right-4 bottom-4 sm:right-6 sm:bottom-6 flex gap-2">
                <button type="button" onClick={() => move(-1)} aria-label="Previous highlight" className="hidden sm:flex w-11 h-11 rounded-full bg-[#FFFFFF] text-[#101012] items-center justify-center cursor-pointer hover:bg-[#E8E8ED]">
                  <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                </button>
                <button type="button" onClick={() => move(1)} aria-label="Next highlight" className="flex w-11 h-11 rounded-full bg-[#FFFFFF] text-[#101012] items-center justify-center cursor-pointer hover:bg-[#E8E8ED]">
                  <ChevronRight className="w-5 h-5" aria-hidden="true" />
                </button>
              </div>
            </div>
            </Tilt3D>

            <Tilt3D maxTilt={6} className="flex-1">
            <ul className="h-full rounded-3xl bg-surface px-5 py-5 sm:px-8 grid grid-cols-1 min-[420px]:grid-cols-2 gap-x-6 gap-y-3 content-center">
              {PROMISES.map((promise) => (
                <li key={promise} className="flex items-start gap-2.5 text-base sm:text-lg text-ink leading-snug">
                  <Check className="w-5 h-5 mt-0.5 text-brand shrink-0" strokeWidth={2.5} aria-hidden="true" />
                  {promise}
                </li>
              ))}
            </ul>
            </Tilt3D>
          </div>
        </div>
      </div>
    </section>
  );
};
