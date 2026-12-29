import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ServiceCategory } from '../types';
import { ComingSoonBadge } from './ComingSoonBadge';
import { Tilt3D } from './ui/Tilt3D';
import { generalProblem, servicePicture, useServices } from '../services/serviceCatalog';

interface ServicesProps {
  onSelectService: (category: ServiceCategory, problemDescription?: string) => void;
}

export interface RepairItem {
  key: string;
  label: string;
  detail: string;
  category: ServiceCategory;
  /** Names this repair in a /book link. Each one is different. */
  problem: string;
  image: string;
}

/** The repairs customers can book today. Electrical and plumbing only. */
export const REPAIRS: RepairItem[] = [
  { key: 'switch', label: 'Switches and sockets', detail: 'Loose, sparking or dead', category: 'Electrical Repairs', problem: 'Switch or socket is not working', image: '/images/repairs/switch.webp' },
  { key: 'fan', label: 'Ceiling fan', detail: 'Slow, noisy or stopped', category: 'Electrical Repairs', problem: 'Fan is not working', image: '/images/repairs/fan.webp' },
  { key: 'mcb', label: 'MCB and wiring', detail: 'Power trips or part of the house is dead', category: 'Electrical Repairs', problem: 'MCB or wiring problem', image: '/images/repairs/mcb.webp' },
  { key: 'light', label: 'Lights', detail: 'Flickering, dead or a new fitting', category: 'Electrical Repairs', problem: 'Light is not working', image: '/images/repairs/light.webp' },
  { key: 'tap', label: 'Taps and mixers', detail: 'Dripping, stiff or broken', category: 'Plumbing Repairs', problem: 'Tap repair required', image: '/images/repairs/tap.webp' },
  { key: 'leak', label: 'Pipe leaks', detail: 'Water from a joint, wall or ceiling', category: 'Plumbing Repairs', problem: 'Water leakage problem', image: '/images/repairs/leak.webp' },
  { key: 'drain', label: 'Blocked drain', detail: 'Basin, sink or bathroom floor', category: 'Plumbing Repairs', problem: 'Drain is blocked', image: '/images/repairs/drain.webp' },
  { key: 'tank', label: 'Water tank', detail: 'Overflow, float valve or connection', category: 'Plumbing Repairs', problem: 'Water tank problem', image: '/images/repairs/tank.webp' },
];

export const COMING_SOON_SERVICES = [
  {
    key: 'ac',
    title: 'AC repair',
    detail: 'Servicing, installation and cooling faults',
    image: '/images/home/ac.webp',
    tile: '/images/home/tile-ac.webp',
    imageAlt: 'Technician servicing a split air conditioner',
  },
  {
    key: 'carpentry',
    title: 'Carpentry',
    detail: 'Doors, hinges, cabinets and furniture',
    image: '/images/home/carpentry.webp',
    tile: '/images/home/tile-carpentry.webp',
    imageAlt: 'Carpenter adjusting a cabinet hinge',
  },
];

const ROWS: { id: string; title: string; note: string; category: ServiceCategory; general: string }[] = [
  {
    id: 'electrical',
    title: 'Electrical repairs',
    note: 'Pick the closest match. The electrician checks the rest when they visit.',
    category: 'Electrical Repairs',
    general: 'Electrical problem',
  },
  {
    id: 'plumbing',
    title: 'Plumbing repairs',
    note: 'Leaks, blockages and fittings, in the kitchen, bathroom or on the roof.',
    category: 'Plumbing Repairs',
    general: 'Plumbing problem',
  },
];

