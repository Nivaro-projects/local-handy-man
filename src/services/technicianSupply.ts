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

/** null until a service is chosen and the answer has arrived. */
export function useSomeoneOnDuty(category: ServiceCategory | undefined): [boolean | null, (onDuty: boolean) => void] {
  const [known, setKnown] = useState<{ category: ServiceCategory; onDuty: boolean } | null>(null);
  useEffect(() => {
    if (!category) return;
    let left = false;
    void isSomeoneOnDuty(category).then((onDuty) => {
      if (!left) setKnown({ category, onDuty });
    });
    return () => {
      left = true;
    };
  }, [category]);
  return [
    known && known.category === category ? known.onDuty : null,
    (onDuty) => category && setKnown({ category, onDuty }),
  ];
}
