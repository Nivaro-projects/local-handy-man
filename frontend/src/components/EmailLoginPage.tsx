import React, { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { authService, isSupabaseConfigured } from '../services/authService';
import { AuthShell } from './auth/AuthShell';
import { AuthNote, OutlineField, SecretField } from './auth/AuthFields';

const submitClass =
  'nv-push w-full h-[54px] px-6 rounded-full bg-primary hover:bg-primary-hover text-on-primary text-lg font-semibold cursor-pointer flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed';
const linkClass =
  'py-2 text-base font-medium text-ink underline underline-offset-4 decoration-hairline hover:decoration-ink cursor-pointer';

/** Email and password log in. Nothing on it, including its errors, says who it is for. */
export const EmailLoginPage: React.FC = () => {
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState('');

  const leaving = useRef(false);
  const enter = () => {
    if (leaving.current) return;
    leaving.current = true;
    window.location.assign('/admin');
  };

  // Already logged in: go straight through.
  useEffect(() => {
    let current = true;
    const stop = authService.subscribe((user) => {
      if (!user) return;
      void authService.checkAdmin(user).then((answer) => {
        if (current && answer === 'yes') enter();
      });
    });
    return () => {
      current = false;
      stop();
    };
  }, []);

  const switchTo = (next: 'login' | 'forgot') => {
    setMode(next);
    setError('');
    setSent('');
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    setSent('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('Enter a valid email address.');
    if (mode === 'login' && !password) return setError('Enter your password.');
    setBusy(true);
    try {
      if (mode === 'login') {
        await authService.loginAdmin(email, password);
        enter();
        return;
      }
      await authService.sendAdminPasswordReset(email);
      setSent(`If ${email.trim()} has an account, a link to set a new password is on its way. Not there in 5 minutes? Check spam, then try again after an hour.`);
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  };

  return (
    <AuthShell
      scene="customer"
      footer={<p>Use a mobile number? <a href="/login" className={linkClass}>Log in with your number</a></p>}
    >
      <h1 className="text-[40px] sm:text-5xl font-semibold leading-[1.05]">
        {mode === 'login' ? 'Log in with email' : 'Reset your password'}
      </h1>
      <p className="mt-3 text-lg text-ink-secondary leading-snug">
        {mode === 'login' ? 'Use the email and password on your account.' : 'We email you a link to set a new one.'}
      </p>

      <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
        <div>
          <label htmlFor="login-email" className="nv-label">Email address</label>
          <OutlineField>
            <input
              id="login-email"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError('');
              }}
              placeholder="you@example.com"
              autoComplete="username"
              required
              aria-invalid={!!error}
              aria-describedby={error ? 'email-login-error' : undefined}
            />
          </OutlineField>
        </div>
        {mode === 'login' && (
          <SecretField
            id="login-password"
            label="Password"
            value={password}
            onChange={(v) => {
              setPassword(v);
              setError('');
            }}
            shown={shown}
            onShownChange={setShown}
            autoComplete="current-password"
            placeholder="Your password"
            invalid={!!error}
            describedBy={error ? 'email-login-error' : undefined}
          />
        )}
        {!isSupabaseConfigured() && <AuthNote tone="ok">Log in is not available right now.</AuthNote>}
        {error && <AuthNote tone="error" id="email-login-error">{error}</AuthNote>}
        {sent && <AuthNote tone="ok">{sent}</AuthNote>}
        <button type="submit" disabled={busy || !isSupabaseConfigured()} className={submitClass}>
          {busy && <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />}
          <span>{mode === 'login' ? (busy ? 'Logging in' : 'Log in') : busy ? 'Sending link' : 'Email me a link'}</span>
        </button>
        <button type="button" onClick={() => switchTo(mode === 'login' ? 'forgot' : 'login')} className={linkClass}>
          {mode === 'login' ? 'Forgot password?' : 'Back to log in'}
        </button>
      </form>
    </AuthShell>
  );
};
