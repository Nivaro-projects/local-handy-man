import React, { useCallback, useEffect, useState } from 'react';
import { bffFetch } from '../../lib/bffClient';
import { technicianService } from '../../services/technicianService';
import type { TechnicianRecord, TechnicianStatus } from '../../types';
import { AuthNote, OutlineField } from '../auth/AuthFields';
import { Avatar } from '../ui/Avatar';
import { Popup } from '../ui/Popup';
import { PageSkeleton } from '../ui/Skeleton';
import { Panel, primaryButton, quietButton } from './parts';
import { ShareLink } from './ShareLink';

type Action = 'approve' | 'reject' | 'block' | 'remove';
const FILTERS: ('All' | TechnicianStatus)[] = ['All', 'Pending Approval', 'Approved', 'Blocked', 'Rejected'];
const LABEL: Record<string, string> = { 'Pending Approval': 'Waiting for approval' };

const ASK: Record<Exclude<Action, 'approve'>, { title: string; text: string; yes: string }> = {
  block: { title: 'Block', text: 'They cannot take jobs until you unblock them. Jobs they accepted but did not start go back to other technicians.', yes: 'Block' },
  remove: { title: 'Remove', text: 'Their technician profile is deleted. This cannot be undone. Block them instead if you may want them back.', yes: 'Remove' },
  reject: { title: 'Reject', text: 'They will see this reason.', yes: 'Reject' },
};
const DONE: Record<Action, string> = { approve: 'can take jobs now.', reject: 'was rejected.', block: 'is blocked.', remove: 'was removed.' };

interface PhotoRow {
  technicianId: string;
  approvedUrl: string | null;
  /** `id` names the exact file on screen, so a photo swapped a second ago is not approved unseen. */
  waiting: { id: string; url: string | null } | null;
}

interface AdminTechniciansProps {
  technicians: TechnicianRecord[];
  loading: boolean;
  loadError: string | null;
  onRetry: () => void;
  /** Opens already narrowed to one person. */
  initialSearch?: string;
}