const RepairRow: React.FC<{ row: (typeof ROWS)[number]; onBook: ServicesProps['onSelectService'] }> = ({ row, onBook }) => {
  const scroller = useRef<HTMLUListElement>(null);
  const slide = (direction: 1 | -1) =>
    scroller.current?.scrollBy({ left: direction * scroller.current.clientWidth * 0.8, behavior: 'smooth' });

  return (
    <div id={row.id} className="scroll-mt-28">
      <div className="flex items-end justify-between gap-6 mb-6 md:mb-8">
        <div className="max-w-xl">
          <h2 className="text-[28px] md:text-4xl font-semibold text-ink leading-tight">{row.title}</h2>
          <p className="mt-1.5 text-base md:text-lg text-ink-secondary">{row.note}</p>
        </div>
        <div className="hidden sm:flex lg:hidden gap-2 shrink-0">
          <button type="button" onClick={() => slide(-1)} aria-label={`Previous ${row.title.toLowerCase()}`} className="w-11 h-11 rounded-full border border-hairline bg-surface text-ink flex items-center justify-center hover:bg-surface-subtle cursor-pointer">
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <button type="button" onClick={() => slide(1)} aria-label={`Next ${row.title.toLowerCase()}`} className="w-11 h-11 rounded-full border border-hairline bg-surface text-ink flex items-center justify-center hover:bg-surface-subtle cursor-pointer">
            <ChevronRight className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        <button
          type="button"
          onClick={() => onBook(row.category, row.general)}
          className="hidden lg:inline-flex shrink-0 h-11 items-center px-5 rounded-lg border border-hairline text-base font-medium text-ink hover:border-ink transition-colors cursor-pointer"
        >
          Something else
        </button>
      </div>

      <ul
        ref={scroller}
        className="nv-row flex lg:grid lg:grid-cols-4 gap-4 md:gap-6 overflow-x-auto lg:overflow-visible -mx-4 px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0 scroll-px-4 sm:scroll-px-6 py-4 -my-4"
      >
        {REPAIRS.filter((r) => r.category === row.category).map((item) => (
          <li key={item.key} className="w-[44vw] max-w-[220px] sm:w-60 sm:max-w-none lg:w-auto shrink-0">
            <Tilt3D maxTilt={14} perspective={800}>
            <button
              type="button"
              onClick={() => onBook(item.category, item.problem)}
              aria-label={`Book now: ${item.label}`}
              // The invisible edge keeps the corners clickable while the card leans away.
              className="nv-3d group relative block w-full text-left cursor-pointer before:absolute before:-inset-3"
            >
              <span className="nv-3d relative block">
                <img
                  src={item.image}
                  alt={item.label}
                  width={640}
                  height={640}
                  loading="lazy"
                  className="w-full aspect-square object-cover rounded-2xl bg-surface-subtle"
                />
                <span className="nv-lift absolute right-3 -bottom-4 h-10 px-4 rounded-full bg-surface border border-hairline text-base font-semibold text-ink inline-flex items-center group-hover:bg-primary group-hover:text-on-primary group-hover:border-primary">
                  Book now
                </span>
              </span>
              <span className="block mt-7 text-lg font-medium text-ink leading-snug">{item.label}</span>
              <span className="block mt-0.5 text-base text-ink-secondary leading-snug">{item.detail}</span>
            </button>
            </Tilt3D>
          </li>
        ))}
      </ul>

      <button
        type="button"
        onClick={() => onBook(row.category, row.general)}
        className="lg:hidden mt-6 w-full h-12 rounded-lg border border-hairline text-base font-medium text-ink cursor-pointer"
      >
        Something else
      </button>
    </div>
  );
};

export const Services: React.FC<ServicesProps> = ({ onSelectService }) => {
  const open = useServices().filter((s) => s.is_active);
  const added = open.filter((s) => !ROWS.some((row) => row.category === s.name));
  const comingSoon = COMING_SOON_SERVICES.filter((svc) => !open.some((s) => servicePicture(s.name) === svc.tile));

  return (
    <section id="services" className="py-14 md:py-20 bg-surface">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-16 md:space-y-24">
        {ROWS.filter((row) => open.some((s) => s.name === row.category)).map((row) => (
          <RepairRow key={row.id} row={row} onBook={onSelectService} />
        ))}

        {added.length > 0 && (
          <div>
            <h2 className="text-[28px] md:text-4xl font-semibold text-ink leading-tight mb-6">More we can fix</h2>
            <ul className="border-t border-hairline">
              {added.map((s) => (
                <li key={s.name} className="flex items-center gap-4 py-5 border-b border-hairline">
                  {servicePicture(s.name) && (
                    <img src={servicePicture(s.name)} alt={s.name} width={480} height={480} loading="lazy" className="w-16 h-16 rounded-xl object-cover shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <h3 className="text-xl font-medium text-ink leading-snug break-words">{s.name}</h3>
                    {s.description && <p className="mt-0.5 text-base text-ink-secondary leading-snug">{s.description}</p>}
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectService(s.name, generalProblem(s.name))}
                    aria-label={`Book now: ${s.name}`}
                    className="h-11 px-5 rounded-full bg-primary text-on-primary text-base font-semibold hover:bg-primary-hover shrink-0 cursor-pointer"
                  >
                    Book now
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {comingSoon.length > 0 && <div>
          <h2 className="text-[28px] md:text-4xl font-semibold text-ink leading-tight mb-6 md:mb-8">Coming soon</h2>
          <ul className="grid sm:grid-cols-2 gap-4 md:gap-6">
            {comingSoon.map((svc) => (
              <li key={svc.key}>
                <Tilt3D maxTilt={9}>
                <div className="relative rounded-3xl overflow-hidden bg-[#1D1D1F]">
                <img
                  src={svc.image}
                  alt={svc.imageAlt}
                  width={1152}
                  height={864}
                  loading="lazy"
                  className="w-full h-64 md:h-96 object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 pt-24 p-5 md:p-7 bg-gradient-to-t from-black/75 to-transparent text-white">
                  <ComingSoonBadge className="mb-2.5" />
                  <h3 className="text-2xl md:text-3xl font-semibold leading-tight">{svc.title}</h3>
                  <p className="mt-1 text-base text-white/85">{svc.detail}</p>
                </div>
                </div>
                </Tilt3D>
              </li>
            ))}
          </ul>
        </div>}
      </div>
    </section>
  );
};
