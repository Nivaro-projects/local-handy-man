import React, { useCallback, useEffect, useState } from 'react';
import { ChevronRight, Loader2 } from 'lucide-react';
import { accountService, type AccountProfile, type AccountScope } from '../../services/accountService';
import { startOtpWidget } from '../../services/msg91Service';
import { newPasswordProblem } from '../../lib/newPassword';
import { AuthNote, CodeField, OutlineField, SecretField } from '../auth/AuthFields';
import { Popup } from '../ui/Popup';

type Field = 'fullName' | 'username' | 'phone' | 'email' | 'password' | 'delete';

const TITLES: Record<Field, string> = {
  fullName: 'Change your name',
  username: 'Change your username',
  phone: 'Change your phone number',
  email: 'Change your email',
  password: 'Change your password',
  delete: 'Delete your account?',
};

interface AccountSettingsProps {
  scope: AccountScope;
  onSaved?: (profile: AccountProfile) => void;
  /** Called after a customer's account is gone. Only customers can delete their own account here. */
  onDeleted?: () => void;
  /** The technician's page puts its own rows after the contact details, and more sections before the password. */
  layout?: { details: React.ReactNode; middle: React.ReactNode; end: React.ReactNode };
}

/** One line of settings. Without an action it only shows a value. */
export const SettingsRow: React.FC<{ label: string; value: string; action?: string; onClick?: () => void }> = ({ label, value, action, onClick }) => {
  const text = (
    <span className="flex-1 min-w-0">
      <span className="block text-base text-ink-secondary leading-snug">{label}</span>
      <span className="block text-lg font-medium leading-snug break-words">{value || 'Not added'}</span>
    </span>
  );
  return (
    <li className="border-b border-hairline">
      {action ? (
        <button
          type="button"
          onClick={onClick}
          disabled={!onClick}
          className="w-full min-h-[72px] py-3 px-1 flex items-center gap-4 text-left cursor-pointer hover:bg-surface-subtle"
        >
          {text}
          <span className="text-base font-medium underline underline-offset-4 decoration-hairline">{action}</span>
          <ChevronRight className="w-5 h-5 text-ink-secondary shrink-0" aria-hidden="true" />
        </button>
      ) : (
        <div className="min-h-[72px] py-3 px-1 flex items-center">{text}</div>
      )}
    </li>
  );
};

const formatPhone = (p: string) => (p.length === 10 ? `+91 ${p.slice(0, 5)} ${p.slice(5)}` : '');

export const AccountSettings: React.FC<AccountSettingsProps> = ({ scope, onSaved, onDeleted, layout }) => {
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [loadError, setLoadError] = useState('');
  const [field, setField] = useState<Field | null>(null);
  const [notice, setNotice] = useState('');

  const load = useCallback(() => {
    setLoadError('');
    accountService
      .load(scope)
      .then(setProfile)
      .catch((err) => setLoadError((err as Error).message || 'We could not load your details.'));
  }, [scope]);
  useEffect(load, [load]);
  useEffect(startOtpWidget, []);

  const finish = (next: AccountProfile | null, message: string) => {
    if (next) {
      setProfile(next);
      onSaved?.(next);
    }
    setField(null);
    setNotice(message);
  };

  // The technician's page keeps its other rows, such as Log out, while these load or fail.
  const waiting = loadError ? (
    <div className="space-y-3">
      <AuthNote tone="error">{loadError}</AuthNote>
      <button type="button" onClick={load} className="min-h-[44px] text-lg font-medium underline underline-offset-4 cursor-pointer">
        Try again
      </button>
    </div>
  ) : !profile ? (
    <p role="status" className="flex items-center gap-3 py-6 text-lg text-ink-secondary">
      <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> Loading your details
    </p>
  ) : null;
  if (waiting && !layout) return waiting;

  const row = (id: Field, label: string, value: string) => (
    <SettingsRow key={id} label={label} value={value} action={value ? 'Change' : 'Add'} onClick={() => { setNotice(''); setField(id); }} />
  );
  const password = profile && (profile.emailByLink || scope === 'technician') ? row('password', 'Password', '••••••••') : null;

  return (
    <div>
      {notice && <AuthNote tone="ok" className="mb-4">{notice}</AuthNote>}
      {waiting}
      <ul className="border-t border-hairline">
        {profile && (
          <>
            {row('fullName', 'Name', profile.fullName)}
            {row('username', 'Username', profile.username)}
            {row('phone', layout ? 'Phone number, confirmed' : 'Phone number', formatPhone(profile.phone))}
            {row('email', 'Email', profile.email)}
          </>
        )}
        {layout ? layout.details : password}
      </ul>
      {layout && (
        <>
          {layout.middle}
          <ul className="border-t border-hairline">
            {password}
            {layout.end}
          </ul>
        </>
      )}
      {onDeleted && (
        <button
          type="button"
          onClick={() => { setNotice(''); setField('delete'); }}
          className="mt-6 min-h-[44px] px-1 text-lg font-medium underline underline-offset-4 decoration-hairline hover:decoration-ink cursor-pointer"
        >
          Delete my account
        </button>
      )}
      {field && profile && (
        <EditPopup
          key={field}
          field={field}
          scope={scope}
          profile={profile}
          onClose={() => setField(null)}
          onDone={finish}
          onDeleted={onDeleted}
        />
      )}
    </div>
  );
};

