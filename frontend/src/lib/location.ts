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

/** Names the area. Only a rounded position (about 100 m) is sent, with nothing about the customer. */
async function nameOf(lat: number, lng: number): Promise<string> {
  const fallback = distanceKm({ lat, lng }, SERVICE_CENTRE) <= SERVICE_RADIUS_KM ? 'Chirala' : 'Your location';
  const abort = new AbortController();
  const timer = window.setTimeout(() => abort.abort(), 4000);
  try {
    const query = new URLSearchParams({
      latitude: lat.toFixed(3),
      longitude: lng.toFixed(3),
      localityLanguage: 'en',
    });
    const res = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?${query}`, {
      signal: abort.signal,
      referrerPolicy: 'origin',
    });
    if (!res.ok) return fallback;
    const data = (await res.json()) as { locality?: string; city?: string };
    return (data.locality || data.city || fallback).slice(0, 60);
  } catch {
    return fallback;
  } finally {
    window.clearTimeout(timer);
  }
}

const position = (): Promise<GeolocationPosition> =>
  new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new LocationError('unsupported'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      resolve,
      (err) => reject(new LocationError(err.code === err.PERMISSION_DENIED ? 'blocked' : 'unavailable')),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 }
    );
  });

/** Asks the browser where the customer is. The browser shows its own permission question first. */
export async function detectPlace(): Promise<Place> {
  const { coords } = await position();
  const { latitude: lat, longitude: lng, accuracy } = coords;
  const place = { lat, lng, accuracy, label: await nameOf(lat, lng) };
  save(place);
  return place;
}

export const locationMessage: Record<LocationProblem, string> = {
  blocked: 'Location is turned off for this site. Allow it in your browser settings, or type your address below.',
  unavailable: 'We could not find your location. Try again, or type your address below.',
  unsupported: 'This browser cannot share your location. Type your address below.',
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
