import React, { useEffect, useState } from 'react';
import { bffFetch } from '../../lib/bffClient';
import { visitText } from '../../lib/visitTime';
import type { TimeSlot } from '../../types';
import { AddressText } from '../ui/AddressText';
import { AuthNote, OutlineField } from '../auth/AuthFields';
import { quietButton } from './parts';

interface Person {
  id: string; display_id: string | null; full_name: string | null; phone: string | null; email: string | null; username: string | null;
}
interface TechnicianHit extends Person { service_category: string; neighborhood: string | null; status: string; availability: string | null }
interface BookingHit {
  id: string; full_name: string; phone: string; service_category: string; neighborhood: string; address: string;
  preferred_date: string; time_slot: TimeSlot; status: string; customer_display_id: string | null; assigned_technician_display_id: string | null;
}
interface Hits { customers: Person[]; technicians: TechnicianHit[]; bookings: BookingHit[]; limit: number }

const row = 'py-4 border-b border-hairline last:border-0 flex flex-wrap items-center justify-between gap-3';

const Group: React.FC<{ title: string; count: number; limit: number; children: React.ReactNode }> = ({ title, count, limit, children }) =>
  count ? (
    <section className="mt-6">
      <h3 className="text-lg font-semibold text-ink">{title} ({count >= limit ? `latest ${limit}` : count})</h3>
      <ul>{children}</ul>
    </section>
  ) : null;

const Contact: React.FC<{ phone: string | null; email?: string | null }> = ({ phone, email }) => (
  <p className="text-base text-ink-secondary break-words">
    {phone && <a href={`tel:+91${phone.replace(/\D/g, '').slice(-10)}`} className="underline underline-offset-4 text-ink">{phone}</a>}
    {phone && email && ', '}
    {email && <a href={`mailto:${email}`} className="underline underline-offset-4 text-ink">{email}</a>}
  </p>
);

interface AdminSearchProps {
  onOpenBooking: (id: string) => void;
  onOpenTechnician: (id: string) => void;
}

/** One box for customers, technicians and bookings. Every search asks the database, not the page. */
export const AdminSearch: React.FC<AdminSearchProps> = ({ onOpenBooking, onOpenTechnician }) => {
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<{ query: string; found: Hits } | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const q = query.trim();

  useEffect(() => {
    setError('');
    if (q.length < 2) {
      setHits(null);
      return;
    }
    const stop = new AbortController();
    const timer = setTimeout(() => {
      bffFetch<Hits>('/admin/search', { method: 'POST', body: { query: q }, signal: stop.signal })
        .then((found) => { if (!stop.signal.aborted) setHits({ query: q, found }); })
        .catch((err: Error) => {
          if (stop.signal.aborted) return;
          setHits(null);
          setError(err instanceof TypeError ? 'The search did not go through. Check your internet.' : err.message);
        });
    }, 300);
    return () => {
      clearTimeout(timer);
      stop.abort();
    };
  }, [q, attempt]);

  const found = hits?.found;
  const total = found ? found.customers.length + found.technicians.length + found.bookings.length : 0;
  const searching = q.length >= 2 && !error && hits?.query !== q;

  return (
    <div className="mb-6" role="search">
      <OutlineField>
        <input
          type="search"
          aria-label="Search customers, technicians and bookings"
          value={query}
          maxLength={100}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Escape') setQuery(''); }}
          placeholder="Name, phone, email or ID"
          autoComplete="off"
        />
      </OutlineField>
      {q && (
        <div className="mt-3 rounded-2xl bg-surface-elevated border border-hairline p-5 sm:p-6">
          <p role="status" className="text-base text-ink-secondary">
            {q.length < 2
              ? 'Type at least 2 letters or numbers.'
              : searching
              ? 'Searching…'
              : error
              ? ''
              : total
              ? `Found for "${q}"`
              : `Nothing in the database matches "${q}".`}
          </p>
          {error && (
            <div className="space-y-4">
              <AuthNote tone="error">{error}</AuthNote>
              <button type="button" className={quietButton} onClick={() => setAttempt((n) => n + 1)}>Try again</button>
            </div>
          )}
          {found && q.length >= 2 && (
            <div className={searching ? 'opacity-50' : undefined}>
              <Group title="Customers" count={found.customers.length} limit={found.limit}>
                {found.customers.map((c) => (
                  <li key={c.id} className={row}>
                    <div className="min-w-0">
                      <p className="text-lg font-semibold break-words">{c.full_name || 'No name yet'}</p>
                      <Contact phone={c.phone} email={c.email} />
                      <p className="text-base text-ink-secondary">ID {c.display_id || c.id}{c.username && `, username ${c.username}`}</p>
                    </div>
                  </li>
                ))}
              </Group>
              <Group title="Technicians" count={found.technicians.length} limit={found.limit}>
                {found.technicians.map((t) => (
                  <li key={t.id} className={row}>
                    <div className="min-w-0">
                      <p className="text-lg font-semibold break-words">{t.full_name}</p>
                      <Contact phone={t.phone} email={t.email} />
                      <p className="text-base text-ink-secondary">{t.service_category}, {t.status}, ID {t.display_id || t.id}</p>
                    </div>
                    <button type="button" className={quietButton} onClick={() => { setQuery(''); onOpenTechnician(t.display_id || t.full_name || ''); }}>
                      Open<span className="sr-only"> {t.full_name}</span>
                    </button>
                  </li>
                ))}
              </Group>
              <Group title="Bookings" count={found.bookings.length} limit={found.limit}>
                {found.bookings.map((b) => (
                  <li key={b.id} className={row}>
                    <div className="min-w-0">
                      <p className="text-lg font-semibold break-words">{b.service_category} for {b.full_name}, {b.status}</p>
                      <Contact phone={b.phone} />
                      <p className="text-base text-ink-secondary break-words">
                        {visitText(b.preferred_date, b.time_slot)}, <AddressText address={b.address} />
                      </p>
                      <p className="text-base text-ink-secondary">
                        Booking {b.id}{b.assigned_technician_display_id && `, technician ${b.assigned_technician_display_id}`}
                      </p>
                    </div>
                    <button type="button" className={quietButton} onClick={() => { setQuery(''); onOpenBooking(b.id); }}>
                      Open<span className="sr-only"> booking {b.id}</span>
                    </button>
                  </li>
                ))}
              </Group>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
