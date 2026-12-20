"use client";

import React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface Props {
  name: string;
  children: React.ReactNode;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="rounded-lg border border-[var(--rose-border)] bg-[var(--rose-soft)] p-4 text-xs">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-bold text-[var(--rose)]">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Component Error ({this.props.name})</span>
            </div>
            <button
              type="button"
              onClick={() => this.setState({ error: null })}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" /> Retry
            </button>
          </div>
          <p className="mt-1.5 font-mono-num text-[11px] text-[var(--ink-secondary)]">
            {this.state.error.message}
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}
