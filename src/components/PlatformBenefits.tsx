import React from 'react';
import { MapPin } from 'lucide-react';
import { SERVICE_AREAS } from '../lib/seo';
import { Tilt3D } from './ui/Tilt3D';

export const PlatformBenefits: React.FC = () => (
  <section id="benefits" className="py-16 md:py-24 bg-surface">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-2 gap-10 lg:gap-16">
      <Tilt3D maxTilt={6}>
        <h2 className="text-[28px] md:text-4xl font-semibold text-ink leading-tight">We only work in Chirala</h2>
        <p className="mt-4 text-lg md:text-xl text-ink-secondary leading-relaxed max-w-prose">
          Nivaro is a new, local service. We are starting small, with electricians and plumbers in five
          neighbourhoods, so that somebody who knows your street comes to your home. Every technician is
          checked and approved by our team before getting a job.
        </p>
      </Tilt3D>
      <Tilt3D maxTilt={8}>
      <ul className="border-t border-hairline">
        {SERVICE_AREAS.map((area) => (
          <li key={area} className="flex items-center gap-3 h-14 border-b border-hairline text-lg font-medium text-ink">
            <MapPin className="w-5 h-5 text-brand" aria-hidden="true" />
            {area}
          </li>
        ))}
      </ul>
      </Tilt3D>
    </div>
  </section>
);
