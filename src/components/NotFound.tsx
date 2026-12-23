import React, { useEffect } from 'react';

interface NotFoundProps {
  onGoHome?: () => void;
}

export const NotFound: React.FC<NotFoundProps> = ({ onGoHome }) => {
  useEffect(() => {
    document.title = 'Page not found | Nivaro';
  }, []);

  const handleHomeClick = () => {
    if (onGoHome) {
      onGoHome();
    } else {
      window.location.href = '/';
    }
  };

  return (
    <main className="min-h-screen bg-canvas flex flex-col items-center justify-center p-4 text-center">
      <div className="max-w-lg w-full bg-surface rounded-2xl border border-hairline p-8 sm:p-12">
        
        {/* Nivaro logo on its white backing */}
        <div className="h-14 px-5 py-2.5 rounded-2xl nv-logo-plate shadow-subtle flex items-center justify-center mx-auto mb-6 w-fit">
          <img
            src="/brand/nivaro-logo-horizontal.png"
            alt="Nivaro"
            className="h-9 w-auto object-contain"
            width={643}
            height={160}
          />
        </div>

        {/* Headline */}
        <h1 className="text-2xl sm:text-3xl font-semibold text-ink mb-3">
          We can't find that page
        </h1>

        {/* Description */}
        <p className="text-sm text-ink mb-8 leading-relaxed max-w-md mx-auto">
          The link may be old or mistyped.
        </p>

        {/* Back Button */}
        <div className="flex flex-col sm:flex-row gap-3.5 justify-center">
          <button
            type="button"
            onClick={handleHomeClick}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-semibold text-sm transition-colors cursor-pointer min-h-[44px]"
          >
            <span>Go to home page</span>
          </button>
          
          <button
            type="button"
            onClick={() => window.history.back()}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-surface-subtle hover:bg-surface-subtle text-ink border border-hairline font-semibold text-sm transition-colors min-h-[44px]"
          >
            <span>Go back</span>
          </button>
        </div>

      </div>
    </main>
  );
};
