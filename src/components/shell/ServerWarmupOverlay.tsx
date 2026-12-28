"use client";

import React, { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Coffee, Loader2, RefreshCw } from "lucide-react";
import { useToast } from "@/components/providers/AppProviders";
import type { HealthStatusPayload } from "@/lib/api/hooks";

interface ServerWarmupOverlayProps {
  healthData?: HealthStatusPayload;
  isLoading: boolean;
  onRetry: () => void;
}

/**
 * Displays a crisp, non-alarming wake-up loader whenever the upstream Render
 * free-tier server is sleeping / cold-starting (either !ok or >1.2s initial probe).
 * Clears automatically and fires a toast + query refresh once the server is live.
 */
export function ServerWarmupOverlay({
  healthData,
  isLoading,
  onRetry,
}: ServerWarmupOverlayProps) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const [elapsedSec, setElapsedSec] = useState(0);
  const [slowBoot, setSlowBoot] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const wasBlockedRef = useRef(false);

  const isLive = Boolean(healthData?.ok);
  const isSleeping = Boolean(healthData && !healthData.ok);
  const shouldShow = !dismissed && !isLive && (isSleeping || (isLoading && slowBoot));

  // If initial health check takes longer than 1.2s, surface the wake-up loader
  useEffect(() => {
    if (isLive) {
      setSlowBoot(false);
      return;
    }
    const timer = setTimeout(() => setSlowBoot(true), 1200);
    return () => clearTimeout(timer);
  }, [isLive]);

  // Live elapsed timer while sleeping/booting; only mark wasBlocked when server actually returned !ok
  useEffect(() => {
    if (isSleeping) {
      wasBlockedRef.current = true;
    }
    if (!shouldShow) {
      setElapsedSec(0);
      return;
    }
    const iv = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(iv);
  }, [shouldShow, isSleeping]);

  // When server recovers from actual sleep (!ok -> ok), retry only failed or empty queries
  useEffect(() => {
    if (isLive && wasBlockedRef.current) {
      wasBlockedRef.current = false;
      setDismissed(false);
      showToast("Analytics server is live — loading dashboard data!", "emerald");
      queryClient.invalidateQueries({
        queryKey: ["esc"],
        predicate: (q) => q.state.status === "error" || !q.state.data,
      });
    }
  }, [isLive, queryClient, showToast]);

  if (!shouldShow) return null;

  const statusHeadline =
    elapsedSec >= 25
      ? "Almost there — finalizing server startup..."
      : elapsedSec >= 10
      ? "Waking up Render analytics engine..."
      : "Connecting to analytics server...";

  const statusDetail =
    "The free-tier backend sleeps after inactivity. Cold start usually takes 20–45 seconds — retrying automatically.";

  return (
    <div
      className="fixed inset-0 z-[1100] flex items-center justify-center bg-[var(--bg-canvas)]/88 p-4 backdrop-blur-sm"
      role="status"
      aria-live="polite"
    >
      <div className="w-full max-w-md rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-6 shadow-2xl">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
            <Coffee className="h-5 w-5 animate-pulse" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" />
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--accent)]">
                Server Cold Start
              </span>
            </div>
            <h2 className="mt-1 text-[15px] font-extrabold text-[var(--ink-primary)]">
              {statusHeadline}
            </h2>
            <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--ink-muted)]">
              {statusDetail}
            </p>
          </div>
        </div>

        {/* Progress bar & timer */}
        <div className="mt-5 space-y-2">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
            <div
              className="h-full rounded-full bg-[var(--accent)] transition-all duration-700"
              style={{ width: `${Math.min(94, Math.max(12, Math.round((elapsedSec / 45) * 100)))}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono-num text-[var(--ink-faint)]">
            <span>Elapsed: {elapsedSec}s</span>
            <span>Auto-checking every 3s</span>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3.5">
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="text-[11px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            Continue in background
          </button>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--accent)] hover:opacity-90 cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Check Now
          </button>
        </div>
      </div>
    </div>
  );
}