interface EditPopupProps {
  field: Field;
  scope: AccountScope;
  profile: AccountProfile;
  onClose: () => void;
  onDone: (profile: AccountProfile | null, message: string) => void;
  onDeleted?: () => void;
}

const EditPopup: React.FC<EditPopupProps> = ({ field, scope, profile, onClose, onDone, onDeleted }) => {
  const [value, setValue] = useState(field === 'password' || field === 'delete' ? '' : profile[field]);
  const [current, setCurrent] = useState('');
  const [shown, setShown] = useState<'current' | 'next' | null>(null);
  const [code, setCode] = useState('');
  const [sent, setSent] = useState<{ to: string; reqId?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // A new number is checked with a code sent to it. A new email on an SMS account, with a code to its number.
  const codeTo = field === 'phone' ? value : (field === 'email' || field === 'password') && !profile.emailByLink ? profile.phone : null;
  const needsCode = codeTo !== null;

  const sendCode = async () => {
    if (!/^[6-9]\d{9}$/.test(codeTo ?? '')) {
      throw new Error(field === 'phone' ? 'Enter a 10-digit mobile number.' : 'Add your phone number first, so we can send you a code.');
    }
    if (field === 'phone' && value === profile.phone) throw new Error('This is already your number.');
    if (field === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) throw new Error('Enter a full email address.');
    const weak = field === 'password' && newPasswordProblem(value);
    if (weak) throw new Error(weak);
    setSent({ to: codeTo!, reqId: await accountService.sendCode(codeTo!) });
    setCode('');
  };

  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (err) {
      setError((err as Error).message || 'That was not saved. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (needsCode && !sent) return sendCode();
    if (needsCode && code.length !== 6) throw new Error('Enter the 6-digit code from the SMS.');
    switch (field) {
      case 'fullName':
        return onDone(await accountService.save(scope, { fullName: value }), 'Name saved.');
      case 'username':
        return onDone(await accountService.save(scope, { username: value }), 'Username saved.');
      case 'phone':
        return onDone(
          await accountService.changePhone(scope, value, code, sent?.reqId),
          scope === 'admin' ? 'Phone number saved.' : 'Phone number saved. Log in with the new number from now on.'
        );
      case 'email':
        if (needsCode) {
          return onDone(await accountService.changeEmailWithCode(scope, value, code, sent?.reqId), 'Email saved.');
        }
        await accountService.requestEmailLink(value);
        return onDone(null, `We sent a link to ${value.trim()}. Your email changes after you open it. If a link also reaches your old email, open that one too.`);
      case 'password':
        if (needsCode) {
          return onDone(await accountService.changePasswordWithCode(value, code, sent?.reqId), 'Password changed.');
        }
        await accountService.changePassword(profile.email, current, value);
        return onDone(null, 'Password changed.');
      case 'delete':
        await accountService.deleteCustomer();
        return onDeleted?.();
    }
  };

  const submitLabel =
    field === 'delete' ? 'Delete account'
      : needsCode && !sent ? 'Send code'
        : field === 'email' && !needsCode ? 'Send link'
          : 'Save';
  const blocked = busy || (field === 'delete' ? value !== 'DELETE' : !value.trim() && field !== 'username') || (field === 'password' && !needsCode && !current);

  return (
    <Popup open size="form" onClose={() => !busy && onClose()} title={TITLES[field]}>
      <form
        noValidate
        className="mt-5 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!blocked) void run(save);
        }}
      >
        {field === 'delete' && (
          <div className="space-y-2 text-lg text-ink-secondary leading-snug">
            <p>Your name, phone number, email and addresses are removed. Open bookings are cancelled. This cannot be undone.</p>
            <p>We keep a record of finished jobs and payments without your details. Messages you sent to support also stay.</p>
          </div>
        )}
        {field === 'password' && !needsCode && (
          <SecretField
            id="account-current-password" label="Current password" value={current} onChange={setCurrent}
            shown={shown === 'current'} onShownChange={(s) => setShown(s ? 'current' : null)}
            autoComplete="current-password" disabled={busy} autoFocus
          />
        )}
        {field === 'password' && !sent ? (
          <SecretField
            id="account-new-password" label="New password" value={value} onChange={setValue}
            shown={shown === 'next'} onShownChange={(s) => setShown(s ? 'next' : null)}
            autoComplete="new-password" disabled={busy}
          />
        ) : !sent ? (
          <div>
            <label htmlFor="account-value" className="nv-label">
              {field === 'delete' ? 'Type DELETE to confirm' : field === 'phone' ? 'New number' : field === 'email' ? 'New email' : field === 'username' ? 'Username' : 'Name'}
            </label>
            <OutlineField>
              {field === 'phone' && <span className="mr-2 text-lg font-medium" aria-hidden="true">+91</span>}
              <input
                id="account-value"
                type={field === 'phone' ? 'tel' : field === 'email' ? 'email' : 'text'}
                inputMode={field === 'phone' ? 'numeric' : undefined}
                autoComplete={field === 'phone' ? 'tel-national' : field === 'email' ? 'email' : field === 'fullName' ? 'name' : 'off'}
                autoCapitalize={field === 'fullName' ? 'words' : 'none'}
                spellCheck={false}
                autoFocus
                maxLength={field === 'phone' ? 10 : field === 'email' ? 254 : field === 'username' ? 24 : 80}
                value={value}
                disabled={busy}
                aria-invalid={!!error || undefined}
                aria-describedby={error ? 'account-error' : 'account-hint'}
                onChange={(e) => {
                  setError('');
                  setValue(
                    field === 'phone' ? e.target.value.replace(/\D/g, '')
                      : field === 'username' ? e.target.value.toLowerCase().replace(/[^a-z0-9._]/g, '')
                        : e.target.value
                  );
                }}
              />
            </OutlineField>
            <p id="account-hint" className="nv-hint">
              {field === 'username' ? '3 to 24 small letters, numbers, dots or underscores.'
                : field === 'phone' ? 'We send a code to this number to check it is yours.'
                  : field === 'email' && needsCode ? `We send a code to ${formatPhone(profile.phone)} to check it is you.`
                    : field === 'email' ? 'We send a link to this address to check it is yours.' : null}
            </p>
          </div>
        ) : (
          <div>
            <label htmlFor="account-code" className="nv-label">Code sent to {formatPhone(sent.to)}</label>
            <CodeField id="account-code" value={code} onChange={(v) => { setError(''); setCode(v); }} disabled={busy} invalid={!!error} describedBy={error ? 'account-error' : undefined} autoFocus />
            <div className="mt-2 flex justify-between gap-4 text-base font-medium">
              <button type="button" disabled={busy} onClick={() => { setSent(null); setError(''); }} className="min-h-[44px] underline underline-offset-4 decoration-hairline cursor-pointer">
                {field === 'phone' ? 'Change number' : field === 'email' ? 'Change email' : 'Change password'}
              </button>
              <button type="button" disabled={busy} onClick={() => void run(sendCode)} className="min-h-[44px] underline underline-offset-4 decoration-hairline cursor-pointer">
                Send again
              </button>
            </div>
          </div>
        )}
        {error && <AuthNote tone="error" id="account-error">{error}</AuthNote>}
        <div className="grid grid-cols-2 gap-3 pt-2">
          <button type="button" disabled={busy} onClick={onClose} className="h-[52px] rounded-full border border-hairline text-lg font-medium cursor-pointer hover:bg-surface-subtle">
            Cancel
          </button>
          <button type="submit" disabled={blocked} className="h-[52px] rounded-full bg-primary hover:bg-primary-hover text-on-primary text-lg font-semibold cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed">
            {busy && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
            {submitLabel}
          </button>
        </div>
      </form>
    </Popup>
  );
};
