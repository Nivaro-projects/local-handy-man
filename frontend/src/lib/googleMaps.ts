/**
 * Google Maps loads only when this key is set for the build. A browser key is public by design: what protects it is
 * its restriction to www.thenivaro.in, to two APIs, and a daily limit, all set in Google Cloud.
 * Without the key the site keeps the OpenStreetMap map. The two are never mixed, because Google's terms forbid it.
 */
const KEY = (import.meta.env.VITE_GOOGLE_MAPS_KEY || '').trim();
export const usesGoogle = KEY !== '';

declare global {
  interface Window {
    gm_authFailure?: () => void;
    nivaroMapsReady?: () => void;
  }
}

let refused = false;
const refusals = new Set<() => void>();

/** Google reports a wrong key, a wrong address or missing billing only after the script has loaded. */
export function onGoogleRefused(run: () => void): () => void {
  if (refused) run();
  refusals.add(run);
  return () => {
    refusals.delete(run);
  };
}

const LOAD_MS = 10000;
let loading: Promise<void> | null = null;

export function loadGoogle(): Promise<void> {
  if (refused) return Promise.reject(new Error('Google Maps refused the key'));
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    const fail = () => {
      window.clearTimeout(timer);
      script.remove();
      loading = null;
      reject(new Error('Google Maps did not load'));
    };
    const timer = window.setTimeout(fail, LOAD_MS);
    window.nivaroMapsReady = () => {
      window.clearTimeout(timer);
      resolve();
    };
    window.gm_authFailure = () => {
      refused = true;
      refusals.forEach((run) => run());
    };
    const query = new URLSearchParams({
      key: KEY,
      v: 'quarterly',
      loading: 'async',
      callback: 'nivaroMapsReady',
      language: 'en',
      region: 'IN',
      auth_referrer_policy: 'origin',
    });
    script.src = `https://maps.googleapis.com/maps/api/js?${query}`;
    script.async = true;
    script.onerror = fail;
    document.head.append(script);
  });
  return loading;
}

/** Smallest area first. Street names and plus codes are left out: a wrong street is worse than none. */
const AREAS = ['neighborhood', 'sublocality_level_2', 'sublocality_level_1', 'sublocality'];

interface Named {
  address_components: { long_name: string; types: string[] }[];
}

export function areaFrom(results: Named[]): string {
  const find = (types: string[]) => {
    for (const type of types) {
      for (const result of results) {
        const part = result.address_components.find((component) => component.types.includes(type));
        if (part) return part.long_name;
      }
    }
    return undefined;
  };
  return [...new Set([find(AREAS), find(['locality'])].filter(Boolean))].join(', ');
}

export async function googleArea(lat: number, lng: number): Promise<string> {
  await loadGoogle();
  const { Geocoder } = (await google.maps.importLibrary('geocoding')) as google.maps.GeocodingLibrary;
  const { results } = await new Geocoder().geocode({ location: { lat, lng } });
  return areaFrom(results);
}
