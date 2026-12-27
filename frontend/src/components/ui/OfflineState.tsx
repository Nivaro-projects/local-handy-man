import React from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';
import { PageSkeleton, PageSkeletonVariant } from './Skeleton';

interface OfflineBannerProps {
  message?: string | null;
  isRetrying: boolean;
  onRetry: () => void;
  variant?: PageSkeletonVariant;
}

export const OfflineBanner: React.FC<OfflineBannerProps> = ({
  message,
  isRetrying,
  onRetry,
  variant = 'home',
}) => {
  if (isRetrying) {
    return <PageSkeleton variant={variant} />;
  }

  return (
    <div
      role="alert"
      className="bg-surface-elevated border-b border-hairline px-4 sm:px-6 py-4"
    >
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <WifiOff className="w-5 h-5 text-ink-secondary shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="text-sm font-semibold text-ink">You&rsquo;re currently offline</p>
            <p className="text-xs text-ink-secondary">
              {message || 'Check your internet connection and try again.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onRetry}
          disabled={isRetrying}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-ink text-surface text-xs font-semibold hover:opacity-90 disabled:opacity-60 cursor-pointer min-h-[38px]"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Retry</span>
        </button>
      </div>
    </div>
  );
};
