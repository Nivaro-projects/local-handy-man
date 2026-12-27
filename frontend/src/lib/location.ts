import { useEffect, useState } from 'react';

/** Centre of Chirala town. Bookings are accepted inside this circle. */
export const SERVICE_CENTRE = { lat: 15.8238, lng: 80.3522 };
export const SERVICE_RADIUS_KM = 10;
/** Laptops often guess from the internet connection. Past this, a pin can't bring anyone to the door. */
export const PRECISE_METRES = 200;

export interface Place {
  lat: number;
  lng: number;
  /** Radius in metres that the browser is confident about. */
  accuracy: number;
  /** Area name, for people to read. */
  label: string;
  /** The customer put the pin there on the map. */
  chosen?: boolean;
}

export type LocationProblem = 'blocked' | 'unavailable' | 'unsupported';

export class LocationError extends Error {
  constructor(public readonly problem: LocationProblem) {
    super(problem);
  }
}

const KEY = 'nivaro_place';
const listeners = new Set<(place: Place | null) => void>();

function read(): Place | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) || 'null');
    return saved && Number.isFinite(saved.lat) && Number.isFinite(saved.lng) ? (saved as Place) : null;
  } catch {
    return null;
  }
}

let current: Place | null = typeof window === 'undefined' ? null : read();

function save(place: Place | null): void {
  current = place;
  try {
    if (place) sessionStorage.setItem(KEY, JSON.stringify(place));
    else sessionStorage.removeItem(KEY);
  } catch {
    // Private windows can refuse storage; the place then lasts until the page closes.
  }
  listeners.forEach((listener) => listener(place));
}

export const clearPlace = (): void => save(null);

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export const isPrecise = (place: Place): boolean => place.accuracy <= PRECISE_METRES;

/** The edge of the accuracy circle counts, so a rough guess never turns a local customer away. */
export const isServed = (place: Place): boolean =>
  distanceKm(place, SERVICE_CENTRE) - place.accuracy / 1000 <= SERVICE_RADIUS_KM;

export const mapsLink = (place: { lat: number; lng: number }): string =>
  `https://www.google.com/maps?q=${place.lat.toFixed(6)},${place.lng.toFixed(6)}`;

/**
 * Names the area. Only a rounded position (about 100 m) is sent, with nothing about the customer.
 * shortcut: OpenStreetMap's free server allows one request a second for the whole site, move to a paid one when busy.
 */
async function nameOf(lat: number, lng: number): Promise<string> {
  const fallback = distanceKm({ lat, lng }, SERVICE_CENTRE) <= SERVICE_RADIUS_KM ? 'Chirala' : 'Your location';
  const abort = new AbortController();
  const timer = window.setTimeout(() => abort.abort(), 4000);
  try {
    const query = new URLSearchParams({
      lat: lat.toFixed(3),
      lon: lng.toFixed(3),
      format: 'jsonv2',
      zoom: '16',
      'accept-language': 'en',
    });
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?${query}`, {
      signal: abort.signal,
      referrerPolicy: 'origin',
    });
    if (!res.ok) return fallback;
    const { address = {} } = (await res.json()) as { address?: Record<string, string> };
    const area = address.neighbourhood || address.suburb || address.village || address.hamlet;
    const town = address.town || address.city;
    return [...new Set([area, town].filter(Boolean))].join(', ').slice(0, 60) || fallback;
  } catch {
    return fallback;
  } finally {
    window.clearTimeout(timer);
  }
}

/** Some browsers show the question as a small icon, and an unanswered question never comes back. */
const ANSWER_MS = 25000;

const position = (): Promise<GeolocationPosition> =>
  new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new LocationError('unsupported'));
      return;
    }
    window.setTimeout(() => reject(new LocationError('unavailable')), ANSWER_MS);
    navigator.geolocation.getCurrentPosition(
      resolve,
      (err) => reject(new LocationError(err.code === err.PERMISSION_DENIED ? 'blocked' : 'unavailable')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 }
    );
  });

/** Asks the browser where the customer is. The browser shows its own permission question first. */
export async function detectPlace(): Promise<Place> {
  const before = current;
  const { coords } = await position();
  const { latitude: lat, longitude: lng, accuracy } = coords;
  const place = { lat, lng, accuracy, label: await nameOf(lat, lng) };
  // A pin placed on the map while this was running is newer.
  if (current?.chosen && (current.lat !== before?.lat || current.lng !== before?.lng)) return current;
  save(place);
  return place;
}

/** Closer than this the map shows single streets, so a pin means something. */
export const PIN_ZOOM = 16;

/** Saves a pin the customer put on the map. */
export async function choosePlace(lat: number, lng: number): Promise<void> {
  const pin = { lat, lng, accuracy: 0, label: 'Chirala', chosen: true };
  save(pin);
  // Named only once the pin rests, so dragging does not send a request for every stop.
  await new Promise((resolve) => window.setTimeout(resolve, 1000));
  if (current !== pin) return;
  const label = await nameOf(lat, lng);
  if (current === pin) save({ ...pin, label });
}

/** What the technician reads once the job is theirs. AddressText turns the link into a button. */
export const pinAddress = (place: Place, landmark: string): string =>
  [
    landmark.trim(),
    `${place.chosen ? 'Pin placed on the map by the customer' : `Location pin, accurate to ${Math.round(place.accuracy)} m`}: ${mapsLink(place)}`,
  ]
    .filter(Boolean)
    .join('. ');

export const locationMessage: Record<LocationProblem, string> = {
  blocked: 'Location is turned off for this site. Allow it in your browser settings and try again, or put the pin on your home below.',
  unavailable: 'We could not find your location. Try again, or put the pin on your home below.',
  unsupported: 'This browser cannot share your location. Put the pin on your home below.',
};

export function usePlace() {
  const [place, setPlace] = useState<Place | null>(current);
  const [detecting, setDetecting] = useState(false);
  const [problem, setProblem] = useState<LocationProblem | null>(null);

  useEffect(() => {
    listeners.add(setPlace);
    setPlace(current);
    return () => {
      listeners.delete(setPlace);
    };
  }, []);

  const detect = async (): Promise<Place | null> => {
    setDetecting(true);
    setProblem(null);
    try {
      return await detectPlace();
    } catch (err) {
      setProblem(err instanceof LocationError ? err.problem : 'unavailable');
      return null;
    } finally {
      setDetecting(false);
    }
  };

  return { place, detecting, problem, detect };
}
