// Unambiguous characters only (no 0/O, 1/I), so an ID read out over the phone is not misheard.
// 32 characters, so a random byte masked to 5 bits picks each one with no bias.
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

/**
 * Makes a reference such as `LH-2026-7K3QX9MD`: the prefix, the current year and
 * 8 random characters (40 bits). The old 4-digit random number had only 9,000 values,
 * so two bookings in the same year were likely to collide after about 100 bookings.
 * Matches the server's BOOKING_ID_PATTERN (`^[A-Z0-9][A-Z0-9-]{2,63}$`).
 */
export function makeReferenceId(prefix: string, now: Date = new Date()): string {
  const bytes = new Uint8Array(8);
  globalThis.crypto.getRandomValues(bytes);
  let suffix = '';
  for (const b of bytes) suffix += ALPHABET[b & 31];
  return `${prefix}-${now.getFullYear()}-${suffix}`;
}
