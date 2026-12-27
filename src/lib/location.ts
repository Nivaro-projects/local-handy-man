export const SERVICE_CENTRE = { lat: 15.8238, lng: 80.3522 };
export const SERVICE_RADIUS_KM = 10;
export const IP_ACCURACY_M = 25000;
export const PLACE_KEY = 'nivaro_place';
export const SURVEY_KEY = 'nivaro_open_survey';

export type LocationSource = 'ip' | 'gps' | 'pin' | 'manual';
export type LocationProblem = 'blocked' | 'unavailable' | 'unsupported';

export interface Place {
  lat: number;
  lng: number;
  accuracy: number;
  label: string;
  source: LocationSource;
}

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** The edge of the accuracy circle counts, so a rough IP guess never turns a local customer away. */
export function isServed(place: Place): boolean {
  return distanceKm(place, SERVICE_CENTRE) - place.accuracy / 1000 <= SERVICE_RADIUS_KM;
}

export function readSavedPlace(): Place | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(PLACE_KEY) || 'null') as Place | null;
    if (!saved || !Number.isFinite(saved.lat) || !Number.isFinite(saved.lng)) return null;
    return saved;
  } catch {
    return null;
  }
}

export function savePlace(place: Place | null): void {
  try {
    if (place) sessionStorage.setItem(PLACE_KEY, JSON.stringify(place));
    else sessionStorage.removeItem(PLACE_KEY);
  } catch {
    // Private windows can refuse storage.
  }
}

export function surveyDone(): boolean {
  try {
    return sessionStorage.getItem(SURVEY_KEY) === 'done';
  } catch {
    return false;
  }
}

export function markSurveyDone(): void {
  try {
    sessionStorage.setItem(SURVEY_KEY, 'done');
  } catch {
    // ignore
  }
}

export async function fetchApproxPlace(): Promise<Place | null> {
  try {
    const res = await fetch('/api/location/approx', { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const data = (await res.json()) as { place?: Place | null };
    const place = data.place;
    if (!place || !Number.isFinite(place.lat) || !Number.isFinite(place.lng)) return null;
    return {
      lat: place.lat,
      lng: place.lng,
      accuracy: Number.isFinite(place.accuracy) ? place.accuracy : IP_ACCURACY_M,
      label: place.label || '',
      source: 'ip',
    };
  } catch {
    return null;
  }
}

export async function reverseGeocode(lat: number, lng: number): Promise<string> {
  try {
    const query = new URLSearchParams({ lat: String(lat), lng: String(lng) });
    const res = await fetch(`/api/location/reverse?${query}`, { headers: { Accept: 'application/json' } });
    if (res.ok) {
      const data = (await res.json()) as { label?: string | null };
      if (data.label) return data.label;
    }
  } catch {
    // Vite without the BFF still needs a readable pin label.
  }

  try {
    // shortcut: public Nominatim (1 req/s, no SLA), used only when the BFF is unavailable
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=en&lat=${lat}&lon=${lng}`
    );
    if (!res.ok) return '';
    const data = (await res.json()) as { display_name?: string };
    return data.display_name || '';
  } catch {
    return '';
  }
}

export function detectGps(): Promise<Place> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(Object.assign(new Error('unsupported'), { problem: 'unsupported' as LocationProblem }));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy || 50,
          label: '',
          source: 'gps',
        });
      },
      (err) => {
        const problem: LocationProblem = err.code === err.PERMISSION_DENIED ? 'blocked' : 'unavailable';
        reject(Object.assign(new Error(problem), { problem }));
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 }
    );
  });
}

export const locationMessage: Record<LocationProblem, string> = {
  blocked: 'Location is turned off for this site. Allow it in your browser, or set the pin on the map.',
  unavailable: 'We could not find a precise location. You can still drag the pin or type your address.',
  unsupported: 'This browser cannot share a precise location. Drag the pin or type your address.',
};
