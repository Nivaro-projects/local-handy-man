import React from 'react';
import { Pop3D, PopWords } from './ui/Pop3D';

const STEPS = [
  { title: 'Tell us the problem', text: 'Log in, choose the repair and share your location.' },
  { title: 'We send a technician', text: 'We call to agree the time and assign an approved technician.' },
  { title: 'You see the quote', text: 'The technician checks the fault and tells you the cost of labour and parts.' },
  { title: 'Approve, then pay after', text: 'Work starts only if you say yes. You pay the technician when it is done.' },
];

export const HowItWorks: React.FC = () => (
  <section id="how-it-works" className="bg-band text-white">
    <Pop3D className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 md:py-24">
      <h2 className="max-w-3xl text-4xl md:text-6xl font-semibold leading-[1.05]">
        <PopWords text="Nobody starts work until you agree to the price." />
      </h2>
      <ol className="mt-12 md:mt-20 grid sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-10">
        {STEPS.map((step, i) => (
          <li key={step.title} className="nv-pop-area border-t border-white/30 pt-5 pb-2">
            <span className="text-lg text-white/70 tabular-nums">{i + 1}</span>
            <h3 className="mt-3 text-2xl font-semibold leading-tight">
              <span className="nv-pop">{step.title}</span>
            </h3>
            <p className="mt-2 text-lg text-white/80 leading-snug max-w-xs">{step.text}</p>
          </li>
        ))}
      </ol>
    </Pop3D>
  </section>
);
