import React from 'react';
import { Minus, MapPin, Plus } from 'lucide-react';

export interface PinMapProps {
  centre: { lat: number; lng: number };
  zoom: number;
  /** Off while the found location is right, so scrolling the page cannot move the pin. */
  movable: boolean;
  /** close is false while the map is too far out for the pin to mean one home. */
  onMove: (lat: number, lng: number, close: boolean) => void;
  onFail: () => void;
}

interface PinFrameProps {
  box: React.RefObject<HTMLDivElement | null>;
  movable: boolean;
  onZoom: (step: 1 | -1) => void;
}

const zoomButton =
  'w-11 h-11 flex items-center justify-center rounded-full border border-hairline bg-surface text-ink cursor-pointer hover:bg-surface-subtle';

/** The pin and the buttons, the same over either map. */
export const PinFrame: React.FC<PinFrameProps> = ({ box, movable, onZoom }) => (
  <div className="relative isolate mt-4 h-64 rounded-2xl overflow-hidden border border-hairline">
    <div ref={box} role="application" aria-label={movable ? 'Map. Use the arrow keys to move the pin.' : 'Map of your location'} className="absolute inset-0" />
    <MapPin
      className="absolute left-1/2 top-1/2 z-[500] w-10 h-10 -translate-x-1/2 -translate-y-full text-white fill-black pointer-events-none"
      strokeWidth={1.5}
      aria-hidden="true"
    />
    {movable && (
      <div className="absolute right-3 top-3 z-[500] flex flex-col gap-2">
        <button type="button" aria-label="Zoom in" onClick={() => onZoom(1)} className={zoomButton}>
          <Plus className="w-5 h-5" aria-hidden="true" />
        </button>
        <button type="button" aria-label="Zoom out" onClick={() => onZoom(-1)} className={zoomButton}>
          <Minus className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>
    )}
  </div>
);
