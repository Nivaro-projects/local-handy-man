import { Component, ErrorInfo, ReactNode } from 'react';
import { RotateCcw, Home } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught application error:', error, errorInfo);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleGoHome = () => {
    window.location.href = '/';
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-canvas flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-surface-elevated rounded-2xl border border-hairline shadow-hover p-8 text-center">
            
            {/* Nivaro logo on its white backing */}
            <div className="h-14 px-5 py-2.5 rounded-2xl nv-logo-plate shadow-subtle flex items-center justify-center mx-auto mb-5 w-fit">
              <img
                src="/brand/nivaro-logo-horizontal.png"
                alt="Nivaro"
                className="h-9 w-auto object-contain"
                width={643}
                height={160}
              />
            </div>

            <h1 className="text-2xl font-semibold text-ink mb-2">
              This page stopped working
            </h1>

            <p className="text-sm text-ink-secondary mb-6 leading-relaxed">
              Reload to try again. Bookings you already sent are saved.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-primary hover:bg-primary-hover text-on-primary font-semibold text-sm transition-colors cursor-pointer min-h-[44px]"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Reload</span>
              </button>
              <button
                type="button"
                onClick={this.handleGoHome}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-ink border border-hairline hover:bg-surface-subtle font-semibold text-sm transition-colors cursor-pointer min-h-[44px]"
              >
                <Home className="w-4 h-4 text-ink-secondary" aria-hidden="true" />
                <span>Go to home page</span>
              </button>
            </div>

          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
