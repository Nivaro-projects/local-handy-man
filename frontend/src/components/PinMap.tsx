import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { PIN_ZOOM } from '../lib/location';
import { PinFrame, type PinMapProps } from './PinFrame';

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
    <PinFrame
      box={box}
      movable={movable}
      onZoom={(step) => (step > 0 ? map.current?.zoomIn() : map.current?.zoomOut())}
    />
  );
};

export default PinMap;
