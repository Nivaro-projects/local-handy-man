import React from 'react';

export const primaryButton =
  'min-h-[48px] px-6 rounded-full bg-primary hover:bg-primary-hover text-on-primary text-base font-semibold cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed';
export const quietButton =
  'min-h-[44px] px-5 rounded-full border border-hairline hover:border-ink text-ink text-base font-medium cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed';

/** One titled area of the admin settings. */
export const Panel: React.FC<{ title: string; note?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode }> = ({
  title, note, action, children,
}) => (
  <section className="rounded-2xl bg-surface-elevated border border-hairline p-5 sm:p-7 mb-5">
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="max-w-[58ch]">
        <h2 className="text-xl font-semibold text-ink">{title}</h2>
        {note && <p className="mt-1 text-base text-ink-secondary leading-snug">{note}</p>}
      </div>
      {action}
    </div>
    <div className="mt-5">{children}</div>
  </section>
);
