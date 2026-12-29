/** The cart, kept in this browser. No React here, so frontend/tests/cart.test.mjs can run it. */
export interface CartItem {
  serviceId: string;
  /** The service name in the database, which a booking is made for. */
  categoryId: string;
  categoryName: string;
  categoryThumbnail: string;
  name: string;
  variantId?: string;
  variantName?: string;
  quantity: number;
  priceLabel: string;
}

export interface CartGroup {
  categoryId: string;
  categoryName: string;
  categoryThumbnail: string;
  items: CartItem[];
  count: number;
}

export const CART_KEY = 'nivaro_cart';
export const MAX_QUANTITY = 9;
const MAX_LINES = 20;

export const itemKey = (item: Pick<CartItem, 'categoryId' | 'serviceId' | 'variantId'>) =>
  [item.categoryId, item.serviceId, item.variantId ?? ''].join('|');

const clamp = (n: number) => Math.min(MAX_QUANTITY, Math.max(0, Math.floor(n)));

export function add(items: CartItem[], item: Omit<CartItem, 'quantity'>): CartItem[] {
  const key = itemKey(item);
  if (items.some((i) => itemKey(i) === key)) return change(items, key, 1);
  return items.length < MAX_LINES ? [...items, { ...item, quantity: 1 }] : items;
}

/** A line that reaches zero leaves the cart. */
export const change = (items: CartItem[], key: string, by: number): CartItem[] =>
  items
    .map((i) => (itemKey(i) === key ? { ...i, quantity: clamp(i.quantity + by) } : i))
    .filter((i) => i.quantity > 0);

export const count = (items: CartItem[]): number => items.reduce((sum, i) => sum + i.quantity, 0);

export function group(items: CartItem[]): CartGroup[] {
  const groups = new Map<string, CartGroup>();
  for (const item of items) {
    const { categoryId, categoryName, categoryThumbnail } = item;
    const g = groups.get(categoryId) ?? { categoryId, categoryName, categoryThumbnail, items: [], count: 0 };
    g.items.push(item);
    g.count += item.quantity;
    groups.set(categoryId, g);
  }
  return [...groups.values()];
}

/** Saved text can be old or edited by hand, so every line is checked before it is used. */
export function parse(saved: string | null): CartItem[] {
  try {
    const list: unknown = JSON.parse(saved || '[]');
    if (!Array.isArray(list)) return [];
    const text = (v: unknown) => typeof v === 'string' && v.length > 0 && v.length <= 200;
    return list
      .filter(
        (i): i is CartItem =>
          !!i &&
          [i.serviceId, i.categoryId, i.categoryName, i.name, i.priceLabel].every(text) &&
          typeof i.categoryThumbnail === 'string' &&
          (i.variantId === undefined || (text(i.variantId) && text(i.variantName))) &&
          Number.isInteger(i.quantity) &&
          i.quantity > 0
      )
      .slice(0, MAX_LINES)
      .map((i) => ({ ...i, quantity: clamp(i.quantity) }));
  } catch {
    return [];
  }
}

/** What the technician reads: "2 × Switches and sockets (Power / heavy duty), 1 × Ceiling fan". */
export const describe = (items: CartItem[]): string =>
  items.map((i) => `${i.quantity} × ${i.name}${i.variantName ? ` (${i.variantName})` : ''}`).join(', ');

export const servicesText = (n: number) => `${n} ${n === 1 ? 'service' : 'services'}`;
