import React, { useState, useEffect } from 'react';
import { bffFetch } from '../lib/bffClient';
import { authService } from '../services/authService';

export const AcceptInvitePage: React.FC<{ onBackToHome?: () => void }> = ({ onBackToHome }) => {
  const [token, setToken] = useState<string>('');
  const [status, setStatus] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [loggedIn, setLoggedIn] = useState<boolean>(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setToken(params.get('token') || '');
    authService.subscribe((u) => setLoggedIn(!!u));
  }, []);

  const handleAccept = async () => {
    setLoading(true);
    setStatus('');
    try {
      await bffFetch('/admin/accept-invite', { method: 'POST', body: { token } });
      setStatus('You are now an admin. Redirecting...');
      setTimeout(() => {
        window.history.pushState({}, '', '/admin');
        window.location.reload();
      }, 1500);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Failed to accept invite.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-surface-elevated rounded-2xl border border-hairline shadow-subtle p-6 sm:p-8 space-y-5">
        <h1 className="text-xl font-semibold text-ink ">
          Admin invite
        </h1>
        {!loggedIn ? (
          <p className="text-sm text-ink-secondary">
            Please sign in or create an account to accept this invite. Your invite token is preserved in the URL.
          </p>
        ) : (
          <>
            <p className="text-sm text-ink-secondary">
              You have been invited to join as an Admin.
            </p>
            <button
              type="button"
              onClick={handleAccept}
              disabled={loading || !token}
              className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-medium text-sm transition-colors cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Accepting...' : 'Accept Invite'}
            </button>
          </>
        )}
        {status && <p className="text-xs text-ink">{status}</p>}
        {onBackToHome && (
          <button
            type="button"
            onClick={onBackToHome}
            className="text-xs font-medium text-ink-secondary hover:text-ink cursor-pointer"
          >
            Back to home
          </button>
        )}
      </div>
    </div>
  );
};

export default AcceptInvitePage;
