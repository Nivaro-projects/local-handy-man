import React, { useState } from 'react';
import { ShieldCheck, Calendar, IndianRupee, Headphones, Sparkles } from 'lucide-react';
import { Badge, Card } from './ui';

const TRUST_PILLARS = [
  {
    title: 'Transparent on-site pricing',
    description:
      'Every visit starts with an on-site inspection and a clear quote before repair work begins.',
    icon: IndianRupee,
  },
  {
    title: 'Convenient online booking',
    description:
      'Pick your Chirala area, trade, date, and time window in seconds with zero advance fee.',
    icon: Calendar,
  },
  {
    title: 'Reviewed local professionals',
    description:
      'Technicians register and must be approved by our team before receiving bookings across Chirala.',
    icon: ShieldCheck,
  },
  {
    title: 'Reliable customer support',
    description:
      'Reach our support desk via email or your Customer Dashboard ticket system for updates or follow-ups.',
    icon: Headphones,
  },
];

export const PlatformBenefits: React.FC = () => {
  const [waitlistJoined, setWaitlistJoined] = useState(false);

  return (
    <section id="benefits" className="py-16 md:py-24 bg-surface border-b border-hairline">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">

        {/* E. Why Choose Nivaro */}
        <div>
          <div className="max-w-2xl mb-10">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-secondary mb-3">
              Why Choose Nivaro
            </p>
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-ink mb-3">
              Built for trust, clarity, and local accountability.
            </h2>
            <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
              Nivaro connects Chirala households with approved local technicians for electrical,
              plumbing, AC repair, and carpentry—with honest pricing and straightforward scheduling.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {TRUST_PILLARS.map((item) => {
              const Icon = item.icon;
              return (
                <Card key={item.title} surface="subtle" className="p-6">
                  <div className="w-10 h-10 rounded-xl bg-surface border border-hairline flex items-center justify-center text-cta mb-4">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <h3 className="text-base font-semibold text-ink mb-2">{item.title}</h3>
                  <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
                    {item.description}
                  </p>
                </Card>
              );
            })}
          </div>
        </div>

        {/* G. Nivaro Privilege (Informational Waitlist Only) */}
        <Card surface="elevated" className="p-7 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-2xl space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="info">
                <Sparkles className="w-3 h-3" aria-hidden="true" />
                Nivaro Privilege &bull; Waitlist
              </Badge>
              <span className="text-xs text-ink-secondary">Informational preview</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-semibold text-ink">
              Nivaro Privilege Membership
            </h3>
            <p className="text-sm text-ink-secondary leading-relaxed">
              We are designing an optional home-maintenance membership for recurring Chirala
              households after validating our initial electrical and plumbing launch. Benefits and
              pricing are not active yet and no charges apply.
            </p>
          </div>

          <div className="shrink-0">
            {waitlistJoined ? (
              <Badge variant="success" className="px-4 py-2 text-xs">
                Waitlist interest noted &mdash; ₹0 charged
              </Badge>
            ) : (
              <button
                type="button"
                onClick={() => setWaitlistJoined(true)}
                className="inline-flex items-center justify-center px-5 py-3 rounded-xl bg-surface-subtle hover:bg-canvas text-ink border border-hairline text-sm font-semibold transition-colors min-h-[44px] cursor-pointer"
              >
                Join Informational Waitlist
              </button>
            )}
          </div>
        </Card>

      </div>
    </section>
  );
};
