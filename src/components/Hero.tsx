import React, { useEffect, useState } from 'react';
import { MapPin, LocateFixed, Search, ArrowRight, ChevronLeft, ChevronRight, CheckCircle2 } from 'lucide-react';
import { Neighborhood, ServiceCategory } from '../types';
import { Tilt3D } from './ui';

const PROMO_SLIDES = [
  {
    key: 'electrical',
    category: 'Electrical Repairs' as ServiceCategory,
    badge: 'Available in Chirala',
    title: 'Safe Electrical Repairs & Diagnostics',
    subtitle: 'Switches, sockets, MCB tripping, fans, and residential wiring faults.',
    image: '/images/service-electrical.jpg',
    imageAlt: 'Electrician inspecting a residential wall switchboard',
  },
  {
    key: 'plumbing',
    category: 'Plumbing Repairs' as ServiceCategory,
    badge: 'Available in Chirala',
    title: 'Dependable Plumbing & Leak Fixes',
    subtitle: 'Taps, mixers, showers, pipe leaks, drainage, and water tank fittings.',
    image: '/images/service-plumbing.jpg',
    imageAlt: 'Plumber adjusting a brushed-steel kitchen mixer tap',
  },
];

const OUR_PROMISES = [
  'Trained & experienced professionals',
  'Vetted & background-verified',
  'Transparent & fixed pricing',
  'Unconditional warranty on all repair jobs',
];

interface HeroProps {
  onSelectService?: (category: ServiceCategory, problemDescription?: string) => void;
  onSelectLocation?: (neighborhood?: Neighborhood | '', address?: string) => void;
  onOpenTechnician?: (tab: 'login' | 'register') => void;
}

const CHIRALA_AREAS: Neighborhood[] = [
  'Paparajuthota',
  'Perala',
  'Kothapeta',
  'Srinivas Colony',
  'Vadarevu',
];

const SERVICE_OPTIONS: { label: string; category: ServiceCategory; description: string }[] = [
  { label: 'Electrical Repairs', category: 'Electrical Repairs', description: 'Electrical problem' },
  { label: 'Plumbing Repairs', category: 'Plumbing Repairs', description: 'Plumbing problem' },
];

