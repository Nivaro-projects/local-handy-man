import React from 'react';
import { AlertCircle, WifiOff, ExternalLink } from 'lucide-react';
import { getSupabaseConfigStatus, isSupabaseCircuitOpen } from '../services/supabase';

export const SupabaseStatusBanner: React.FC = () => {
  const status = getSupabaseConfigStatus();
  const circuitOpen = isSupabaseCircuitOpen();

  // Don't show banner if everything is configured and working
  if (status.isConfigured && !circuitOpen) {
    return null;
  }

  const messages = [];
  
  if (!status.isConfigured) {
    messages.push(
      <div key="not-configured" className="flex items-center gap-2">
        <AlertCircle className="w-4 h-4 flex-shrink-0" />
        <span>
          <strong>Supabase not configured:</strong> Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your environment variables to enable authentication and real-time features.
        </span>
      </div>
    );
  }

  if (circuitOpen) {
    messages.push(
      <div key="circuit-open" className="flex items-center gap-2">
        <WifiOff className="w-4 h-4 flex-shrink-0" />
        <span>
          <strong>Service temporarily unavailable:</strong> Too many connection failures. The system will retry automatically in 30 seconds.
        </span>
      </div>
    );
  }

  if (messages.length === 0) return null;

  return (
    <div 
      className="fixed top-0 left-0 right-0 z-50 bg-status-warning-soft border-b border-hairline px-4 py-2 sm:py-3 animate-in slide-in-from-top-2 duration-300"
      role="status"
      aria-live="polite"
    >
      <div className="max-w-7xl mx-auto">
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1 space-y-1.5 text-xs sm:text-sm text-status-warning-text">
            {messages}
            {!status.isConfigured && (
              <div className="flex items-center gap-2 mt-1">
                <ExternalLink className="w-3.5 h-3.5 flex-shrink-0" />
                <a 
                  href="https://supabase.com/docs/guides/getting-started" 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="text-status-warning-text underline hover:text-status-warning-text font-medium"
                >
                  Learn how to configure Supabase
                </a>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('dismiss-supabase-banner'))}
            className="flex-shrink-0 p-1.5 text-status-warning-text hover:text-status-warning-text hover:bg-status-warning-soft rounded-lg transition-colors"
            aria-label="Dismiss Supabase status banner"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
};

export default SupabaseStatusBanner;
