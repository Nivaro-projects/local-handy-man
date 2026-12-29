import { useEffect, useState } from 'react';
import { ServiceCategory } from '../types';
import { supabase } from './supabase';

/**
 * Whether an approved technician for this work is on duty now. These are the people who are
 * shown a new job, so with none of them nobody would see an "as soon as possible" request.
 * A failed check counts as no: we do not promise what we could not confirm.
 */
export async function isSomeoneOnDuty(category: ServiceCategory): Promise<boolean> {
  const { data, error } = await supabase
    .from('technician_public_profiles')
    .select('id')
    .eq('service_category', category)
    .eq('status', 'Approved')
    .eq('availability', 'Available')
    .limit(1);
  if (error) {
    console.warn('Could not check who is on duty:', error.message);
    return false;
  }
  return data.length > 0;
}

/** The services in the cart that nobody is on duty for. null until the answers have arrived. */
export function useOffDuty(categories: ServiceCategory[]): [ServiceCategory[] | null, (offDuty: ServiceCategory[]) => void] {
  const key = categories.join('|');
  const [known, setKnown] = useState<{ key: string; offDuty: ServiceCategory[] } | null>(null);
  useEffect(() => {
    if (!key) return;
    let left = false;
    void whoIsOffDuty(key.split('|')).then((offDuty) => {
      if (!left) setKnown({ key, offDuty });
    });
    return () => {
      left = true;
    };
  }, [key]);
  return [known && known.key === key ? known.offDuty : null, (offDuty) => setKnown({ key, offDuty })];
}

export async function whoIsOffDuty(categories: ServiceCategory[]): Promise<ServiceCategory[]> {
  const onDuty = await Promise.all(categories.map(isSomeoneOnDuty));
  return categories.filter((_, i) => !onDuty[i]);
}
