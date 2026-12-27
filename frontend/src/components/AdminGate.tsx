import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { authService, type AppAuthUser } from '../services/authService';
import { supabase } from '../services/supabase';
import { useSeo } from '../lib/seo';
import { NOT_FOUND_META } from '../lib/pageMeta';
import { NotFound } from './NotFound';
import { PageSkeleton } from './ui/Skeleton';

const AdminDashboard = lazy(() => import('./AdminDashboard').then((m) => ({ default: m.AdminDashboard })));

interface AdminGateProps {
  /** Opened from a password reset email. Anyone with such a link may set their password here. */
  recovery: boolean;
  onGoHome: () => void;
}

/**
 * Everyone except an admin gets the ordinary not-found page, and never downloads the dashboard.
 * The server decides who is an admin (/api/me). The data behind it is protected again by the API and by RLS.
 */
export const AdminGate: React.FC<AdminGateProps> = ({ recovery, onGoHome }) => {
  const [state, setState] = useState<'checking' | 'hidden' | 'unknown' | AppAuthUser>('checking');
  const [attempt, setAttempt] = useState(0);
  const wasOpen = useRef(false);
  // The reset screen signs the person out when it finishes, so it must not vanish halfway.
  const [resetting] = useState(recovery);

  useEffect(() => {
    if (resetting) return;
    let current = true;
    let latest = 0;
    const check = async (user: AppAuthUser | null) => {
      const mine = ++latest;
      const answer = user ? await authService.checkAdmin(user) : 'no';
      if (!current || mine !== latest) return;
      // Logged out, or the session ended, while the dashboard was open.
      if (!user && wasOpen.current) return window.location.assign('/login/email');
      if (answer === 'yes') wasOpen.current = true;
      setState((before) => {
        if (user && answer === 'yes') return user;
        // A dropped connection does not close a dashboard that is already open.
        if (answer === 'unknown') return typeof before === 'object' ? before : 'unknown';
        return 'hidden';
      });
    };
    const stop = authService.subscribe((user) => void check(user));
    void supabase.auth.getSession().then(({ data }) => {
      if (current && !data.session && !authService.getCurrentUser()) setState('hidden');
    });
    return () => {
      current = false;
      stop();
    };
  }, [resetting, attempt]);

  const open = resetting || typeof state === 'object';
  useSeo(open ? { title: 'Nivaro | Account Access', path: '/', noindex: true } : NOT_FOUND_META);

  if (open) {
    return (
      <Suspense fallback={<PageSkeleton variant="dashboard" />}>
        <AdminDashboard user={typeof state === 'object' ? state : null} onBackToHome={onGoHome} />
      </Suspense>
    );
  }
  if (state === 'checking') return <div className="min-h-screen bg-canvas" />;
  if (state === 'unknown') {
    return (
      <main className="min-h-screen bg-canvas flex flex-col items-center justify-center gap-5 p-4 text-center">
        <p role="alert" className="text-lg text-ink">This page did not load. Check your internet and try again.</p>
        <button
          type="button"
          onClick={() => {
            setState('checking');
            setAttempt((n) => n + 1);
          }}
          className="min-h-[48px] px-6 rounded-full bg-primary hover:bg-primary-hover text-on-primary text-base font-semibold cursor-pointer"
        >
          Try again
        </button>
      </main>
    );
  }
  return <NotFound onGoHome={onGoHome} />;
};