export const Hero: React.FC<HeroProps> = ({
  onSelectService,
  onSelectLocation,
}) => {
  const [selectedArea, setSelectedArea] = useState<Neighborhood | ''>('');
  const [selectedTrade, setSelectedTrade] = useState<ServiceCategory>('Electrical Repairs');
  const [searchQuery, setSearchQuery] = useState('');
  const [detectStatus, setDetectStatus] = useState<'idle' | 'locating' | 'ready' | 'error'>('idle');
  const [detectedLabel, setDetectedLabel] = useState('');
  const [slideIdx, setSlideIdx] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);

  useEffect(() => {
    if (carouselPaused) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const id = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % PROMO_SLIDES.length);
    }, 5000);
    return () => window.clearInterval(id);
  }, [carouselPaused]);

  const QUICK_SEARCH_ITEMS: { label: string; category: ServiceCategory; description: string; active: boolean }[] = [
    { label: 'Switches, sockets & MCB', category: 'Electrical Repairs', description: 'Switch or socket is not working', active: true },
    { label: 'Ceiling fan not working', category: 'Electrical Repairs', description: 'Fan is not working', active: true },
    { label: 'Electrical wiring problem', category: 'Electrical Repairs', description: 'Electrical problem', active: true },
    { label: 'Tap repair', category: 'Plumbing Repairs', description: 'Tap repair required', active: true },
    { label: 'Water leakage / pipe leak', category: 'Plumbing Repairs', description: 'Water leakage problem', active: true },
    { label: 'Washbasin blockage / drainage', category: 'Plumbing Repairs', description: 'Plumbing problem', active: true },
    { label: 'AC Repair & Services', category: 'AC Repair & Services', description: '', active: false },
    { label: 'Carpentry Services', category: 'Carpentry Services', description: '', active: false },
  ];

  const searchMatches = searchQuery.trim()
    ? QUICK_SEARCH_ITEMS.filter(
        (item) =>
          item.label.toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
          item.category.toLowerCase().includes(searchQuery.trim().toLowerCase())
      )
    : [];

  const handleDetectLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setDetectStatus('error');
      return;
    }
    setDetectStatus('locating');
    let settled = false;
    const timeoutGuard = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        setDetectStatus('error');
      }
    }, 8500);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutGuard);
        try {
          const { latitude, longitude } = pos.coords;
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=en&lat=${latitude}&lon=${longitude}`
          );
          if (!res.ok) throw new Error('Geocoding unavailable');
          const data = (await res.json()) as { display_name?: string };
          const addr = data.display_name || '';
          const matchedArea = CHIRALA_AREAS.find((a) =>
            addr.toLowerCase().includes(a.toLowerCase())
          );
          if (matchedArea) setSelectedArea(matchedArea);
          setDetectedLabel(addr ? addr.split(',').slice(0, 2).join(', ') : 'Location detected');
          setDetectStatus('ready');
          onSelectLocation?.(matchedArea, addr || undefined);
        } catch {
          setDetectStatus('error');
        }
      },
      () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutGuard);
        setDetectStatus('error');
      },
      { timeout: 8000 }
    );
  };

  const handleStartBooking = (e: React.FormEvent) => {
    e.preventDefault();
    const matched = SERVICE_OPTIONS.find((s) => s.category === selectedTrade) || SERVICE_OPTIONS[0];
    onSelectService?.(matched.category, matched.description);
    if (selectedArea) {
      onSelectLocation?.(selectedArea);
    }
    const bookingSection = document.getElementById('booking');
    if (bookingSection) {
      bookingSection.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <section
      id="home"
      className="relative pt-12 pb-16 md:pt-16 md:pb-24 overflow-hidden bg-canvas text-ink border-b border-hairline"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">

          {/* Left: Editorial headline, copy, and floating search/booking launcher */}
          <div className="lg:col-span-7 space-y-6">
            <h1 className="text-4xl sm:text-5xl lg:text-[56px] font-semibold tracking-[-0.035em] text-ink leading-[1.06]">
              Reliable Local Home Services.{' '}
              <span className="text-ink-muted">Right at Your Doorstep.</span>
            </h1>

            <p className="text-base sm:text-lg text-ink-secondary leading-relaxed max-w-xl">
              Find trusted technicians in Chirala for electrical, plumbing, AC repair, and carpentry.
              Transparent pricing, convenient booking, and dependable service with Nivaro.
            </p>

            {/* Reference-inspired Floating Search & Booking Pill Bar */}
            <form
              onSubmit={handleStartBooking}
              className="rounded-2xl bg-surface-elevated border border-hairline shadow-hover p-2.5 sm:p-3 max-w-2xl"
              aria-label="Quick location and service search"
            >
              {/* Keyword Search Bar */}
              <div className="relative mb-2.5">
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-canvas border border-hairline hover:border-[#4A4A4A]/30 focus-within:border-[#E27D60] focus-within:shadow-[0_0_0_3px_rgba(226,125,96,0.18)] transition-[border-color,box-shadow] duration-150 min-h-[46px]">
                  <Search className="w-4 h-4 text-ink-secondary shrink-0" aria-hidden="true" />
                  <input
                    id="hero-service-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search services (e.g. fan, switch, tap, leak, AC, carpentry)..."
                    aria-label="Search home services"
                    className="w-full bg-transparent text-xs sm:text-sm font-medium text-ink placeholder:text-ink-secondary focus:outline-none"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="text-xs font-semibold text-ink-secondary hover:text-ink px-1.5 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
                {searchQuery.trim() && (
                  <ul
                    className="mt-1.5 rounded-xl border border-hairline bg-surface-elevated divide-y divide-hairline shadow-hover max-h-56 overflow-y-auto"
                    role="listbox"
                    aria-label="Service search results"
                  >
                    {searchMatches.length === 0 ? (
                      <li className="px-3.5 py-2.5 text-xs text-ink-secondary">
                        No matching services found. Try fan, switch, tap, or leak.
                      </li>
                    ) : (
                      searchMatches.map((item) => (
                        <li key={item.label}>
                          {item.active ? (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedTrade(item.category);
                                setSearchQuery('');
                                onSelectService?.(item.category, item.description);
                                const el = document.getElementById('booking');
                                if (el) el.scrollIntoView({ behavior: 'smooth' });
                              }}
                              className="w-full px-3.5 py-2.5 text-left text-xs sm:text-sm flex items-center justify-between gap-2 hover:bg-canvas transition-colors cursor-pointer"
                            >
                              <span className="font-medium text-ink">{item.label}</span>
                              <span className="text-[11px] font-semibold text-cta">Book &rarr;</span>
                            </button>
                          ) : (
                            <div className="w-full px-3.5 py-2.5 text-left text-xs sm:text-sm flex items-center justify-between gap-2 opacity-80">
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

              <div className="grid grid-cols-1 sm:grid-cols-[1fr,1fr,auto] gap-2 items-center">
                {/* Location selector + detect */}
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-surface-subtle border border-hairline/70 min-h-[46px]">
                  <MapPin className="w-4 h-4 text-cta shrink-0" aria-hidden="true" />
                  <label htmlFor="hero-location-select" className="sr-only">
                    Select Chirala area
                  </label>
                  <select
                    id="hero-location-select"
                    value={selectedArea}
                    onChange={(e) => {
                      const val = e.target.value as Neighborhood | '';
                      setSelectedArea(val);
                      if (val) onSelectLocation?.(val);
                    }}
                    className="w-full bg-transparent text-xs sm:text-sm font-medium text-ink focus:outline-none cursor-pointer"
                  >
                    <option value="">Select Chirala area</option>
                    {CHIRALA_AREAS.map((area) => (
                      <option key={area} value={area}>
                        {area}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleDetectLocation}
                    title="Detect current location"
                    aria-label="Detect current location"
                    className="p-1.5 rounded-lg text-ink-secondary hover:text-cta hover:bg-surface transition-colors shrink-0 cursor-pointer"
                  >
                    <LocateFixed className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>

                {/* Service selector */}
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-surface-subtle border border-hairline/70 min-h-[46px]">
                  <Search className="w-4 h-4 text-ink-secondary shrink-0" aria-hidden="true" />
                  <label htmlFor="hero-service-select" className="sr-only">
                    Choose service category
                  </label>
                  <select
                    id="hero-service-select"
                    value={selectedTrade}
                    onChange={(e) => setSelectedTrade(e.target.value as ServiceCategory)}
                    className="w-full bg-transparent text-xs sm:text-sm font-medium text-ink focus:outline-none cursor-pointer"
                  >
                    {SERVICE_OPTIONS.map((opt) => (
                      <option key={opt.category} value={opt.category}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Primary CTA */}
                <Tilt3D maxTilt={10}>
                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#E27D60] hover:bg-[#D46B4D] active:bg-[#C45E41] text-white font-semibold text-sm transition-colors shadow-subtle min-h-[46px] cursor-pointer whitespace-nowrap"
                  >
                    <span>Book a Service</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </Tilt3D>
              </div>

              {detectStatus !== 'idle' && (
                <p className="mt-2 px-2 text-[11px] text-ink-secondary" aria-live="polite">
                  {detectStatus === 'locating' && 'Detecting your location…'}
                  {detectStatus === 'ready' && `Location noted: ${detectedLabel}. Confirm exact street in the booking form below.`}
                  {detectStatus === 'error' && 'Could not detect GPS location. Please select your Chirala area above.'}
                </p>
              )}
            </form>

            {/* Secondary link */}
            <div className="flex flex-wrap items-center gap-4 pt-1 text-sm">
              <a
                href="/services"
                className="font-semibold text-link hover:underline underline-offset-4"
              >
                Explore all electrical &amp; plumbing services &rarr;
              </a>
            </div>
          </div>

          {/* Right: Rotating 3D Promotional Carousel + Our Promises */}
          <div className="lg:col-span-5 space-y-4">
            <div
              onMouseEnter={() => setCarouselPaused(true)}
              onMouseLeave={() => setCarouselPaused(false)}
              onTouchStart={() => setCarouselPaused(true)}
              onTouchEnd={() => setCarouselPaused(false)}
            >
              <Tilt3D maxTilt={8}>
                <div className="relative rounded-3xl overflow-hidden border border-hairline bg-surface shadow-hover">
                  <div className="relative h-[260px] sm:h-[300px] overflow-hidden">
                    <img
                      src={PROMO_SLIDES[slideIdx].image}
                      alt={PROMO_SLIDES[slideIdx].imageAlt}
                      className="w-full h-full object-cover object-top transition-opacity duration-500"
                      width={1280}
                      height={720}
                      loading="eager"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                    <div className="absolute top-3 left-3 rounded-full bg-surface/90 backdrop-blur-md border border-hairline px-3 py-1 text-[11px] font-semibold text-ink shadow-subtle">
                      {PROMO_SLIDES[slideIdx].badge}
                    </div>
                    <div className="absolute bottom-3 left-4 right-4 text-white">
                      <h2 className="text-lg sm:text-xl font-semibold leading-snug">
                        {PROMO_SLIDES[slideIdx].title}
                      </h2>
                      <p className="text-xs text-white/85 mt-1">
                        {PROMO_SLIDES[slideIdx].subtitle}
                      </p>
                    </div>
                  </div>
                  <div className="px-4 py-3 bg-surface-elevated border-t border-hairline flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5" role="tablist" aria-label="Promotional slides">
                      {PROMO_SLIDES.map((slide, idx) => (
                        <button
                          key={slide.key}
                          type="button"
                          role="tab"
                          aria-selected={idx === slideIdx}
                          aria-label={`Show slide ${idx + 1}: ${slide.title}`}
                          onClick={() => setSlideIdx(idx)}
                          className={`h-2 rounded-full transition-all cursor-pointer ${
                            idx === slideIdx ? 'w-6 bg-[#E27D60]' : 'w-2 bg-hairline'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSlideIdx((prev) => (prev === 0 ? PROMO_SLIDES.length - 1 : prev - 1))}
                        aria-label="Previous slide"
                        className="p-1.5 rounded-full border border-hairline bg-surface hover:bg-surface-subtle text-ink cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setSlideIdx((prev) => (prev + 1) % PROMO_SLIDES.length)}
                        aria-label="Next slide"
                        className="p-1.5 rounded-full border border-hairline bg-surface hover:bg-surface-subtle text-ink cursor-pointer"
                      >
                        <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              </Tilt3D>
            </div>

            {/* Our Promises (Directly beneath promotional banner) */}
            <div className="rounded-2xl border border-hairline bg-surface-elevated p-4 sm:p-5 shadow-subtle">
              <div className="flex items-center gap-2 mb-3">
                <CheckCircle2 className="w-4 h-4 text-[#2D4F1E]" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-ink">Our Promises</h3>
              </div>
              <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-ink-secondary">
                {OUR_PROMISES.map((promise) => (
                  <li key={promise} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#2D4F1E] shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="leading-snug text-ink">{promise}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
};
