import React, { useState } from 'react';
import { ArrowUpRight, Check, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { ServiceCategory } from '../types';
import { Badge, Card, Tilt3D } from './ui';

interface ServicesProps {
  onSelectService: (category: ServiceCategory, problemDescription?: string) => void;
}

interface SubServiceItem {
  key: string;
  label: string;
  description: string;
}

interface PrimaryServiceCard {
  key: string;
  category: ServiceCategory;
  title: string;
  shortDesc: string;
  defaultDescription: string;
  image: string;
  imageAlt: string;
  subservices: SubServiceItem[];
}

const PRIMARY_SERVICES: PrimaryServiceCard[] = [
  {
    key: 'electrical',
    category: 'Electrical Repairs',
    title: 'Electrical Repairs',
    shortDesc: 'Safe residential electrical troubleshooting, fixtures, and switchboard repairs.',
    defaultDescription: 'Electrical problem',
    image: '/images/service-electrical.jpg',
    imageAlt: 'Electrician inspecting a residential wall switchboard',
    subservices: [
      { key: 'switch', label: 'Switches, sockets and MCB', description: 'Switch or socket is not working' },
      { key: 'fan', label: 'Fans, lights and appliances', description: 'Fan is not working' },
      { key: 'wiring', label: 'Wiring and electrical fault diagnosis', description: 'Electrical problem' },
      { key: 'short-circuit', label: 'Short-circuit and electrical troubleshooting', description: 'Electrical problem' },
    ],
  },
  {
    key: 'plumbing',
    category: 'Plumbing Repairs',
    title: 'Plumbing Repairs',
    shortDesc: 'Reliable doorstep plumbing for leaks, fittings, drainage, and water tanks.',
    defaultDescription: 'Plumbing problem',
    image: '/images/service-plumbing.jpg',
    imageAlt: 'Plumber adjusting a brushed-steel kitchen mixer tap',
    subservices: [
      { key: 'tap', label: 'Taps, mixers and showers', description: 'Tap repair required' },
      { key: 'leak', label: 'Pipe leaks and drainage', description: 'Water leakage problem' },
      { key: 'tank', label: 'Water tanks and water connections', description: 'Plumbing problem' },
      { key: 'bath-kitchen', label: 'Bathroom and kitchen plumbing', description: 'Plumbing problem' },
    ],
  },
  {
    key: 'ac',
    category: 'AC Repair & Services',
    title: 'AC Repair & Services',
    shortDesc: 'Complete split and window AC servicing, installation, and cooling diagnostics.',
    defaultDescription: 'AC service or repair required',
    image: '/images/service-ac.jpg',
    imageAlt: 'Technician servicing a split air conditioner unit',
    subservices: [
      { key: 'ac-service', label: 'AC servicing and cleaning', description: 'AC servicing and cleaning required' },
      { key: 'ac-install', label: 'AC installation and uninstallation', description: 'AC installation or uninstallation required' },
      { key: 'ac-repair', label: 'AC troubleshooting and repairs', description: 'AC service or repair required' },
      { key: 'ac-gas', label: 'Gas-related diagnostics', description: 'AC gas and cooling diagnostics required' },
    ],
  },
  {
    key: 'carpentry',
    category: 'Carpentry Services',
    title: 'Carpentry Services',
    shortDesc: 'Precision home woodwork, door adjustments, furniture fixes, and hardware fittings.',
    defaultDescription: 'Carpentry service or repair required',
    image: '/images/service-carpentry.jpg',
    imageAlt: 'Carpenter adjusting a wooden cabinet hinge with a screwdriver',
    subservices: [
      { key: 'furniture', label: 'Furniture repairs', description: 'Furniture repair required' },
      { key: 'doors', label: 'Door and cabinet repairs', description: 'Door or cabinet repair required' },
      { key: 'hinges', label: 'Hinges, handles and fittings', description: 'Hinges, handles or fittings repair required' },
      { key: 'shelves', label: 'Shelves and general woodwork', description: 'Carpentry service or repair required' },
    ],
  },
];

const COMING_SOON_SERVICES = [
  {
    key: 'ac',
    title: 'AC Repair & Services',
    shortDesc: 'Split & window AC servicing, installation, and cooling diagnostics.',
    image: '/images/service-ac.jpg',
    imageAlt: 'Technician servicing a split air conditioner unit',
  },
  {
    key: 'carpentry',
    title: 'Carpentry Services',
    shortDesc: 'Home woodwork, door adjustments, furniture fixes, and hardware fittings.',
    image: '/images/service-carpentry.jpg',
    imageAlt: 'Carpenter adjusting a wooden cabinet hinge with a screwdriver',
  },
];

const SPOTLIGHT_ITEMS = [
  {
    title: 'Same-Day Switchboard & MCB Diagnostics',
    category: 'Electrical Repairs' as ServiceCategory,
    description: 'Switch or socket is not working',
    note: 'On-site inspection before any repair work starts.',
  },
  {
    title: 'Kitchen & Bathroom Leak Resolution',
    category: 'Plumbing Repairs' as ServiceCategory,
    description: 'Water leakage problem',
    note: 'Taps, mixers, joints, and drainage clearing across Chirala.',
  },
];

const MOST_REQUESTED = [
  { key: 'mr-switch', label: 'Switch & Socket Repair', category: 'Electrical Repairs' as ServiceCategory, description: 'Switch or socket is not working' },
  { key: 'mr-fan', label: 'Ceiling Fan Repair', category: 'Electrical Repairs' as ServiceCategory, description: 'Fan is not working' },
  { key: 'mr-tap', label: 'Tap & Mixer Repair', category: 'Plumbing Repairs' as ServiceCategory, description: 'Tap repair required' },
  { key: 'mr-leak', label: 'Pipe Leak & Drainage', category: 'Plumbing Repairs' as ServiceCategory, description: 'Water leakage problem' },
];

export const Services: React.FC<ServicesProps> = ({ onSelectService }) => {
  const [selectedKey, setSelectedKey] = useState<string>('');
  const [spotlightIdx, setSpotlightIdx] = useState<number>(0);

  const activeServices = PRIMARY_SERVICES.filter(
    (s) => s.category === 'Electrical Repairs' || s.category === 'Plumbing Repairs'
  );

  const handleBook = (key: string, category: ServiceCategory, problemDescription: string) => {
    if (category !== 'Electrical Repairs' && category !== 'Plumbing Repairs') return;
    setSelectedKey(key);
    onSelectService(category, problemDescription);
    const bookingSection = document.getElementById('booking');
    if (bookingSection) {
      bookingSection.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <section id="services" className="py-16 md:py-24 bg-surface border-b border-hairline">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10 pb-6 border-b border-hairline">
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-secondary mb-2">
              Home Services
            </p>
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-ink">
              Our Core Services
            </h2>
            <p className="text-sm sm:text-base text-ink-secondary mt-2 leading-relaxed">
              Choose a service category or pick a specific issue below to pre-fill your booking
              request.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Badge variant="info">Quote after on-site inspection</Badge>
            <a
              href="/services"
              className="px-4 py-2 rounded-full text-xs font-semibold text-link border border-hairline hover:bg-surface-subtle transition-colors min-h-[40px] inline-flex items-center"
            >
              View Service Details &rarr;
            </a>
          </div>
        </div>

        {/* Exactly 4 Primary Service Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {activeServices.map((svc) => {
            const isCardSelected =
              selectedKey === svc.key ||
              svc.subservices.some((sub) => sub.key === selectedKey);

            return (
              <Tilt3D key={svc.key} maxTilt={6} className="h-full">
                <Card
                  surface="elevated"
                  interactive
                  className={`overflow-hidden flex flex-col justify-between h-full ${
                    isCardSelected ? 'ring-2 ring-cta' : ''
                  }`}
                >
                <div>
                  <div className="relative h-48 bg-surface-subtle overflow-hidden">
                    <img
                      src={svc.image}
                      alt={svc.imageAlt}
                      className="w-full h-full object-cover object-top transition-transform duration-slow ease-standard hover:scale-[1.03]"
                      loading="lazy"
                    />
                  </div>

                  <div className="p-5">
                    <h3 className="text-lg font-semibold text-ink">{svc.title}</h3>
                    <p className="text-xs text-ink-secondary mt-1.5 leading-relaxed">
                      {svc.shortDesc}
                    </p>

                    <ul className="mt-4 pt-3 border-t border-hairline space-y-1.5">
                      {svc.subservices.map((sub) => {
                        const isSubSelected = selectedKey === sub.key;
                        return (
                          <li key={sub.key}>
                            <button
                              type="button"
                              onClick={() => handleBook(sub.key, svc.category, sub.description)}
                              aria-pressed={isSubSelected}
                              className={`w-full text-left text-xs py-1 flex items-start gap-2 rounded transition-colors cursor-pointer ${
                                isSubSelected
                                  ? 'text-cta font-semibold'
                                  : 'text-ink-secondary hover:text-ink'
                              }`}
                            >
                              <span
                                className={`mt-1.5 h-1.5 w-1.5 rounded-full shrink-0 ${
                                  isSubSelected ? 'bg-[#E27D60]' : 'bg-hairline'
                                }`}
                                aria-hidden="true"
                              />
                              <span>{sub.label}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>

                <div className="px-5 pb-5 pt-3 border-t border-hairline flex items-center justify-between gap-3">
                  <div>
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-ink-secondary">
                      Pricing
                    </span>
                    <span className="text-xs font-semibold text-ink">
                      Quote on site
                    </span>
                  </div>
                  <Tilt3D maxTilt={12}>
                    <button
                      type="button"
                      onClick={() => handleBook(svc.key, svc.category, svc.defaultDescription)}
                      aria-pressed={isCardSelected}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold min-h-[40px] cursor-pointer bg-black text-white"
                    >
                      {isCardSelected ? (
                        <>
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Selected</span>
                        </>
                      ) : (
                        <>
                          <span>Book Now</span>
                          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </>
                      )}
                    </button>
                  </Tilt3D>
                </div>
              </Card>
              </Tilt3D>
            );
          })}
        </div>

        {/* Transparent pricing note */}
        <p className="mt-8 text-xs sm:text-sm text-ink-secondary leading-relaxed max-w-3xl">
          <strong className="text-ink">Transparent pricing:</strong> Final service quotation will be
          provided after on-site inspection and before work begins. No advance platform payment is
          required.
        </p>

        {/* Most Requested Services */}
        <div className="mt-14 pt-10 border-t border-hairline">
          <h3 className="text-xl sm:text-2xl font-semibold tracking-tight text-ink mb-4">
            Most Requested Services
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {MOST_REQUESTED.map((item) => (
              <Tilt3D key={item.key} maxTilt={8}>
                <button
                  type="button"
                  onClick={() => handleBook(item.key, item.category, item.description)}
                  className="w-full h-full p-4 rounded-2xl border border-hairline bg-canvas hover:border-[#E27D60] text-left transition-colors cursor-pointer flex items-center justify-between gap-3"
                >
                  <div>
                    <span className="block text-sm font-semibold text-ink">{item.label}</span>
                    <span className="block text-xs text-ink-secondary mt-0.5">{item.category}</span>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-cta shrink-0" aria-hidden="true" />
                </button>
              </Tilt3D>
            ))}
          </div>
        </div>

        {/* In the Spotlight Carousel */}
        <div className="mt-12 pt-10 border-t border-hairline">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h3 className="text-xl sm:text-2xl font-semibold tracking-tight text-ink">
              In the Spotlight
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSpotlightIdx((prev) => (prev === 0 ? SPOTLIGHT_ITEMS.length - 1 : prev - 1))}
                aria-label="Previous spotlight item"
                className="p-2 rounded-full border border-hairline bg-canvas hover:bg-surface-subtle text-ink cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setSpotlightIdx((prev) => (prev + 1) % SPOTLIGHT_ITEMS.length)}
                aria-label="Next spotlight item"
                className="p-2 rounded-full border border-hairline bg-canvas hover:bg-surface-subtle text-ink cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
          <Tilt3D maxTilt={5}>
            <Card surface="elevated" className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <Badge variant="info">{SPOTLIGHT_ITEMS[spotlightIdx].category}</Badge>
                <h4 className="text-lg font-semibold text-ink mt-2">{SPOTLIGHT_ITEMS[spotlightIdx].title}</h4>
                <p className="text-sm text-ink-secondary mt-1">{SPOTLIGHT_ITEMS[spotlightIdx].note}</p>
              </div>
              <Tilt3D maxTilt={12} className="shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    handleBook(
                      `spotlight-${spotlightIdx}`,
                      SPOTLIGHT_ITEMS[spotlightIdx].category,
                      SPOTLIGHT_ITEMS[spotlightIdx].description
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-black text-white text-xs sm:text-sm font-semibold cursor-pointer"
                >
                  <span>Book Now</span>
                  <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </Tilt3D>
            </Card>
          </Tilt3D>
        </div>

        {/* New & Noteworthy (Coming Soon — Non-Bookable) */}
        <div className="mt-12 pt-10 border-t border-hairline">
          <div className="flex items-center gap-2 mb-4">
            <Sparkles className="w-4 h-4 text-cta" aria-hidden="true" />
            <h3 className="text-xl sm:text-2xl font-semibold tracking-tight text-ink">
              New &amp; Noteworthy &mdash; Coming Soon
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {COMING_SOON_SERVICES.map((svc) => (
              <Tilt3D key={svc.key} maxTilt={6} className="h-full">
                <Card surface="subtle" className="overflow-hidden flex flex-col justify-between h-full opacity-90">
                  <div>
                    <div className="relative h-44 w-full overflow-hidden bg-surface border-b border-hairline">
                      <img
                        src={svc.image}
                        alt={svc.imageAlt}
                        className="w-full h-full object-cover grayscale-[25%]"
                        width={640}
                        height={400}
                        loading="lazy"
                      />
                      <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-ink text-surface text-[10px] font-semibold uppercase tracking-wider">
                        Coming Soon
                      </span>
                    </div>
                    <div className="p-5">
                      <h4 className="text-lg font-semibold text-ink">{svc.title}</h4>
                      <p className="mt-1.5 text-xs sm:text-sm text-ink-secondary">{svc.shortDesc}</p>
                    </div>
                  </div>
                  <div className="px-5 pb-5 pt-3 border-t border-hairline flex items-center justify-between">
                    <span className="text-xs text-ink-secondary">Expanding to Chirala soon</span>
                    <span className="px-3 py-1.5 rounded-full bg-surface border border-hairline text-xs font-semibold text-ink-secondary">
                      Not yet bookable
                    </span>
                  </div>
                </Card>
              </Tilt3D>
            ))}
          </div>
        </div>

        {/* Planned Future Ecosystem (Configurable, Non-Bookable) */}
        <div className="mt-10 pt-8 border-t border-hairline">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-secondary mb-3">
            Future Expansion Roadmap
          </p>
          <div className="flex flex-wrap gap-2.5">
            {[
              'Home Cleaning',
              'Cleaning Essentials',
              'Spa & Massage Services',
              'Salon & Self-Care',
              'Recurring Maintenance',
            ].map((category) => (
              <span
                key={category}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-canvas border border-hairline text-xs font-medium text-ink-secondary"
              >
                <span>{category}</span>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  Planned
                </span>
              </span>
            ))}
          </div>
        </div>

      </div>
    </section>
  );
};
