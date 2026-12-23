/**
 * Is this address a Supabase password-reset link? Keys must match exactly:
 * a substring test also caught ?pincode=, ?promocode= and ?error=1.
 */
export function hasRecoveryParam(search: string, hash: string): boolean {
  const query = new URLSearchParams(search);
  const fragment = new URLSearchParams(hash.replace(/^#/, ''));
  return (
    query.has('code') ||
    [query, fragment].some(
      (p) => p.get('type') === 'recovery' || (p.has('error') && (p.has('error_code') || p.has('error_description')))
    )
  );
}
