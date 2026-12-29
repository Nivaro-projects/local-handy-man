import React, { useEffect, useRef } from 'react';
import { Minus, MapPin, Plus } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { PIN_ZOOM } from '../lib/location';

interface PinMapProps {
  centre: { lat: number; lng: number };
  zoom: number;
  /** Off while the found location is right, so scrolling the page cannot move the pin. */
  movable: boolean;
  /** close is false while the map is too far out for the pin to mean one home. */
  onMove: (lat: number, lng: number, close: boolean) => void;
  onFail: () => void;
}

const zoomButton =
  'w-11 h-11 flex items-center justify-center rounded-full border border-hairline bg-surface text-ink cursor-pointer hover:bg-surface-subtle';

/** The pin stays in the middle and the map moves under it. */
export const PinMap: React.FC<PinMapProps> = ({ centre, zoom, movable, onMove, onFail }) => {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const report = useRef({ onMove, onFail });
  report.current = { onMove, onFail };

  useEffect(() => {
    const m = L.map(box.current!, {
      center: centre,
      zoom,
      minZoom: 12,
      maxZoom: 19,
      zoomControl: false,
      dragging: movable,
      keyboard: movable,
      // Zooming keeps the pin on the same spot.
      touchZoom: movable && 'center',
      doubleClickZoom: movable && 'center',
      scrollWheelZoom: false,
    });
    m.attributionControl.setPrefix(false);
    let loaded = false;
    let failed = 0;
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      referrerPolicy: 'strict-origin-when-cross-origin',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors',
    })
      .on('tileload', () => {
        loaded = true;
      })
      .on('tileerror', () => {
        failed += 1;
        if (!loaded && failed >= 4) report.current.onFail();
      })
      .addTo(m);
    // Zooming alone does not place the pin: the middle of the map has to move.
    let moved = false;
    let last = { at: m.getCenter(), zoom: m.getZoom() };
    m.on('moveend', () => {
      const at = m.getCenter();
      const now = m.getZoom();
      // Zooming rounds to a pixel, so the distance is measured at the wider of the two zooms.
      const wide = Math.min(now, last.zoom);
      if (m.project(at, wide).distanceTo(m.project(last.at, wide)) > 2) moved = true;
      last = { at, zoom: now };
      if (moved) report.current.onMove(at.lat, at.lng, now >= PIN_ZOOM);
    });
    map.current = m;
    return () => {
      m.off();
      m.remove();
    };
    // The parent gives a new key when the map should start somewhere else or becomes movable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="relative isolate mt-4 h-64 rounded-2xl overflow-hidden border border-hairline">
      <div ref={box} role="application" aria-label={movable ? 'Map. Use the arrow keys to move the pin.' : 'Map of your location'} className="absolute inset-0" />
      <MapPin
        className="absolute left-1/2 top-1/2 z-[500] w-10 h-10 -translate-x-1/2 -translate-y-full text-white fill-black pointer-events-none"
        strokeWidth={1.5}
        aria-hidden="true"
      />
      {movable && (
        <div className="absolute right-3 top-3 z-[500] flex flex-col gap-2">
          <button type="button" aria-label="Zoom in" onClick={() => map.current?.zoomIn()} className={zoomButton}>
            <Plus className="w-5 h-5" aria-hidden="true" />
          </button>
          <button type="button" aria-label="Zoom out" onClick={() => map.current?.zoomOut()} className={zoomButton}>
            <Minus className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
};

export default PinMap;
