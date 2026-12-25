import React, { useState } from 'react';
import { bffFetch } from '../../lib/bffClient';
import { AuthNote } from '../auth/AuthFields';
import { Panel, primaryButton } from './parts';
import { ShareLink } from './ShareLink';

export const AdminInvite: React.FC = () => {
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const create = async () => {
    setBusy(true);
    setError('');
    try {
      const { token } = await bffFetch<{ token: string }>('/admin/invite-generate', { method: 'POST' });
      setLink(`${window.location.origin}/accept-invite#token=${token}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel
      title="Invite a new admin"
      note="An admin sees every customer's name, phone and address, and can remove technicians. Send the link only to someone you trust with that. It works once, for 48 hours."
      action={
        <button type="button" className={primaryButton} disabled={busy} onClick={() => void create()}>
          {busy ? 'Making the link' : link ? 'Make another link' : 'Make an invite link'}
        </button>
      }
    >
      {error && <AuthNote tone="error">{error}</AuthNote>}
      {link && <ShareLink key={link} link={link} label="Admin invite link" message="You are invited to help run Nivaro. Open this link to set up your admin account:" />}
    </Panel>
  );
};
