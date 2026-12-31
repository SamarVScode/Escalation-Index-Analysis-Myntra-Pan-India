"use client";

import React, { createContext, Suspense, useCallback, useContext, useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useIsFetching } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";

export type TransitionKind = "nav" | "filter" | "refresh";

interface PendingTransition {
  label: string;
  sublabel?: string;
  kind: TransitionKind;
  originKey: string;
  startedAt: number;
  committed: boolean;
}

interface NavigationProgressCtxValue {
  pending: PendingTransition | null;
  activeMainFetching: number;
  startTransition: (label: string, kind?: TransitionKind, sublabel?: string) => void;
  clearTransition: () => void;
}

const NavigationProgressCtx = createContext<NavigationProgressCtxValue>({
  pending: null,
  activeMainFetching: 0,
  startTransition: () => {},
  clearTransition: () => {},
});

export function useNavigationProgress() {
  return useContext(NavigationProgressCtx);
}

const ROUTE_LABEL_MAP: Array<[string, string]> = [
  ["/overview", "Overview"],
  ["/regions/", "Region profile"],
  ["/regions", "Regions"],
  ["/cl/", "CL profile"],
  ["/cl", "CL View"],
  ["/al/", "AL profile"],
  ["/al", "AL View"],
  ["/source-dc/", "Source DC profile"],
  ["/source-dc", "Source DCs"],
  ["/dexters/", "Dexter profile"],
  ["/dexters", "Dexters"],
  ["/hubs/", "Dexter profile"],
  ["/hubs", "Dexters"],
  ["/agents/profile/", "Agent profile"],
  ["/agents/", "Agent profile"],
  ["/agents", "Agents"],
  ["/cat3/", "Category 3 profile"],
  ["/cat3", "Category 3"],
  ["/weekly", "Weekly Matrix"],
  ["/tickets", "Tickets"],
  ["/backlog", "Backlog"],
  ["/hygiene", "Hygiene"],
  ["/diagnostics", "Diagnostics"],
];

function inferNavLabel(pathname: string): { label: string; sublabel: string } {
  for (const [prefix, name] of ROUTE_LABEL_MAP) {
    if (prefix.endsWith("/") && pathname.startsWith(prefix)) {
      const seg = pathname.slice(prefix.length).split("/")[0] || "";
      let decoded = seg;
      try {
        decoded = decodeURIComponent(seg);
      } catch {
        // keep raw segment
      }
      if (decoded && prefix === "/agents/" && ["al", "cl", "dexter", "region", "source-dc"].includes(decoded)) {
        return { label: "Loading Agents...", sublabel: "Fetching latest records from database..." };
      }
      if (decoded) {
        return {
          label: `Loading ${name}: ${decoded}`,
          sublabel: "Fetching profile metrics from database...",
        };
      }
    }
    if (!prefix.endsWith("/") && (pathname === prefix || pathname.startsWith(`${prefix}/`))) {
      return {
        label: `Loading ${name}...`,
        sublabel: "Fetching latest records from database...",
      };
    }
  }
  return { label: "Loading view...", sublabel: "Fetching latest records from database..." };
}

function NavigationObserver({
  pending,
  setPending,
  onFetchingChange,
}: {
  pending: PendingTransition | null;
  setPending: React.Dispatch<React.SetStateAction<PendingTransition | null>>;
  onFetchingChange: (count: number) => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentKey = `${pathname}${searchParams.toString() ? `?${searchParams.toString()}` : ""}`;

  // Track all foreground ["esc"] queries (exclude periodic health pings & silent inline widgets like omni-search typing / PeriodEiStrip)
  const activeMainFetching = useIsFetching({
    queryKey: ["esc"],
    predicate: (q) => {
      if (q.queryKey[1] === "health") return false;
      const meta = q.meta as { silent?: boolean } | undefined;
      return meta?.silent !== true;
    },
  });

  const settleTimerRef = useRef<number | null>(null);
  const safetyTimerRef = useRef<number | null>(null);
  const lastNavClickRef = useRef<{ url: string; at: number } | null>(null);

  useEffect(() => {
    onFetchingChange(activeMainFetching);
  }, [activeMainFetching, onFetchingChange]);

  // Mark transition as committed as soon as route/query changes
  useEffect(() => {
    // Allow navigating back to a previous URL once route has settled at a new URL
    if (lastNavClickRef.current && lastNavClickRef.current.url !== currentKey) {
      lastNavClickRef.current = null;
    }
    if (!pending) return;
    if (!pending.committed && currentKey !== pending.originKey) {
      setPending((prev) => (prev ? { ...prev, committed: true } : prev));
    }
  }, [currentKey, pending, setPending]);

  // Clear transition cleanly once committed (for nav) and foreground queries have settled
  useEffect(() => {
    if (settleTimerRef.current) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
    if (!pending) return;

    const readyToCheck = pending.kind === "refresh" ? true : pending.committed;
    if (!readyToCheck) return;

    if (activeMainFetching === 0) {
      // Wait briefly so Next.js route commit + React Query fetch kickoff never races
      const elapsed = Date.now() - pending.startedAt;
      const minWait = pending.kind === "filter" ? 180 : 120;
      const delay = Math.max(100, minWait - elapsed);
      settleTimerRef.current = window.setTimeout(() => {
        setPending(null);
      }, delay);
    }

    return () => {
      if (settleTimerRef.current) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
    };
  }, [pending, activeMainFetching, setPending]);

  // Hard safety timeout so overlay can never hang forever
  useEffect(() => {
    if (safetyTimerRef.current) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
    if (!pending) return;
    safetyTimerRef.current = window.setTimeout(() => {
      setPending(null);
    }, 20_000);
    return () => {
      if (safetyTimerRef.current) {
        window.clearTimeout(safetyTimerRef.current);
        safetyTimerRef.current = null;
      }
    };
  }, [pending, setPending]);

  // Global capture listener: trigger loader INSTANTLY (0ms) when clicking ANY internal link
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = (e.target as HTMLElement | null)?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.hasAttribute("download")) return;
      if (anchor.target && anchor.target !== "_self") return;
      const rawHref = anchor.getAttribute("href");
      if (
        !rawHref ||
        rawHref.startsWith("#") ||
        rawHref.startsWith("mailto:") ||
        rawHref.startsWith("tel:") ||
        rawHref.startsWith("blob:") ||
        rawHref.startsWith("data:") ||
        rawHref.startsWith("javascript:")
      ) {
        return;
      }
      try {
        const nextUrl = new URL(anchor.href, window.location.href);
        if (nextUrl.protocol !== "http:" && nextUrl.protocol !== "https:") return;
        if (nextUrl.origin !== window.location.origin) return;
        const cur = window.location.pathname + window.location.search;
        const next = nextUrl.pathname + nextUrl.search;
        // Ignore clicks on the already-active route/query so Next.js doesn't re-request the server
        if (next === cur) {
          e.preventDefault();
          return;
        }
        // Ignore rapid repeat clicks on the same destination while navigation is already in flight
        const now = Date.now();
        if (
          lastNavClickRef.current &&
          lastNavClickRef.current.url === next &&
          now - lastNavClickRef.current.at < 1500
        ) {
          e.preventDefault();
          return;
        }
        lastNavClickRef.current = { url: next, at: now };
        const { label, sublabel } = inferNavLabel(nextUrl.pathname);
        setPending({
          label,
          sublabel,
          kind: "nav",
          originKey: cur,
          startedAt: now,
          committed: false,
        });
      } catch {
        // ignore invalid href
      }
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, [setPending]);

  return null;
}

