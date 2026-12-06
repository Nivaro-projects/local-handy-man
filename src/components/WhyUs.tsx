import React from 'react';
import { Compass, CircleDollarSign, Smartphone, LifeBuoy } from 'lucide-react';

export const WhyUs: React.FC = () => {
  const principles = [
    {
      title: 'Local focus',
      description: 'Built specifically for households and neighborhoods since 2026.',
      icon: Compass,
    },
    {
      title: 'Clear service charges',
      description: 'Straightforward expectations on inspection and repair costs before work begins.',
      icon: CircleDollarSign,
    },
    {
      title: 'Convenient service requests',
      description: 'Request help online in a few clicks without endless phone calls or follow-ups.',
      icon: Smartphone,
    },
    {
      title: 'Support when something goes wrong',
      description: 'A dedicated local point of contact to ensure your repair job is fully resolved.',
      icon: LifeBuoy,
    },
  ];

  return (
    <section id="about" className="py-16 md:py-24 bg-[#F5F5F7] border-b border-[#34C759]/20 scroll-mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Header */}
        <div className="text-center max-w-2xl mx-auto mb-16">
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white text-[#1D1D1F] text-xs font-semibold mb-3 border border-[#34C759]/20 shadow-subtle">
            <span>Our Service Principles</span>
          </div>
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#1D1D1F] mb-4">
            Why Nivaro?
          </h2>
          <p className="text-base sm:text-lg text-[#6E6E73]">
            Nivaro is built on craftsmanship, fair community pricing, and reliable service right at your doorstep.
          </p>
        </div>

        {/* 4 Pillars Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-5xl mx-auto">
          {principles.map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.title}
                className="p-8 rounded-card border border-[#34C759]/20 bg-white hover:border-amber-glow hover:shadow-hover transition-all duration-200 flex gap-5 items-start"
              >
                <div className="w-13 h-13 rounded-2xl bg-amber-cream border border-amber-glow/40 flex items-center justify-center text-[#1D1D1F] shrink-0 shadow-subtle p-3">
                  <Icon className="w-6 h-6 text-[#1D1D1F]" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-xl font-semibold text-[#1D1D1F] mb-2">
                    {pillar.title}
                  </h3>
                  <p className="text-sm text-[#6E6E73] leading-relaxed">
                    {pillar.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>

      </div>
    </section>
  );
};






