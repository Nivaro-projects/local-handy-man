import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw, Home } from 'lucide-react';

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
            
            {/* Official Nivaro Wordmark on Dark Backing */}
            <div className="h-14 px-5 py-2.5 rounded-2xl bg-black border border-[#1D1D1F]/30 shadow-sm flex items-center justify-center mx-auto mb-5 w-fit">
              <img
                src="/brand/nivaro-logo.png"
                alt="Nivaro"
                className="h-9 w-auto object-contain"
                width={1024}
                height={342}
              />
            </div>

            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FF3B30]/5 text-[#FF3B30] text-xs font-semibold mb-3 border border-[#FF3B30]/20">
              <AlertTriangle className="w-3.5 h-3.5 text-[#FF3B30]" aria-hidden="true" />
              <span>Unexpected Issue</span>
            </div>

            <h1 className="text-2xl font-semibold text-[#1D1D1F] mb-2">
              Something Needs Repair!
            </h1>

            <p className="text-sm text-[#6E6E73] mb-6 leading-relaxed">
              We encountered an unexpected glitch while rendering the page. Don't worry, your data is safe.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-primary hover:bg-primary-hover text-on-primary font-semibold text-sm shadow-subtle transition-all cursor-pointer min-h-[44px]"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Reload Page</span>
              </button>
              <button
                type="button"
                onClick={this.handleGoHome}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-status-success/10 hover:bg-status-success/20 text-ink border border-status-success/25 font-semibold text-sm transition-all cursor-pointer min-h-[44px]"
              >
                <Home className="w-4 h-4 text-[#34C759]" aria-hidden="true" />
                <span>Back to Homepage</span>
              </button>
            </div>

          </div>
        </div>
      );
    }

    return this.props.children;
  }
}






