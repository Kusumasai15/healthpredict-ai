import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
  resetKey?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('HealthPredict AI UI Error:', error, errorInfo);
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  handleReset = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-[60vh] bg-[#F8F7FC] dark:bg-[#090d16] text-[#342C50] dark:text-slate-100 flex items-center justify-center p-6">
        <div
          role="alert"
          className="max-w-lg w-full bg-white dark:bg-slate-900 border border-[#E7E2F0] dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-5 shadow-[0_4px_20px_rgba(52,44,80,0.06)] dark:shadow-sm"
        >
          <div className="flex items-start gap-3.5">
            <ShieldAlert className="w-6 h-6 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1.5">
              <h1 className="text-lg font-semibold text-[#342C50] dark:text-slate-100">
                Unable to render this view
              </h1>
              <p className="text-sm text-[#625B73] dark:text-slate-400 leading-relaxed">
                HealthPredict AI encountered an unexpected client error while loading this screen.
              </p>
              {this.state.errorMessage && (
                <p className="text-xs font-mono text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 rounded-md px-3 py-2 break-words">
                  {this.state.errorMessage}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={this.handleReset}
              className="interactive-btn inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#7661B5] hover:bg-[#644FA3] dark:bg-blue-700 dark:hover:bg-blue-800 rounded-lg"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>Try Again</span>
            </button>
            <button
              type="button"
              onClick={() => window.location.assign('/')}
              className="interactive-btn px-4 py-2 text-sm font-medium text-[#342C50] dark:text-slate-200 border border-[#E7E2F0] dark:border-slate-700 hover:bg-[#F0ECF9] dark:hover:bg-slate-800 rounded-lg"
            >
              Return Home
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="interactive-btn px-4 py-2 text-sm font-medium text-[#625B73] dark:text-slate-400 hover:text-[#342C50] dark:hover:text-slate-100"
            >
              Reload Page
            </button>
          </div>
        </div>
      </div>
    );
  }
}
