"use client";

import React, { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RotateCcw, ShieldAlert } from "lucide-react";

interface SectionErrorBoundaryProps {
  children: ReactNode;
  fallbackCode?: string;
  sectionTitle?: string;
  onEscalate?: (info: { code: string; message: string; section: string }) => void;
  className?: string;
}

interface SectionErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/**
 * Granular Component & Route Fault Isolation Boundary.
 * Keeps individual widget, analytics, gallery, or queue crashes strictly contained
 * so the rest of CXVRE continues running without cascading downtime.
 */
export class SectionErrorBoundary extends Component<
  SectionErrorBoundaryProps,
  SectionErrorBoundaryState
> {
  constructor(props: SectionErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: "",
    };
  }

  static getDerivedStateFromError(error: Error): SectionErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || "Unexpected component interruption.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    const code = this.props.fallbackCode || "CXV-UI-402";
    console.error(`[${code}] Isolated section error (${this.props.sectionTitle || "Section"}):`, {
      message: error.message,
      componentStack: info.componentStack?.slice(0, 400),
    });
  }

  handleRetry = (): void => {
    this.setState({ hasError: false, errorMessage: "" });
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const code = this.props.fallbackCode || "CXV-UI-402";
    const section = this.props.sectionTitle || "This section";

    return (
      <div
        role="alert"
        className={`rounded-3xl border border-amber-200/80 dark:border-amber-800/40 bg-amber-50/60 dark:bg-amber-950/20 p-6 sm:p-8 text-stone-800 dark:text-stone-200 space-y-4 ${this.props.className || ""}`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-stone-900 dark:text-white">
                {section} hit a temporary interruption
              </h3>
              <p className="text-xs text-stone-600 dark:text-stone-400 mt-0.5 leading-relaxed">
                Other parts of the page remain fully operational. You can retry loading this section now.
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-white/80 dark:bg-black/30 border border-amber-300/70 dark:border-amber-700/50 text-[11px] font-mono font-semibold text-amber-800 dark:text-amber-300">
            {code}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={this.handleRetry}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-stone-900 dark:bg-white text-white dark:text-stone-900 text-xs font-semibold hover:opacity-90 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Retry Section
          </button>

          {this.props.onEscalate && (
            <button
              type="button"
              onClick={() =>
                this.props.onEscalate?.({
                  code,
                  message: this.state.errorMessage,
                  section,
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-stone-300 dark:border-white/15 bg-white dark:bg-[#1A1918] text-stone-700 dark:text-stone-200 text-xs font-medium hover:border-[#C26D53] transition"
            >
              <ShieldAlert className="w-3.5 h-3.5 text-[#C26D53]" />
              Escalate to IT Department
            </button>
          )}
        </div>
      </div>
    );
  }
}

