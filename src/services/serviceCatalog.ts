import { useSyncExternalStore } from 'react';
import { isSupabaseConfigured, supabase } from './supabase';

export interface Service {
  name: string;
  description: string | null;
  is_active: boolean;
  sort_order: number;
}

/** Shown until the list arrives, and if it cannot be loaded. The same two rows the database starts with. */
const FIRST: Service[] = [
  { name: 'Electrical Repairs', description: 'Switches, fans, lights, MCBs and wiring', is_active: true, sort_order: 10 },
  { name: 'Plumbing Repairs', description: 'Taps, pipes, leaks and drains', is_active: true, sort_order: 20 },
];

let services = FIRST;
let asked: Promise<void> | null = null;
const listeners = new Set<() => void>();

/** Signed-out people and customers receive active services only. Admins receive all of them. */
export async function loadServices(): Promise<void> {
  if (!isSupabaseConfigured()) return;
  const { data, error } = await supabase
    .from('services')
    .select('name, description, is_active, sort_order')
    .order('sort_order')
    .order('name');
  if (error) throw new Error('We could not load the services.');
  services = data as Service[];
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  asked ??= loadServices().catch((err) => {
    asked = null;
    console.warn(err.message);
  });
  return () => listeners.delete(listener);
}

export const isOpenService = (name: string) => services.some((s) => s.is_active && s.name === name);

/** What the booking says until the customer picks something more exact. */
export const generalProblem = (name: string) => name.replace(/ repairs?$/i, ' problem');

const PICTURES: [RegExp, string][] = [
  [/electric/i, '/images/home/tile-electrical.webp'],
  [/plumb/i, '/images/home/tile-plumbing.webp'],
  [/\bac\b|air condition/i, '/images/home/tile-ac.webp'],
  [/carpent/i, '/images/home/tile-carpentry.webp'],
];
/** We only have pictures for some kinds of work. The rest show their name alone. */
export const servicePicture = (name: string) => PICTURES.find(([kind]) => kind.test(name))?.[1];

export const useServices = () => useSyncExternalStore(subscribe, () => services, () => services);

export async function addService(name: string, description: string): Promise<void> {
  const { error } = await supabase.from('services').insert({ name, description: description || null });
  if (error) throw new Error(error.code === '23505' ? 'This service is already on the list.' : 'The service was not saved. Try again.');
  await loadServices();
}

export async function setServiceActive(name: string, is_active: boolean): Promise<void> {
  const { data, error } = await supabase.from('services').update({ is_active }).eq('name', name).select('name');
  if (error || !data.length) throw new Error('The change was not saved. Try again.');
  await loadServices();
}
