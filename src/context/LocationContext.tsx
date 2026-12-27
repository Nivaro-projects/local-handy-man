import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  Place,
  LocationProblem,
  detectGps,
  fetchApproxPlace,
  isServed,
  readSavedPlace,
  reverseGeocode,
  savePlace,
} from '../lib/location';

interface LocationContextValue {
  place: Place | null;
  detecting: boolean;
  settled: boolean;
  problem: LocationProblem | null;
  served: boolean | null;
  detect: () => Promise<Place | null>;
  setPin: (lat: number, lng: number, label?: string) => Promise<Place>;
}

const LocationContext = createContext<LocationContextValue | undefined>(undefined);

async function withLabel(place: Place): Promise<Place> {
  if (place.label) return place;
  const label = await reverseGeocode(place.lat, place.lng);
  return { ...place, label: label || (isServed(place) ? 'Chirala' : 'Your location') };
}

export const LocationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const saved = typeof window === 'undefined' ? null : readSavedPlace();
  const [place, setPlace] = useState<Place | null>(saved);
  const [detecting, setDetecting] = useState(false);
  const [settled, setSettled] = useState(Boolean(saved && saved.source !== 'ip'));
  const [problem, setProblem] = useState<LocationProblem | null>(null);
  const started = useRef(false);
  const gpsWon = useRef(saved?.source === 'gps');
  const pinLocked = useRef(saved?.source === 'pin' || saved?.source === 'manual');
  const seq = useRef(0);
  const alive = useRef(true);

  const apply = useCallback((next: Place) => {
    if (!alive.current) return;
    setPlace(next);
    savePlace(next);
  }, []);

  const detect = useCallback(async (): Promise<Place | null> => {
    const token = ++seq.current;
    pinLocked.current = false;
    setDetecting(true);
    setProblem(null);
    try {
      const gps = await withLabel(await detectGps());
      if (token !== seq.current) return gps;
      gpsWon.current = true;
      apply(gps);
      return gps;
    } catch (err) {
      if (token === seq.current) {
        const nextProblem = (err as { problem?: LocationProblem }).problem ?? 'unavailable';
        setProblem(nextProblem);
      }
      return null;
    } finally {
      if (token === seq.current) {
        setDetecting(false);
        setSettled(true);
      }
    }
  }, [apply]);

  const setPin = useCallback(async (lat: number, lng: number, label?: string): Promise<Place> => {
    const token = ++seq.current;
    pinLocked.current = true;
    const next = await withLabel({
      lat,
      lng,
      accuracy: 25,
      label: label || '',
      source: 'pin',
    });
    if (token !== seq.current) return next;
    apply(next);
    setDetecting(false);
    setSettled(true);
    return next;
  }, [apply]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      started.current = false;
      seq.current += 1;
    };
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const existing = readSavedPlace();
    if (existing && existing.source !== 'ip') {
      setPlace(existing);
      setSettled(true);
      return;
    }

    const run = async () => {
      const token = ++seq.current;
      setDetecting(true);

      const approxPromise = existing
        ? Promise.resolve()
        : fetchApproxPlace().then(async (approx) => {
            if (!approx || gpsWon.current || pinLocked.current) return;
            const labeled = await withLabel(approx);
            if (token !== seq.current || gpsWon.current || pinLocked.current) return;
            apply(labeled);
          });

      const gpsPromise = detectGps()
        .then(async (gps) => {
          if (pinLocked.current) return;
          gpsWon.current = true;
          const labeled = await withLabel(gps);
          if (token !== seq.current || pinLocked.current) return;
          apply(labeled);
        })
        .catch((err: { problem?: LocationProblem }) => {
          if (token === seq.current) setProblem(err.problem ?? 'unavailable');
        });

      await Promise.allSettled([approxPromise, gpsPromise]);
      if (token === seq.current) {
        setDetecting(false);
        setSettled(true);
      }
    };

    void run();
  }, [apply]);

  const value = useMemo<LocationContextValue>(
    () => ({
      place,
      detecting,
      settled,
      problem,
      served: place ? isServed(place) : null,
      detect,
      setPin,
    }),
    [place, detecting, settled, problem, detect, setPin]
  );

  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>;
};

export function useLocation(): LocationContextValue {
  const ctx = useContext(LocationContext);
  if (!ctx) {
    throw new Error('useLocation must be used within LocationProvider');
  }
  return ctx;
}
