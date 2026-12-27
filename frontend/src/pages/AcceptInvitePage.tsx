import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AuthShell } from '../components/auth/AuthShell';
import { AuthNote, OutlineField, SecretField } from '../components/auth/AuthFields';
import { BffError, bffFetch } from '../lib/bffClient';
import { newPasswordProblem } from '../lib/newPassword';
import { supabase } from '../services/supabase';

const readToken = () =>
  new URLSearchParams(window.location.hash.slice(1)).get('token')
  ?? new URLSearchParams(window.location.search).get('token')
  ?? '';

const submitClass =
  'nv-push w-full h-[54px] px-6 rounded-full bg-primary hover:bg-primary-hover text-on-primary text-lg font-semibold cursor-pointer flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed';
const linkClass = 'py-2 text-base font-medium text-ink underline underline-offset-4 decoration-hairline hover:decoration-ink cursor-pointer';

/** Opened from an admin's invite link. Works for someone new and for someone who already has an account. */
export const AcceptInvitePage: React.FC<{ onBackToHome?: () => void }> = ({ onBackToHome }) => {
  const [token] = useState(readToken);
  /** undefined while we look. null: nobody is logged in here. */
  const [signedInAs, setSignedInAs] = useState<string | null | undefined>(undefined);
  const [hasAccount, setHasAccount] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [shown, setShown] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      const user = data.session?.user;
      setSignedInAs(user ? (user.email?.endsWith('@phone.nivaro.internal') ? 'a phone number account' : user.email ?? 'another account') : null);
    });
  }, []);

  const accept = (body: Record<string, string> = {}) =>
    bffFetch('/admin/accept-invite', { method: 'POST', body: { token, ...body } });
  const logIn = async () => {
    const { error: wrong } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (wrong) throw new Error('That email and password do not match. Try again.');
  };

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await work();
      // A full load, so the admin page starts from the new account.
      window.location.assign('/admin');
    } catch (err) {
      if (err instanceof BffError && err.code === 'EMAIL_EXISTS') setHasAccount(true);
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasAccount && name.trim().length < 2) return setError('Enter your name.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('Enter a valid email address.');
    const problem = hasAccount ? (password ? null : 'Enter your password.') : newPasswordProblem(password);
    if (problem) return setError(problem);
    void run(async () => {
      if (hasAccount) {
        await logIn();
        await accept();
      } else {
        await accept({ fullName: name.trim(), email: email.trim(), password });
        await logIn();
      }
    });
  };

  const useOther = async () => {
    await supabase.auth.signOut({ scope: 'local' });
    setSignedInAs(null);
    setError('');
  };

  return (
    <AuthShell
      scene="admin"
      footer={onBackToHome && <button type="button" onClick={onBackToHome} className={linkClass}>Back to public website</button>}
    >
      <h1 className="text-[40px] sm:text-5xl font-semibold leading-[1.05]">Join as an admin</h1>
      {!token ? (
        <AuthNote tone="error" className="mt-6">This invite link is incomplete. Copy the whole link and open it again.</AuthNote>
      ) : signedInAs === undefined ? (
        <p role="status" className="mt-6 text-lg text-ink-secondary">Opening your invite</p>
      ) : signedInAs ? (
        <div className="mt-3 space-y-5">
          <p className="text-lg text-ink-secondary leading-snug">You are logged in with {signedInAs}. Use this account for admin work?</p>
          {error && <AuthNote tone="error">{error}</AuthNote>}
          <button type="button" className={submitClass} disabled={busy} onClick={() => void run(() => accept())}>
            {busy && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />} Accept with this account
          </button>
          <button type="button" className={linkClass} disabled={busy} onClick={() => void useOther()}>Use a different account</button>
        </div>
      ) : (
        <>
          <p className="mt-3 text-lg text-ink-secondary leading-snug">
            {hasAccount ? 'Log in with the account you already have.' : 'Choose the email and password you will log in with.'}
          </p>
          <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
            {!hasAccount && (
              <div>
                <label htmlFor="invite-name" className="nv-label">Your name</label>
                <OutlineField>
                  <input id="invite-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} />
                </OutlineField>
              </div>
            )}
            <div>
              <label htmlFor="invite-email" className="nv-label">Email</label>
              <OutlineField>
                <input id="invite-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
              </OutlineField>
              {!hasAccount && <p className="mt-2 text-base text-ink-secondary">Check the spelling. Password resets go to this address.</p>}
            </div>
            <SecretField
              key={hasAccount ? 'old' : 'new'}
              id="invite-password"
              label={hasAccount ? 'Password' : 'New password'}
              value={password}
              onChange={setPassword}
              shown={shown}
              onShownChange={setShown}
              autoComplete={hasAccount ? 'current-password' : 'new-password'}
            />
            {error && <AuthNote tone="error">{error}</AuthNote>}
            <button type="submit" disabled={busy} className={submitClass}>
              {busy && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
              {hasAccount ? 'Log in and accept' : 'Create admin account'}
            </button>
            <button type="button" className={linkClass} onClick={() => { setHasAccount(!hasAccount); setError(''); }}>
              {hasAccount ? 'I need a new account' : 'I already have an account with an email and password'}
            </button>
          </form>
        </>
      )}
    </AuthShell>
  );
};

export default AcceptInvitePage;
