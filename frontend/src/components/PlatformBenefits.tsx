import React from 'react';
import { LocateFixed, MapPin } from 'lucide-react';
import { SERVICE_RADIUS_KM, isServed, locationMessage, usePlace } from '../lib/location';
import { Tilt3D } from './ui/Tilt3D';

export const PlatformBenefits: React.FC = () => {
  const { place, detecting, problem, detect } = usePlace();

  const answer = detecting
    ? 'Finding you'
    : place
    ? isServed(place)
      ? `Yes, we come to ${place.label}`
      : `Not yet. ${place.label} is more than ${SERVICE_RADIUS_KM} km from Chirala`
    : problem
    ? 'We could not find you'
    : 'Do we come to your home?';

  return (
    <section id="benefits" className="py-16 md:py-24 bg-surface">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-2 gap-10 lg:gap-16 lg:items-center">
        <Tilt3D maxTilt={6}>
          <h2 className="text-[28px] md:text-4xl font-semibold text-ink leading-tight">We only work in Chirala</h2>
          <p className="mt-4 text-lg md:text-xl text-ink-secondary leading-relaxed max-w-prose">
            Nivaro is a new, local service. We are starting small, with electricians and plumbers in and around
            one town, so that somebody who knows your street comes to your home. Every technician is checked and
            approved by our team before getting a job.
          </p>
        </Tilt3D>
        <div className="rounded-3xl bg-canvas p-6 sm:p-8">
            <MapPin className="w-8 h-8 text-brand" aria-hidden="true" />
            <p aria-live="polite" className="mt-4 text-2xl font-semibold text-ink leading-tight">{answer}</p>
            <p className="mt-2 text-lg text-ink-secondary">
              {problem && !place && !detecting ? locationMessage[problem] : `We cover homes up to ${SERVICE_RADIUS_KM} km from the town centre.`}
            </p>
            <button
              type="button"
              onClick={() => void detect()}
              disabled={detecting}
              className="nv-push mt-7 h-12 px-6 rounded-full bg-primary text-on-primary text-base font-semibold inline-flex items-center gap-2 hover:bg-primary-hover cursor-pointer disabled:opacity-60"
            >
              <LocateFixed className="w-5 h-5" aria-hidden="true" />
              {place ? 'Check again' : 'Check my location'}
            </button>
          </div>
      </div>
    </section>
  );
};
