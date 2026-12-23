import { clearPlace } from '../lib/location';
import { bookingService } from './bookingService';
import { isSupabaseConfigured } from './supabase';
import { technicianService } from './technicianService';

/**
 * Removes personal details cached in this browser at logout, so the next person on
 * a shared phone or computer can't read them. The database is the source of truth;
 * without one (local demo) the browser copy is the only copy, so it is kept.
 */
export function clearCachedCustomerData(): void {
  clearPlace();
  if (!isSupabaseConfigured()) return;
  bookingService.clearCachedBookings();
  technicianService.resetToZero();
}