export const AdminTechnicians: React.FC<AdminTechniciansProps> = ({ technicians, loading, loadError, onRetry, initialSearch = '' }) => {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All');
  const [search, setSearch] = useState(initialSearch);
  const [adding, setAdding] = useState(false);
  const [asking, setAsking] = useState<{ action: Exclude<Action, 'approve'>; tech: TechnicianRecord } | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const [photos, setPhotos] = useState<PhotoRow[]>([]);
  const [checking, setChecking] = useState<{ tech: TechnicianRecord; photoId: string; url: string } | null>(null);
  const [seen, setSeen] = useState(false);
  const loadPhotos = useCallback(async () => {
    const { photos: rows } = await bffFetch<{ photos: PhotoRow[] }>('/admin/technicians?action=photos', { method: 'POST', body: {} });
    setPhotos(rows);
    return rows;
  }, []);
  useEffect(() => {
    loadPhotos().catch(() => setNote({ tone: 'error', text: 'Technician photos could not be loaded. Reload the page to try again.' }));
  }, [loadPhotos]);

  /** Photo links last 10 minutes, so ask for a new one each time. */
  const check = async (tech: TechnicianRecord) => {
    setBusy(tech.id);
    setNote(null);
    try {
      const waiting = (await loadPhotos()).find((p) => p.technicianId === tech.id)?.waiting;
      setSeen(false);
      if (waiting) setChecking({ tech, photoId: waiting.id, url: waiting.url ?? '' });
      else setNote({ tone: 'ok', text: `${tech.fullName} has no photo to check any more.` });
    } catch {
      setNote({ tone: 'error', text: 'The photo could not be loaded. Try again.' });
    } finally {
      setBusy('');
    }
  };

  const decide = async (approve: boolean) => {
    if (!checking) return;
    const { tech, photoId } = checking;
    setBusy(tech.id);
    setNote(null);
    try {
      await bffFetch(`/admin/technicians?action=${approve ? 'approve-photo' : 'reject-photo'}`, { method: 'POST', body: { id: tech.id, photoId } });
      setNote({ tone: 'ok', text: approve ? `Customers with a job from ${tech.fullName} can see the photo now.` : `The photo of ${tech.fullName} was refused.` });
    } catch (err) {
      setNote({ tone: 'error', text: (err as Error).message || 'That was not saved. Try again.' });
    } finally {
      setChecking(null);
      setBusy('');
    }
    await loadPhotos().catch(() => {});
  };

  const q = search.trim().toLowerCase();
  const count = (f: (typeof FILTERS)[number]) => (f === 'All' ? technicians.length : technicians.filter((t) => t.status === f).length);
  const shown = technicians
    .filter((t) => (filter === 'All' || t.status === filter)
      && (!q || [t.fullName, t.phoneNumber, t.email, t.displayId].some((v) => v?.toLowerCase().includes(q))))
    .sort((a, b) => Number(b.status === 'Pending Approval') - Number(a.status === 'Pending Approval'));

  const act = async (action: Action, tech: TechnicianRecord) => {
    setAsking(null);
    setBusy(tech.id);
    setNote(null);
    try {
      if (action === 'reject') await technicianService.updateTechnicianStatus(tech.id, 'Rejected', reason.trim() || undefined);
      else await bffFetch(`/admin/technicians?action=${action}`, { method: action === 'remove' ? 'DELETE' : 'POST', body: { id: tech.id } });
      setNote({ tone: 'ok', text: `${tech.fullName} ${DONE[action]}` });
      // The list on screen is what the database now holds, not what we hope it holds.
      await technicianService.fetchFromSupabase();
    } catch (err) {
      setNote({ tone: 'error', text: (err as Error).message || 'That was not saved. Try again.' });
    } finally {
      setBusy('');
    }
  };
  const ask = (action: Exclude<Action, 'approve'>, tech: TechnicianRecord) => {
    setReason('');
    setAsking({ action, tech });
  };

  return (
    <Panel
      title="Technicians"
      note="Approve a person once, after you have checked who they are. From then on they pick up jobs by themselves."
      action={<button type="button" className={primaryButton} onClick={() => setAdding(true)}>Add a technician</button>}
    >
      {note && <AuthNote tone={note.tone} className="mb-5">{note.text}</AuthNote>}
      {loading && !technicians.length ? (
        <PageSkeleton variant="table" />
      ) : loadError ? (
        <div className="space-y-4">
          <AuthNote tone="error">{loadError}</AuthNote>
          <button type="button" className={quietButton} onClick={onRetry}>Try again</button>
        </div>
      ) : !technicians.length ? (
        <p className="text-lg text-ink-secondary">No technician has joined yet. Send your first electrician or plumber the join link.</p>
      ) : (
        <>
          <OutlineField>
            <input type="search" aria-label="Search technicians" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name, phone or ID" />
          </OutlineField>
          <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Show technicians">
            {FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={filter === f}
                onClick={() => setFilter(f)}
                className={`min-h-[44px] px-4 rounded-full text-base font-medium cursor-pointer ${filter === f ? 'bg-primary text-on-primary' : 'bg-surface-subtle text-ink'}`}
              >
                {LABEL[f] ?? f} ({count(f)})
              </button>
            ))}
          </div>
          <ul className="mt-3">
            {shown.map((t) => {
              const photo = photos.find((p) => p.technicianId === t.id);
              return (
              <li key={t.id} className="py-5 border-b border-hairline last:border-0 flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0 flex items-center gap-4">
                  <Avatar name={t.fullName} url={photo?.approvedUrl} className="w-14 h-14 text-xl" />
                  <div className="min-w-0">
                  <p className="text-lg font-semibold break-words">{t.fullName}</p>
                  <p className="text-base text-ink-secondary">
                    {t.serviceCategory}, <a href={`tel:+91${t.phoneNumber}`} className="underline underline-offset-4">{t.phoneNumber}</a>, ID {t.displayId || t.id}
                  </p>
                  <p className="text-base">
                    {LABEL[t.status] ?? t.status}
                    {t.status === 'Approved' && (t.availability === 'Available' ? ', on duty' : ', off duty')}
                    {t.status === 'Rejected' && t.rejectedReason && `: ${t.rejectedReason}`}
                    {photo?.waiting && '. New photo to check'}
                  </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {photo?.waiting && (
                    <button type="button" disabled={busy === t.id} className={quietButton} onClick={() => void check(t)}>Check photo</button>
                  )}
                  {t.status !== 'Approved' && (
                    <button type="button" disabled={busy === t.id} className={primaryButton} onClick={() => void act('approve', t)}>
                      {t.status === 'Blocked' ? 'Unblock' : 'Approve'}
                    </button>
                  )}
                  {t.status === 'Pending Approval' && (
                    <button type="button" disabled={busy === t.id} className={quietButton} onClick={() => ask('reject', t)}>Reject</button>
                  )}
                  {t.status === 'Approved' && (
                    <button type="button" disabled={busy === t.id} className={quietButton} onClick={() => ask('block', t)}>Block</button>
                  )}
                  <button type="button" disabled={busy === t.id} className={quietButton} onClick={() => ask('remove', t)}>Remove</button>
                </div>
              </li>
              );
            })}
          </ul>
          {!shown.length && <p className="py-6 text-lg text-ink-secondary">Nobody matches. Clear the search or choose All.</p>}
        </>
      )}

      <Popup
        open={adding}
        onClose={() => setAdding(false)}
        title="Add a technician"
        text="Send them this link. They fill in their own details and confirm their own phone number, then you approve them here."
        size="form"
      >
        <div className="mt-6 space-y-4">
          <ShareLink
            link={`${window.location.origin}/technician?tab=register`}
            label="Technician join link"
            message="Join Nivaro as a technician and get repair jobs around Chirala:"
          />
          <button type="button" onClick={() => setAdding(false)} className="w-full min-h-[44px] text-base font-medium cursor-pointer">Close</button>
        </div>
      </Popup>

      {checking && (
        <Popup open onClose={() => !busy && setChecking(null)} title={`Is this ${checking.tech.fullName}?`} text="Approve it only if it is a clear photo of the face of the person you checked. Customers use it to recognise who is at the door." size="form">
          <div className="mt-6 space-y-4">
            <img src={checking.url} onLoad={() => setSeen(true)} alt={`New photo from ${checking.tech.fullName}`} className="w-64 h-64 mx-auto rounded-2xl object-cover border border-hairline" />
            <div className="grid grid-cols-2 gap-3">
              <button type="button" disabled={!!busy} className={quietButton} onClick={() => void decide(false)}>Refuse photo</button>
              <button type="button" disabled={!!busy || !seen} className={primaryButton} onClick={() => void decide(true)}>Approve photo</button>
            </div>
            <button type="button" disabled={!!busy} onClick={() => setChecking(null)} className="w-full min-h-[44px] text-base font-medium cursor-pointer">Cancel</button>
          </div>
        </Popup>
      )}

      {asking?.action === 'reject' ? (
        <Popup open onClose={() => setAsking(null)} title={`Reject ${asking.tech.fullName}?`} text={ASK.reject.text} size="form">
          <form className="mt-6 space-y-4" onSubmit={(e) => { e.preventDefault(); void act('reject', asking.tech); }}>
            <label htmlFor="reject-reason" className="nv-label">Reason</label>
            <OutlineField>
              <input id="reject-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={200} placeholder="We could not confirm your details" />
            </OutlineField>
            <button type="submit" className={`${primaryButton} w-full`}>Reject</button>
            <button type="button" onClick={() => setAsking(null)} className="w-full min-h-[44px] text-base font-medium cursor-pointer">Cancel</button>
          </form>
        </Popup>
      ) : asking && (
        <Popup open onClose={() => setAsking(null)} title={`${ASK[asking.action].title} ${asking.tech.fullName}?`} text={ASK[asking.action].text}>
          <button type="button" className="font-semibold" onClick={() => void act(asking.action, asking.tech)}>{ASK[asking.action].yes}</button>
          <button type="button" onClick={() => setAsking(null)}>Cancel</button>
        </Popup>
      )}
    </Panel>
  );
};
