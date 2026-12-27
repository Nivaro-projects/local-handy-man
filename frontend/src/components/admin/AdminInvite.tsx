import React, { useEffect, useState } from 'react';
import { BffError, bffFetch } from '../../lib/bffClient';
import { AuthNote } from '../auth/AuthFields';
import { Panel, primaryButton, quietButton } from './parts';
import { ShareLink } from './ShareLink';

interface AdminPerson {
  id: string;
  name: string;
  email: string;
  isOwner: boolean;
}

/** Shown to the owner only. The server and the database refuse everyone else. */
export const AdminInvite: React.FC = () => {
  const [admins, setAdmins] = useState<AdminPerson[] | null>(null);
  const [hidden, setHidden] = useState(false);
  const [asking, setAsking] = useState('');
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => setAdmins((await bffFetch<{ admins: AdminPerson[] }>('/admin/team')).admins);
  useEffect(() => {
    load().catch((err) => {
      if (err instanceof BffError && err.code === 'OWNER_ONLY') setHidden(true);
      else setError((err as Error).message);
    });
  }, []);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const create = () =>
    run(async () => {
      const { token } = await bffFetch<{ token: string }>('/admin/team', { method: 'POST' });
      setLink(`${window.location.origin}/accept-invite#token=${token}`);
    });
  const remove = (id: string) =>
    run(async () => {
      await bffFetch('/admin/team', { method: 'DELETE', body: { id } });
      setAsking('');
      await load();
    });

  if (hidden) return null;
  return (
    <Panel
      title="Admins"
      note="Only you can add or remove admins. An admin sees every customer's name, phone and address, and can remove technicians. An invite link works once, for 48 hours."
      action={
        <button type="button" className={primaryButton} disabled={busy} onClick={() => void create()}>
          {link ? 'Make another link' : 'Make an invite link'}
        </button>
      }
    >
      {error && <AuthNote tone="error" className="mb-4">{error}</AuthNote>}
      {link && <ShareLink key={link} link={link} label="Admin invite link" message="You are invited to help run Nivaro. Open this link to set up your admin account:" />}
      {!admins && !error && <p role="status" className="text-base text-ink-secondary">Loading admins</p>}
      {admins && (
        <ul className="divide-y divide-hairline">
          {admins.map((a) => (
            <li key={a.id} className="py-4 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-base font-medium text-ink">{a.name || 'No name yet'}{a.isOwner && ' (owner)'}</p>
                <p className="text-base text-ink-secondary break-all">{a.email}</p>
              </div>
              {!a.isOwner && (asking === a.id ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base text-ink">Remove this admin?</span>
                  <button type="button" className={primaryButton} disabled={busy} onClick={() => void remove(a.id)}>
                    {busy ? 'Removing' : 'Yes, remove'}
                  </button>
                  <button type="button" className={quietButton} disabled={busy} onClick={() => setAsking('')}>Keep</button>
                </div>
              ) : (
                <button type="button" className={quietButton} aria-label={`Remove ${a.name || a.email}`} onClick={() => setAsking(a.id)}>
                  Remove
                </button>
              ))}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
};
