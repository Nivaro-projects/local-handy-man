import { REPAIRS } from '../components/Services';
import { CartItem } from '../lib/cart';
import { ServiceCategory } from '../types';
import { generalProblem, servicePicture } from './serviceCatalog';

/** There is no price list: the technician checks the fault first. */
export const PRICE_LABEL = 'Price after checking';

export const TRADES = [
  { slug: 'electrician', category: 'Electrical Repairs', name: 'Electrician' },
  { slug: 'plumber', category: 'Plumbing Repairs', name: 'Plumber' },
] as const;
export type Trade = (typeof TRADES)[number];

export const tradeName = (category: ServiceCategory): string =>
  TRADES.find((t) => t.category === category)?.name ?? category;

export interface RepairOption {
  id: string;
  name: string;
  detail: string;
}

interface RepairDetails {
  nav: string;
  /** On the phone pills, where the full name is too long. */
  shortNav?: string;
  scope: string;
  check: string;
  options?: RepairOption[];
  note?: string;
}

/** The same eight repairs as REPAIRS, described further, in the order the service pages list them. Never add work here that the technicians do not do. */
const DETAILS: Record<string, RepairDetails> = {
  switch: {
    nav: 'Switch and socket',
    scope: 'Loose, sparking or dead. We check the switch, socket and the wire behind it.',
    check: 'The technician checks the switch, socket and wiring at your home',
    options: [
      { id: 'regular', name: 'Regular', detail: 'Light, fan and phone charger points' },
      { id: 'power', name: 'Power / heavy duty', detail: 'AC, geyser, fridge and motor points' },
    ],
  },
  fan: {
    nav: 'Fan',
    scope: 'Slow, noisy or stopped. Regulator, capacitor and wiring checked.',
    check: 'The technician checks the fan, regulator and wiring at your home',
  },
  light: {
    nav: 'Light',
    scope: 'Flickering or dead light, or a new fitting.',
    check: 'The technician checks the light point and its wiring at your home',
    options: [
      { id: 'repair', name: 'Light not working', detail: 'Flickering, dim or dead' },
      { id: 'new', name: 'New light fitting', detail: 'Put up a new light at a point' },
    ],
  },
  mcb: {
    nav: 'Wiring and MCB',
    shortNav: 'Wiring',
    scope: 'Power trips, or part of the house is dead.',
    check: 'The technician checks the board and finds which line has the fault',
    note: 'If you smell burning, switch off the main supply and keep away from the board.',
  },
  tap: {
    nav: 'Tap and mixer',
    scope: 'Dripping, stiff or broken taps and mixers.',
    check: 'The technician checks the tap and its connection at your home',
  },
  leak: {
    nav: 'Pipe leak',
    scope: 'Water coming from a joint, wall or ceiling.',
    check: 'The technician looks for where the water is coming from',
    note: 'If water is running, close the main valve until the technician comes.',
  },
  drain: {
    nav: 'Blocked drain',
    scope: 'A blocked basin, sink or bathroom floor.',
    check: 'The technician checks where the drain is blocked',
  },
  tank: {
    nav: 'Water tank',
    scope: 'Overflow, float valve or pipe connection.',
    check: 'The technician checks the tank, float valve and pipes at your home',
  },
};

export type Repair = RepairDetails & { key: string; label: string; category: ServiceCategory; image: string };

const ORDER = Object.keys(DETAILS);

export const repairsOf = (category: ServiceCategory): Repair[] =>
  REPAIRS.filter((r) => r.category === category)
    .sort((a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key))
    .map((r) => ({
    ...DETAILS[r.key],
    key: r.key,
    label: r.label,
    category: r.category,
    image: r.image,
  }));

/** New fittings from "Home installations". Each opens as a popup on its service page. */
export const FITTINGS: Repair[] = [
  {
    key: 'fan-fitting',
    label: 'Fan fitting',
    category: 'Electrical Repairs',
    image: '/images/repairs/fan.webp',
    nav: 'Fan fitting',
    scope: 'Put up a new ceiling fan at a point',
    check: 'The technician checks the fan point and its wiring at your home',
  },
  {
    key: 'tap-fitting',
    label: 'Tap fitting',
    category: 'Plumbing Repairs',
    image: '/images/repairs/tap.webp',
    nav: 'Tap fitting',
    scope: 'Put in a new tap or mixer at a point',
    check: 'The technician checks the tap point and its pipe at your home',
  },
];

/** The small line under a service in the cart. */
export function lineNote(item: CartItem): string {
  if (item.variantName) return item.variantName;
  if (FITTINGS.some((f) => f.key === item.serviceId)) return 'New fitting';
  return DETAILS[item.serviceId] ? 'Repair' : item.priceLabel;
}

type NewItem = Omit<CartItem, 'quantity'>;

const line = (category: ServiceCategory, serviceId: string, name: string): NewItem => ({
  serviceId,
  categoryId: category,
  categoryName: tradeName(category),
  categoryThumbnail: servicePicture(category) ?? '',
  name,
  priceLabel: PRICE_LABEL,
});

export const repairItem = (repair: Repair, option?: RepairOption): NewItem => ({
  ...line(repair.category, repair.key, repair.label),
  ...(option ? { variantId: option.id, variantName: option.name } : {}),
});

/** For links such as /book?category=electrical&problem=..., which other sites and AI agents already use. */
export function requestedItem(category: ServiceCategory, problem: string): NewItem {
  const known = REPAIRS.find((r) => r.category === category && r.problem === problem);
  if (known) return line(category, known.key, known.label);
  const name = problem || generalProblem(category);
  return line(category, `other:${name.toLowerCase()}`.slice(0, 200), name);
}
