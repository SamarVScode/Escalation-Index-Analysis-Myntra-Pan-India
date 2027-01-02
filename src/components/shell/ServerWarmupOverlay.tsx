"use client";

import React, { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Coffee, Loader2, RefreshCw, X } from "lucide-react";
import { useToast } from "@/components/providers/AppProviders";
import type { HealthStatusPayload } from "@/lib/api/hooks";

const SERVER_BEEN_LIVE_STORAGE_KEY = "esc_server_been_live";

interface ServerWarmupOverlayProps {
  healthData?: HealthStatusPayload;
  isLoading: boolean;
  onRetry: () => void;
}

/**
 * Displays a wake-up loader on initial cold boot whenever the upstream Render
 * free-tier server is sleeping (!ok or >2s initial probe). Once the server has
 * responded ok at least once, never mounts the blocking overlay again — instead
 * surfaces a small non-blocking status pill after 2+ consecutive failed probes.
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
  const [hasBeenLive, setHasBeenLive] = useState(false);
  const [consecutiveFailures, setConsecutiveFailures] = useState(0);
  const [pillDismissed, setPillDismissed] = useState(false);

  const wasLiveRef = useRef(false);
  const wasBlockedRef = useRef(false);
  const prevHealthRef = useRef<HealthStatusPayload | undefined>(undefined);

  // Hydrate prior live status from sessionStorage so hard reloads show the non-blocking pill instead of blocking overlay
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(SERVER_BEEN_LIVE_STORAGE_KEY) === "1") {
        wasLiveRef.current = true;
        setHasBeenLive(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const isLive = Boolean(healthData?.ok);
  const isSleeping = Boolean(healthData && !healthData.ok);

  const showWarmupOverlay =
    !hasBeenLive && !dismissed && !isLive && (isSleeping || (isLoading && slowBoot));
  const showReconnectingPill =
    hasBeenLive && !isLive && !pillDismissed && consecutiveFailures >= 2;

  // Track health probe transitions: lock out blocking overlay forever once live,
  // and count consecutive failures after live for the non-blocking pill.
  useEffect(() => {
    if (!healthData) return;
    if (healthData === prevHealthRef.current) return;
    prevHealthRef.current = healthData;

    if (healthData.ok) {
      wasLiveRef.current = true;
      setHasBeenLive(true);
      try {
        window.sessionStorage.setItem(SERVER_BEEN_LIVE_STORAGE_KEY, "1");
      } catch {
        // ignore storage errors
      }
      setConsecutiveFailures(0);
      setPillDismissed(false);
      setSlowBoot(false);
      if (wasBlockedRef.current) {
        wasBlockedRef.current = false;
        showToast("Analytics server is live — loading dashboard data!", "emerald");
        queryClient.invalidateQueries({
          queryKey: ["esc"],
          predicate: (q) => q.state.status === "error" || !q.state.data,
        });
      }
    } else if (wasLiveRef.current) {
      setConsecutiveFailures((c) => {
        const next = c + 1;
        if (next >= 2) {
          wasBlockedRef.current = true;
        }
        return next;
      });
    } else {
      wasBlockedRef.current = true;
    }
  }, [healthData, queryClient, showToast]);

  // If initial cold-boot health check takes longer than 2s, surface the wake-up loader
  useEffect(() => {
    if (isLive || hasBeenLive) {
      setSlowBoot(false);
      return;
    }
    const timer = setTimeout(() => setSlowBoot(true), 2000);
    return () => clearTimeout(timer);
  }, [isLive, hasBeenLive]);

  // Live elapsed timer while initial cold-boot overlay is visible
  useEffect(() => {
    if (!showWarmupOverlay) {
      setElapsedSec(0);
      return;
    }
    const iv = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(iv);
  }, [showWarmupOverlay]);

  if (showReconnectingPill) {
    return (
      <div
        className="fixed bottom-4 right-4 z-[900] pointer-events-auto flex items-center gap-2.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 shadow-lg"
        role="status"
        aria-live="polite"
      >
        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--accent)]" />
        <span className="text-[11.5px] font-semibold text-[var(--ink-primary)] whitespace-nowrap">
          Reconnecting to server...
        </span>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-[10.5px] font-bold text-[var(--accent)] hover:opacity-90 cursor-pointer"
        >
          <RefreshCw className="h-3 w-3" />
          Retry
        </button>
        <button
          type="button"
          onClick={() => setPillDismissed(true)}
          aria-label="Dismiss reconnect status"
          className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] cursor-pointer"
        >
          <X className="h-3 w-3" />
        </button>
      </div>
    );
  }

  if (!showWarmupOverlay) return null;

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
