import type { BookingRecord, TimeSlot } from '../types';

export const SOONEST: TimeSlot = 'As soon as possible';

/** Hours are Chirala time, whatever the device clock is set to. */
export const VISIT_SLOTS: { slot: TimeSlot; name: string; hours: string; startsAt: number }[] = [
  { slot: 'Morning (8:00 AM – 12:00 PM)', name: 'Morning', hours: '8 AM to 12 PM', startsAt: 8 },
  { slot: 'Afternoon (12:00 PM – 4:00 PM)', name: 'Afternoon', hours: '12 to 4 PM', startsAt: 12 },
  { slot: 'Evening (4:00 PM – 7:30 PM)', name: 'Evening', hours: '4 to 7:30 PM', startsAt: 16 },
];

const DAYS_OFFERED = 4;
const ZONE = 'Asia/Kolkata';

/** dd/mm/yyyy, the way bookings store it. */
export const visitDate = (at: Date): string => at.toLocaleDateString('en-GB', { timeZone: ZONE });

/** Days a customer can pick, each with the slots that have not begun. Today drops out once none are left. */
export function visitDays(now: Date): { date: string; name: string; slots: typeof VISIT_SLOTS }[] {
  const hour = Number(now.toLocaleString('en-GB', { timeZone: ZONE, hour: '2-digit', hourCycle: 'h23' }));
  return Array.from({ length: DAYS_OFFERED }, (_, i) => {
    const at = new Date(now.getTime() + i * 86_400_000);
    const name =
      i === 0
        ? 'Today'
        : i === 1
        ? 'Tomorrow'
        : at.toLocaleDateString('en-GB', { timeZone: ZONE, weekday: 'short', day: 'numeric', month: 'short' });
    return { date: visitDate(at), name, slots: VISIT_SLOTS.filter((s) => i > 0 || s.startsAt > hour) };
  }).filter((day) => day.slots.length > 0);
}

/** One line for people to read. Older bookings have no time, only a promise to call. */
export function visitText(date: string, slot: TimeSlot): string {
  if (slot === SOONEST) return SOONEST;
  if (slot === 'We will call you') return 'We will call to agree the time';
  return `${date}, ${slot.split(' ')[0]}`;
}

export const clockTime = (at: string): string =>
  new Date(at).toLocaleTimeString('en-US', { timeZone: ZONE, hour: 'numeric', minute: '2-digit' });

const LATE_AFTER_MIN = 15;

/** What the customer reads between "assigned" and the price. The minutes are the technician's own words. */
export function travelText(
  job: Pick<BookingRecord, 'status' | 'quoteAmount' | 'travelStartedAt' | 'travelMinutes' | 'arrivedAt' | 'assignedTechnicianName'>,
  now = Date.now()
): { title: string; detail: string } | null {
  if (job.status !== 'Accepted' || job.quoteAmount || !job.travelStartedAt) return null;
  const who = job.assignedTechnicianName?.trim().split(/\s+/)[0] || 'Your technician';
  if (job.arrivedAt) {
    return { title: `${who} has arrived`, detail: `Arrived at ${clockTime(job.arrivedAt)}. The fault is checked first, then one price comes here. Work starts only after you agree.` };
  }
  const late = now > new Date(job.travelStartedAt).getTime() + ((job.travelMinutes ?? 0) + LATE_AFTER_MIN) * 60_000;
  const left = `Left at ${clockTime(job.travelStartedAt)}`;
  return {
    title: `${who} is on the way`,
    detail: late ? `${left} and said about ${job.travelMinutes} minutes. This is taking longer, so call to check.` : `${left}. Expected in about ${job.travelMinutes} minutes.`,
  };
}
