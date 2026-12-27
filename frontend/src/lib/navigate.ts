import { ServiceCategory } from '../types';

/** Client-side navigation for components outside App's own handlers. */
export function navigateTo(url: string) {
  window.history.pushState({}, '', url);
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo({ top: 0, behavior: 'instant' });
}

/** Opens the booking form, with the repair already filled in when one is given. */
export function goToBooking(category?: ServiceCategory, problem?: string) {
  const params = new URLSearchParams();
  if (category) params.set('category', category);
  if (problem) params.set('problem', problem);
  const query = params.toString();
  navigateTo(`/book${query ? `?${query}` : ''}`);
}
