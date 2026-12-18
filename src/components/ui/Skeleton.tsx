import React from 'react';

interface SkeletonProps {
  className?: string;
}

export const Skeleton: React.FC<SkeletonProps> = ({ className = '' }) => (
  <div
    aria-hidden="true"
    className={`rounded-xl bg-[#E5E5EA] dark:bg-[#2C2C2E] nivaro-shimmer ${className}`}
  />
);

export type PageSkeletonVariant = 'home' | 'services' | 'dashboard' | 'table';

interface PageSkeletonProps {
  variant?: PageSkeletonVariant;
}

export const PageSkeleton: React.FC<PageSkeletonProps> = ({ variant = 'home' }) => {
  if (variant === 'table') {
    return (
      <div role="status" aria-label="Loading table" className="space-y-3 p-4">
        <Skeleton className="h-9 w-56" />
        {[1, 2, 3, 4].map((row) => (
          <Skeleton key={row} className="h-12 w-full rounded-lg" />
        ))}
      </div>
    );
  }

  if (variant === 'dashboard') {
    return (
      <div role="status" aria-label="Loading dashboard" className="min-h-screen bg-canvas p-6 sm:p-10">
        <div className="max-w-7xl mx-auto space-y-6">
          <div className="flex items-center justify-between gap-4">
            <Skeleton className="h-10 w-44" />
            <Skeleton className="h-10 w-28 rounded-full" />
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-24 w-full rounded-2xl" />
            ))}
          </div>
          <div className="space-y-3 pt-2">
            {[1, 2, 3, 4].map((row) => (
              <Skeleton key={row} className="h-14 w-full rounded-xl" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div role="status" aria-label="Loading page" className="min-h-screen bg-canvas">
      <div className="border-b border-hairline px-4 sm:px-6 lg:px-8 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <Skeleton className="h-9 w-28" />
          <div className="hidden md:flex gap-4">
            <Skeleton className="h-5 w-16" />
            <Skeleton className="h-5 w-16" />
            <Skeleton className="h-5 w-20" />
          </div>
          <Skeleton className="h-9 w-24 rounded-full" />
        </div>
      </div>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <Skeleton className="h-12 w-5/6" />
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-24 w-full rounded-2xl" />
          </div>
          <div className="lg:col-span-5">
            <Skeleton className="h-[320px] w-full rounded-3xl" />
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Skeleton className="h-64 w-full rounded-3xl" />
          <Skeleton className="h-64 w-full rounded-3xl" />
        </div>
        {variant === 'services' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-20 w-full rounded-2xl" />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
