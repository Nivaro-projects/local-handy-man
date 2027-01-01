import React, { useEffect, useRef } from 'react';
import { loadGoogle, onGoogleRefused } from '../lib/googleMaps';
import { PIN_ZOOM } from '../lib/location';
import { PinFrame, type PinMapProps } from './PinFrame';

/** The pin stays in the middle and the map moves under it. */
export const GooglePinMap: React.FC<PinMapProps> = ({ centre, zoom, movable, onMove, onFail }) => {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<google.maps.Map | null>(null);
  const report = useRef({ onMove, onFail });
  report.current = { onMove, onFail };

  useEffect(() => {
    let gone = false;
    const fail = () => {
      if (!gone) report.current.onFail();
    };
    const start = async () => {
      await loadGoogle();
      const { Map } = (await google.maps.importLibrary('maps')) as google.maps.MapsLibrary;
      if (gone || !box.current) return;
      const m = new Map(box.current, {
        center: centre,
        zoom,
        minZoom: 12,
        maxZoom: 20,
        disableDefaultUI: true,
        clickableIcons: false,
        // One finger moves the map, as it did before.
        gestureHandling: movable ? 'greedy' : 'none',
        scrollwheel: false,
        keyboardShortcuts: movable,
      });
      map.current = m;
      let moved = false;
      let last = { ...centre, zoom };
      m.addListener('idle', () => {
        const at = m.getCenter()?.toJSON();
        const now = m.getZoom();
        if (!at || now === undefined) return;
        if (now !== last.zoom) {
          // Zooming keeps the pin on the same spot and does not place it: the middle of the map has to move.
          last = { ...last, zoom: now };
          m.setCenter({ lat: last.lat, lng: last.lng });
        } else if (Math.abs(at.lat - last.lat) > 1e-6 || Math.abs(at.lng - last.lng) > 1e-6) {
          last = { ...at, zoom: now };
          moved = true;
        } else return;
        if (moved) report.current.onMove(last.lat, last.lng, last.zoom >= PIN_ZOOM);
      });
    };
    const forget = onGoogleRefused(fail);
    start().catch(fail);
    return () => {
      gone = true;
      forget();
      if (map.current) google.maps.event.clearInstanceListeners(map.current);
      map.current = null;
    };
    // The parent gives a new key when the map should start somewhere else or becomes movable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <PinFrame
      box={box}
      movable={movable}
      onZoom={(step) => map.current?.setZoom((map.current.getZoom() ?? zoom) + step)}
    />
  );
};

export default GooglePinMap;
