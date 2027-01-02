import { useEffect, useState } from 'react';
import { googleArea, loadGoogle, usesGoogle } from './googleMaps';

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

export type LocationProblem = 'blocked' | 'off' | 'unavailable' | 'unsupported';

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

/** Past this the pin can be on the wrong street, so a house number goes with it. A pin the customer placed counts as exact. */
export const isAtDoor = (place: Place): boolean => place.accuracy <= GOOD_METRES;

/** The edge of the accuracy circle counts, so a rough guess never turns a local customer away. */
export const isServed = (place: Place): boolean =>
  distanceKm(place, SERVICE_CENTRE) - place.accuracy / 1000 <= SERVICE_RADIUS_KM;

export const mapsLink = (place: { lat: number; lng: number }): string =>
  `https://www.google.com/maps?q=${place.lat.toFixed(6)},${place.lng.toFixed(6)}`;

/**
 * The town or village, from OpenStreetMap. Only a rounded position (about 100 m) is sent, with nothing about the
 * customer. Its smaller areas are not used: it has few in Chirala and gives the nearest one, so most of the town
 * came out as Jandrapeta, which is 2 km away.
 * shortcut: the free server allows one request a second for the whole site. Google replaces it once the key is set.
 */
async function openStreetMapArea(lat: number, lng: number): Promise<string> {
  const query = new URLSearchParams({
    lat: lat.toFixed(3),
    lon: lng.toFixed(3),
    format: 'jsonv2',
    zoom: '16',
    'accept-language': 'en',
  });
  const res = await fetch(`https://nominatim.openstreetmap.org/reverse?${query}`, { referrerPolicy: 'origin' });
  if (!res.ok) return '';
  const { address = {} } = (await res.json()) as { address?: Record<string, string> };
  return address.town || address.city || address.village || '';
}

/** Names the area for people to read. The pin never depends on it, so a slow or failed answer is replaced. */
async function nameOf(lat: number, lng: number): Promise<string> {
  const fallback = distanceKm({ lat, lng }, SERVICE_CENTRE) <= SERVICE_RADIUS_KM ? 'Chirala' : 'Your location';
  try {
    // The script has its own 10 s limit to load, so the 4 s limit below is for the answer alone.
    if (usesGoogle) await loadGoogle();
    const late = new Promise<string>((resolve) => window.setTimeout(() => resolve(''), 4000));
    const name = await Promise.race([(usesGoogle ? googleArea : openStreetMapArea)(lat, lng), late]);
    return name.slice(0, 60) || fallback;
  } catch {
    return fallback;
  }
}

/** Some browsers show the question as a small icon, and an unanswered question never comes back. */
const ANSWER_MS = 40000;
/** A phone's first answer is often a rough one from the network. GPS needs a few seconds more. */
const SETTLE_MS = 10000;
const GOOD_METRES = 50;

const permission = async (): Promise<PermissionStatus | null> => {
  try {
    return await navigator.permissions.query({ name: 'geolocation' });
  } catch {
    return null;
  }
};

/** The browser gives the same answer for "blocked here" and "switched off on the phone". The cure differs. */
const refusal = async (): Promise<LocationError> => {
  const state = (await permission())?.state;
  return new LocationError(state === 'granted' || state === 'prompt' ? 'off' : 'blocked');
};

/** Keeps the best fix for a few seconds. With no GPS indoors, asks once more for the network position. */
const position = (): Promise<GeolocationPosition> =>
  new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new LocationError('unsupported'));
      return;
    }
    const geo = navigator.geolocation;
    let best: GeolocationPosition | null = null;
    let settle: number | undefined;
    let watch: number | undefined;
    let over = false;
    const stop = () => {
      over = true;
      window.clearTimeout(settle);
      window.clearTimeout(unanswered);
      if (watch !== undefined) geo.clearWatch(watch);
    };
    const finish = (error?: LocationError | Promise<LocationError>) => {
      if (over) return;
      stop();
      if (best) resolve(best);
      else void Promise.resolve(error ?? new LocationError('unavailable')).then(reject);
    };
    const failed = (err: GeolocationPositionError, last: () => void) =>
      err.code === err.PERMISSION_DENIED ? finish(refusal()) : last();
    const unanswered = window.setTimeout(() => finish(), ANSWER_MS);
    let retried = false;
    watch = geo.watchPosition(
      (fix) => {
        if (over) return;
        if (!best || fix.coords.accuracy < best.coords.accuracy) best = fix;
        if (best.coords.accuracy <= GOOD_METRES) finish();
        else settle ??= window.setTimeout(() => finish(), SETTLE_MS);
      },
      (err) =>
        failed(err, () => {
          if (over || retried) return;
          if (best) {
            finish();
            return;
          }
          retried = true;
          geo.getCurrentPosition(
            (fix) => {
              if (!best) best = fix;
              finish();
            },
            (again) => failed(again, () => finish()),
            { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
          );
        }),
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 10000 }
    );
    // An answer that came at once has already stopped everything except this.
    if (over) geo.clearWatch(watch);
  });

/** Runs when the customer allows location late, or in the settings, so they need not press anything. */
export function onLocationAllowed(run: () => void): () => void {
  let status: PermissionStatus | null = null;
  let gone = false;
  const changed = () => {
    if (status?.state === 'granted' && !(current && isPrecise(current))) run();
  };
  void permission().then((found) => {
    if (gone || !found) return;
    status = found;
    status.addEventListener?.('change', changed);
  });
  return () => {
    gone = true;
    status?.removeEventListener?.('change', changed);
  };
}

async function findPlace(): Promise<Place> {
  const before = current;
  const { coords } = await position();
  const { latitude: lat, longitude: lng, accuracy } = coords;
  const place = { lat, lng, accuracy, label: await nameOf(lat, lng) };
  // A rough position can be in the next area, so only the town is sure.
  if (!isPrecise(place)) place.label = place.label.split(', ').pop()!;
  // A pin placed on the map while this was running is newer.
  if (current?.chosen && (current.lat !== before?.lat || current.lng !== before?.lng)) return current;
  save(place);
  return place;
}

let running: Promise<Place> | null = null;

/** Asks the browser where the customer is. The browser shows its own permission question first. */
export function detectPlace(): Promise<Place> {
  running ??= findPlace().finally(() => {
    running = null;
  });
  return running;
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
  blocked:
    'Location is blocked for this site. Tap the icon beside the web address, open Permissions or Website Settings, and allow Location.',
  off: 'Turn on Location in your phone settings. Then try again and tap Allow.',
  unavailable: 'Your phone did not give a location. Check that Location is on, then try again.',
  unsupported: 'This browser cannot share your location. Open this page in Chrome or Safari.',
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
