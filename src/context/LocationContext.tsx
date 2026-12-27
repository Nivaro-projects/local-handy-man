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
  const [place, setPlace] = useState<Place | null>(() => (typeof window === 'undefined' ? null : readSavedPlace()));
  const [detecting, setDetecting] = useState(false);
  const [settled, setSettled] = useState(false);
  const [problem, setProblem] = useState<LocationProblem | null>(null);
  const started = useRef(false);
  const gpsWon = useRef(false);

  const apply = useCallback((next: Place) => {
    setPlace(next);
    savePlace(next);
  }, []);

  const detect = useCallback(async (): Promise<Place | null> => {
    setDetecting(true);
    setProblem(null);
    try {
      const gps = await withLabel(await detectGps());
      gpsWon.current = true;
      apply(gps);
      return gps;
    } catch (err) {
      const nextProblem = (err as { problem?: LocationProblem }).problem ?? 'unavailable';
      setProblem(nextProblem);
      return null;
    } finally {
      setDetecting(false);
      setSettled(true);
    }
  }, [apply]);

  const setPin = useCallback(async (lat: number, lng: number, label?: string): Promise<Place> => {
    const next = await withLabel({
      lat,
      lng,
      accuracy: 25,
      label: label || '',
      source: 'pin',
    });
    apply(next);
    return next;
  }, [apply]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const run = async () => {
      setDetecting(true);
      const approxPromise = fetchApproxPlace().then(async (approx) => {
        if (!approx || gpsWon.current) return;
        apply(await withLabel(approx));
      });

      const gpsPromise = detectGps()
        .then(async (gps) => {
          gpsWon.current = true;
          apply(await withLabel(gps));
        })
        .catch((err: { problem?: LocationProblem }) => {
          setProblem(err.problem ?? 'unavailable');
        });

      await Promise.allSettled([approxPromise, gpsPromise]);
      setDetecting(false);
      setSettled(true);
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
