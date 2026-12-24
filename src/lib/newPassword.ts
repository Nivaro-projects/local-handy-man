/** Rules for a NEW password only. Never use this on a log in form: old passwords must keep working. */
export const NEW_PASSWORD_MIN = 8;

/** What is still missing, in plain words, or null when the password is allowed. */
export function newPasswordProblem(value: string): string | null {
  const missing = NEW_PASSWORD_MIN - value.trim().length;
  if (missing > 0) return `Add ${missing} more ${missing === 1 ? 'character' : 'characters'}.`;
  if (!/\p{L}/u.test(value)) return 'Add at least one letter.';
  if (!/\d/.test(value)) return 'Add at least one number.';
  return null;
}

/** 0 to 1, for the outline that fills around the field. It only closes once the password is allowed. */
export function newPasswordProgress(value: string): number {
  if (!value) return 0;
  const length = Math.min(value.trim().length, NEW_PASSWORD_MIN) / NEW_PASSWORD_MIN;
  const kinds = (/\p{L}/u.test(value) ? 0.5 : 0) + (/\d/.test(value) ? 0.5 : 0);
  return length * 0.6 + kinds * 0.4;
}
