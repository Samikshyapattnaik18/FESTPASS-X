import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import type { FirestoreErrorInfo } from '../lib/firebase';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  detail?: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    try {
      const parsed = JSON.parse(error.message) as Partial<FirestoreErrorInfo>;
      if (parsed && parsed.error && parsed.operationType) {
        return {
          hasError: true,
          message: `Firestore ${parsed.operationType} error on ${parsed.path || 'database'}.`,
          detail: parsed.error,
        };
      }
    } catch {
      // Standard React error
    }
    return {
      hasError: true,
      message: error.message || 'An unexpected application error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#060B17] p-6 text-slate-100">
          <div className="max-w-lg rounded-xl border border-red-500/30 bg-[#0D1526] p-8 text-center">
            <AlertTriangle className="mx-auto h-10 w-10 text-red-400" />
            <h1 className="mt-4 font-display text-xl font-bold text-slate-50">
              Something went wrong
            </h1>
            <p className="mt-2 text-sm text-slate-300">{this.state.message}</p>
            {this.state.detail && (
              <p className="mt-2 font-mono text-xs text-slate-400">{this.state.detail}</p>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg bg-cyan-500 px-5 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
            >
              <RefreshCw className="h-4 w-4" />
              Reload FESTPASS X
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
