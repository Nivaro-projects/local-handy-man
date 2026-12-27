import React, { useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { COMING_SOON_SERVICES, REPAIRS } from './Services';
import { generalProblem, servicePicture, useServices } from '../services/serviceCatalog';
import { goToBooking } from '../lib/navigate';

interface ServiceSearchProps {
  id: string;
  className?: string;
}

export const ServiceSearch: React.FC<ServiceSearchProps> = ({ id, className = '' }) => {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(true);
  const formRef = useRef<HTMLFormElement>(null);
  const q = query.trim().toLowerCase();

  // A tap anywhere else closes the results.
  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (!formRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);

  const onOffer = useServices().filter((s) => s.is_active);
  const bookable: { key: string; label: string; detail: string; category: string; problem: string; image?: string }[] = [
    ...REPAIRS.filter((r) => onOffer.some((s) => s.name === r.category)),
    ...onOffer
      .filter((s) => !REPAIRS.some((r) => r.category === s.name))
      .map((s) => ({ key: s.name, label: s.name, detail: s.description ?? '', category: s.name, problem: generalProblem(s.name), image: servicePicture(s.name) })),
  ];
  const repairs = q
    ? bookable.filter((r) => `${r.label} ${r.detail} ${r.category}`.toLowerCase().includes(q))
    : [];
  const comingSoon = q
    ? COMING_SOON_SERVICES.filter((s) => !onOffer.some((o) => servicePicture(o.name) === s.tile)).filter((s) => `${s.title} ${s.detail}`.toLowerCase().includes(q))
    : [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (repairs.length > 0) {
      setQuery('');
      goToBooking(repairs[0].category, repairs[0].problem);
    }
  };

  return (
    <form ref={formRef} onSubmit={handleSubmit} role="search" className={`relative ${className}`}>
      <label htmlFor={id} className="sr-only">
        Search for a repair
      </label>
      <div className="flex items-center gap-3 h-12 px-5 rounded-full bg-surface border border-hairline focus-within:border-ink transition-colors">
        <Search className="w-[18px] h-[18px] text-ink-secondary shrink-0" aria-hidden="true" />
        <input
          id={id}
          type="search"
          autoComplete="off"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setQuery('');
          }}
          placeholder="Search fan, tap, leak, MCB"
          className="w-full min-w-0 bg-transparent text-base text-ink placeholder:text-ink-secondary !outline-none"
        />
      </div>

      {open && q && (
        <ul className="absolute inset-x-0 top-full mt-2 p-2 rounded-3xl border border-hairline bg-surface-elevated shadow-hover max-h-80 overflow-y-auto z-50">
          {repairs.map((r) => (
            <li key={r.key}>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  goToBooking(r.category, r.problem);
                }}
                className="w-full p-2 rounded-xl flex items-center gap-3 text-left hover:bg-surface-subtle cursor-pointer"
              >
                {r.image && <img src={r.image} alt="" width={48} height={48} className="w-12 h-12 rounded-lg object-cover shrink-0" />}
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-medium text-ink">{r.label}</span>
                  <span className="block text-sm text-ink-secondary truncate">{r.detail}</span>
                </span>
                <span className="text-sm font-semibold text-ink pr-2">Book</span>
              </button>
            </li>
          ))}
          {comingSoon.map((s) => (
            <li key={s.key} className="p-3 flex items-center justify-between gap-3 text-ink-secondary">
              <span className="text-base">{s.title}</span>
              <span className="text-sm">Coming soon</span>
            </li>
          ))}
          {repairs.length === 0 && comingSoon.length === 0 && (
            <li className="p-3 text-base text-ink-secondary">
              Nothing matches “{query.trim()}”. Try fan, switch, tap or leak.
            </li>
          )}
        </ul>
      )}
    </form>
  );
};
