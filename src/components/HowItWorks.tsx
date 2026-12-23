import React from 'react';
import { Tilt3D } from './ui/Tilt3D';

const STEPS = [
  { title: 'Tell us the problem', text: 'Choose the repair, your area and a time that suits you.' },
  { title: 'We send a technician', text: 'Our team confirms the visit and assigns an approved technician.' },
  { title: 'You see the quote', text: 'The technician checks the fault and tells you the cost of labour and parts.' },
  { title: 'Approve, then pay after', text: 'Work starts only if you say yes. You pay the technician when it is done.' },
];

export const HowItWorks: React.FC = () => (
  <section id="how-it-works" className="bg-band text-white">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 md:py-24">
      <Tilt3D maxTilt={7} className="max-w-3xl">
      <h2 className="text-4xl md:text-6xl font-semibold leading-[1.05]">
        Nobody starts work until you agree to the price.
      </h2>
      </Tilt3D>
      <ol className="mt-12 md:mt-20 grid sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-10">
        {STEPS.map((step, i) => (
          <li key={step.title}>
            <Tilt3D maxTilt={12} perspective={800} className="h-full">
            <div className="nv-3d h-full border-t border-white/30 pt-5 pb-2">
            <span className="text-lg text-white/70 tabular-nums">{i + 1}</span>
            <h3 className="nv-lift mt-3 text-2xl font-semibold leading-tight">{step.title}</h3>
            <p className="mt-2 text-lg text-white/80 leading-snug max-w-xs">{step.text}</p>
            </div>
            </Tilt3D>
          </li>
        ))}
      </ol>
    </div>
  </section>
);