export function NavigationProgressProvider({ children }: { children: React.ReactNode }) {
  const [pending, setPending] = useState<PendingTransition | null>(null);
  const [activeMainFetching, setActiveMainFetching] = useState(0);

  const startTransition = useCallback((label: string, kind: TransitionKind = "nav", sublabel?: string) => {
    const originKey =
      typeof window !== "undefined" ? window.location.pathname + window.location.search : "";
    setPending({
      label,
      sublabel:
        sublabel ||
        (kind === "filter"
          ? "Updating metrics from database..."
          : "Fetching latest records from database..."),
      kind,
      originKey,
      startedAt: Date.now(),
      committed: false,
    });
  }, []);

  const clearTransition = useCallback(() => {
    setPending(null);
  }, []);

  return (
    <NavigationProgressCtx.Provider value={{ pending, activeMainFetching, startTransition, clearTransition }}>
      <Suspense fallback={null}>
        <NavigationObserver
          pending={pending}
          setPending={setPending}
          onFetchingChange={setActiveMainFetching}
        />
      </Suspense>
      {children}
    </NavigationProgressCtx.Provider>
  );
}

/** Slim top progress bar visible during route/filter transitions and foreground fetches. */
export function NavigationProgress() {
  const { pending, activeMainFetching } = useNavigationProgress();
  if (!pending && activeMainFetching === 0) return null;

  return (
    <div
      role="progressbar"
      aria-label={pending?.label || "Loading data"}
      className="pointer-events-none fixed left-0 right-0 top-0 z-[100] h-[3px] overflow-hidden bg-[var(--accent-soft)]"
    >
      <div className="h-full w-1/3 bg-[var(--accent)] animate-[navSlide_0.9s_cubic-bezier(0.4,0,0.2,1)_infinite]" />
    </div>
  );
}

/**
 * Full content-area loader rendered inside `<main>` (keeps sidebar & header visible and clickable).
 * Replaces stale screen immediately whenever any nav button, preset (1D/1W/2W/...), date, filter,
 * or search item is clicked — and stays until foreground database queries resolve.
 */
export function ContentLoaderOverlay() {
  const { pending } = useNavigationProgress();
  if (!pending) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="absolute inset-0 z-30 flex justify-center bg-[var(--bg-canvas)]/92 backdrop-blur-[3px] transition-opacity"
    >
      <div className="sticky top-[32vh] flex h-fit min-w-[260px] max-w-[90vw] flex-col items-center gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-6 py-5 text-center shadow-[var(--shadow-elevated)]">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--accent-soft)]">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--accent)]" />
        </div>
        <div className="space-y-1">
          <div className="text-[13.5px] font-extrabold tracking-tight text-[var(--ink-primary)]">
            {pending.label}
          </div>
          <div className="text-[11.5px] font-medium text-[var(--ink-muted)]">
            {pending.sublabel || "Fetching latest records from database..."}
          </div>
        </div>
        <div className="h-1 w-40 overflow-hidden rounded-full bg-[var(--accent-soft)]">
          <div className="h-full w-2/5 rounded-full bg-[var(--accent)] animate-[navSlide_0.9s_cubic-bezier(0.4,0,0.2,1)_infinite]" />
        </div>
      </div>
    </div>
  );
}
