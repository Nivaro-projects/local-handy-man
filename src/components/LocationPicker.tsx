import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { SERVICE_CENTRE, SERVICE_RADIUS_KM, isServed } from '../lib/location';
import { useLocation } from '../context/LocationContext';

const DEFAULT_CENTER: L.LatLngExpression = [SERVICE_CENTRE.lat, SERVICE_CENTRE.lng];

const pin = L.divIcon({
  className: '',
  html: '<svg width="32" height="44" viewBox="0 0 24 24" fill="#0071E3" stroke="#0071E3" stroke-width="1.5" aria-hidden="true"><path d="M12 22s7-6.1 7-12a7 7 0 1 0-14 0c0 5.9 7 12 7 12Z"/><circle cx="12" cy="10" r="2.5" fill="#fff" stroke="none"/></svg>',
  iconSize: [32, 44],
  iconAnchor: [16, 44],
});

interface LocationPickerProps {
  onPick: (address: string) => void;
}

export const LocationPicker: React.FC<LocationPickerProps> = ({ onPick }) => {
  const { place, detecting, detect, setPin } = useLocation();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const [status, setStatus] = useState<'idle' | 'locating' | 'error'>('idle');

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const start: L.LatLngExpression = place ? [place.lat, place.lng] : DEFAULT_CENTER;
    const map = L.map(container, { center: start, zoom: 15, scrollWheelZoom: false });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);
    const marker = L.marker(start, { draggable: true, icon: pin }).addTo(map);
    mapRef.current = map;
    markerRef.current = marker;

    const movePin = (latlng: L.LatLng) => {
      marker.setLatLng(latlng);
      setStatus('locating');
      void setPin(latlng.lat, latlng.lng)
        .then(() => setStatus('idle'))
        .catch(() => setStatus('error'));
    };
    marker.on('dragend', () => movePin(marker.getLatLng()));
    map.on('click', (e: L.LeafletMouseEvent) => movePin(e.latlng));

    return () => {
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // Map is created once; later place updates move the existing pin.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!place || !mapRef.current || !markerRef.current) return;
    const next = L.latLng(place.lat, place.lng);
    markerRef.current.setLatLng(next);
    mapRef.current.setView(next, Math.max(mapRef.current.getZoom(), 14));
  }, [place]);

  const served = place ? isServed(place) : null;

  return (
    <div>
      <div
        ref={containerRef}
        aria-label="Map: drag the pin or tap the map to set your service location"
        className="h-64 w-full rounded-lg border border-black/[0.12] z-0"
      />

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <p className="flex-1 text-[11px] text-[#6E6E73]" aria-live="polite">
          {detecting && 'Finding your location…'}
          {!detecting && status === 'locating' && 'Looking up this location…'}
          {!detecting && status === 'error' &&
            'Could not look up this spot. Drag the pin again or type the address below.'}
          {!detecting && status === 'idle' && place && (
            <>
              {place.label || 'Pin set.'}{' '}
              {served
                ? `Within ${SERVICE_RADIUS_KM} km of Chirala.`
                : `Outside the ${SERVICE_RADIUS_KM} km Chirala area.`}
            </>
          )}
          {!detecting && status === 'idle' && !place && 'Drag the pin to your exact spot, or tap the map.'}
        </p>
        <button
          type="button"
          onClick={() => void detect()}
          disabled={detecting}
          className="rounded-lg border border-[#D2D2D7] px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#1D1D1F] hover:text-white cursor-pointer disabled:opacity-60"
        >
          Use my location
        </button>
        {place?.label && (
          <button
            type="button"
            onClick={() => onPick(place.label)}
            className="rounded-lg border border-[#D2D2D7] px-3 py-1.5 text-xs font-semibold text-[#1D1D1F] transition-colors hover:bg-[#1D1D1F] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0071E3] cursor-pointer"
          >
            Use this address
          </button>
        )}
      </div>
    </div>
  );
};
