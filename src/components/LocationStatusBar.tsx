import React from 'react';
import { SERVICE_RADIUS_KM, locationMessage } from '../lib/location';
import { useLocation } from '../context/LocationContext';

export const LocationStatusBar: React.FC = () => {
  const { place, detecting, problem, served, detect } = useLocation();

  const text = detecting && !place
    ? 'Finding your location…'
    : place
      ? served
        ? `${place.label || 'Your location'} · within ${SERVICE_RADIUS_KM} km of Chirala`
        : `${place.label || 'Your location'} · outside the ${SERVICE_RADIUS_KM} km Chirala area`
      : problem
        ? locationMessage[problem]
        : 'Set your location so we can check Chirala coverage.';

  return (
    <div className="bg-[#F5F5F7] border-b border-black/[0.06]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs sm:text-sm text-[#1D1D1F]" aria-live="polite">
          {text}
          {place?.source === 'ip' && (
            <span className="text-[#86868B]"> · approximate until GPS or the map pin is set</span>
          )}
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void detect()}
            disabled={detecting}
            className="min-h-[40px] px-3 py-1.5 rounded-lg border border-[#D2D2D7] text-xs font-semibold text-[#1D1D1F] hover:bg-white cursor-pointer disabled:opacity-60"
          >
            {detecting ? 'Locating…' : 'Use my location'}
          </button>
          <a
            href="/#booking"
            className="min-h-[40px] inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold text-[#0066CC] hover:underline"
          >
            Adjust pin
          </a>
        </div>
      </div>
    </div>
  );
};
