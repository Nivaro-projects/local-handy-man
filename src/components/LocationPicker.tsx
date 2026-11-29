import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Chirala town centre, matching the geo meta tags in index.html
const CHIRALA: L.LatLngExpression = [15.8246, 80.3521];

// Inline pin so the bundler never has to resolve Leaflet's default marker images
const pin = L.divIcon({
  className: '',
  html: '<svg width="32" height="44" viewBox="0 0 24 24" fill="#E27D60" stroke="#192A56" stroke-width="1.5" aria-hidden="true"><path d="M12 22s7-6.1 7-12a7 7 0 1 0-14 0c0 5.9 7 12 7 12Z"/><circle cx="12" cy="10" r="2.5" fill="#fff" stroke="none"/></svg>',
  iconSize: [32, 44],
  iconAnchor: [16, 44],
});

interface LocationPickerProps {
  onPick: (address: string) => void;
}

export const LocationPicker: React.FC<LocationPickerProps> = ({ onPick }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [detected, setDetected] = useState('');
  const [status, setStatus] = useState<'idle' | 'locating' | 'error'>('idle');

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const map = L.map(container, { center: CHIRALA, zoom: 15, scrollWheelZoom: false });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);
    const marker = L.marker(CHIRALA, { draggable: true, icon: pin }).addTo(map);

    const reverse = async ({ lat, lng }: L.LatLng) => {
      setStatus('locating');
      try {
        // shortcut: public Nominatim (1 req/s, no SLA), swap for a paid geocoder if booking volume grows
        const res = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=en&lat=${lat}&lon=${lng}`
        );
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { display_name?: string };
        if (!data.display_name) throw new Error('No address for this pin');
        setDetected(data.display_name);
        setStatus('idle');
      } catch {
        setStatus('error');
      }
    };

    const movePin = (latlng: L.LatLng) => {
      marker.setLatLng(latlng);
      void reverse(latlng);
    };
    marker.on('dragend', () => movePin(marker.getLatLng()));
    map.on('click', (e: L.LeafletMouseEvent) => movePin(e.latlng));

    return () => {
      map.remove();
    };
  }, []);

  return (
    <div>
      <div
        ref={containerRef}
        aria-label="Map: drag the pin or tap the map to set your service location"
        className="h-64 w-full rounded-lg border border-slate-500 z-0"
      />

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <p className="flex-1 text-[11px] text-slate-500" aria-live="polite">
          {status === 'locating' && 'Looking up this location…'}
          {status === 'error' &&
            'Could not look up this spot. Drag the pin again or type the address below.'}
          {status === 'idle' &&
            (detected || 'Drag the pin to your exact spot, or tap the map.')}
        </p>
        {detected && (
          <button
            type="button"
            onClick={() => onPick(detected)}
            className="rounded-lg border border-navy px-3 py-1.5 text-xs font-bold text-navy transition-colors hover:bg-navy hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-navy cursor-pointer"
          >
            Use this address
          </button>
        )}
      </div>
    </div>
  );
};
