"use client";

import React, { createContext, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useIsFetching } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";

export type TransitionKind = "nav" | "filter" | "refresh";

export interface NavHistoryEntry {
  href: string;
  label: string;
}

interface PendingTransition {
  label: string;
  sublabel?: string;
  kind: TransitionKind;
  originKey: string;
  targetUrl?: string;
  startedAt: number;
  committed: boolean;
}

interface NavigationActionsCtxValue {
  startTransition: (label: string, kind?: TransitionKind, sublabel?: string, targetUrl?: string) => void;
  clearTransition: () => void;
  goBack: (fallbackHref: string) => void;
}

interface NavigationStateCtxValue {
  pending: PendingTransition | null;
  activeMainFetching: number;
  previousEntry: NavHistoryEntry | null;
}

const NavigationActionsCtx = createContext<NavigationActionsCtxValue>({
  startTransition: () => {},
  clearTransition: () => {},
  goBack: () => {},
});

const NavigationHistoryCtx = createContext<NavHistoryEntry | null>(null);

const NavigationStateCtx = createContext<NavigationStateCtxValue>({
  pending: null,
  activeMainFetching: 0,
  previousEntry: null,
});

export function useNavigationActions(): NavigationActionsCtxValue {
  return useContext(NavigationActionsCtx);
}

export function usePreviousEntry(): NavHistoryEntry | null {
  return useContext(NavigationHistoryCtx);
}

export function useNavigationProgress() {
  const state = useContext(NavigationStateCtx);
  const actions = useContext(NavigationActionsCtx);
  return useMemo(() => ({ ...state, ...actions }), [state, actions]);
}

const NAV_STACK_STORAGE_KEY = "esc_nav_stack";
const NAV_STACK_MAX = 25;
const AGENT_SUBDIRS = new Set(["al", "cl", "dexter", "region", "source-dc"]);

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
  ["/diagnostics", "Diagnostics"],
];

function decodeSafe(seg: string): string {
  try {
    return decodeURIComponent(seg);
  } catch {
    return seg;
  }
}

function getPathnameFromHref(href: string): string {
  const idx = href.indexOf("?");
  return idx >= 0 ? href.slice(0, idx) : href;
}

function normalizeRouteKey(rawUrl: string): string {
  if (!rawUrl) return "";
  try {
    const u = new URL(rawUrl, "http://local");
    let pathname = u.pathname;
    try {
      pathname = decodeURIComponent(pathname);
    } catch {
      // keep raw pathname if malformed percent encoding
    }
    const sortedEntries = Array.from(u.searchParams.entries()).sort((a, b) =>
      a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])
    );
    const sortedSearch = new URLSearchParams(sortedEntries).toString();
    return `${pathname}${sortedSearch ? `?${sortedSearch}` : ""}`;
  } catch {
    return rawUrl.split("#")[0];
  }
}

function readPersistedNavStack(): NavHistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.sessionStorage.getItem(NAV_STACK_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is NavHistoryEntry =>
          Boolean(item && typeof item.href === "string" && typeof item.label === "string")
      )
      .slice(-NAV_STACK_MAX);
  } catch {
    return [];
  }
}

function persistNavStack(stack: NavHistoryEntry[]) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(NAV_STACK_STORAGE_KEY, JSON.stringify(stack.slice(-NAV_STACK_MAX)));
  } catch {
    // ignore storage quota errors
  }
}

function deriveReadableLabel(pathname: string, search?: string): string {
  const sp = search ? new URLSearchParams(search) : null;
  if (pathname === "/" || pathname === "/overview" || pathname.startsWith("/overview/")) return "Overview";
  if (pathname.startsWith("/regions/")) {
    const seg = decodeSafe(pathname.slice("/regions/".length).split("/")[0] || "");
    return seg ? `${seg} Region` : "Regions";
  }
  if (pathname === "/regions") return "Regions";
  if (pathname.startsWith("/cl/")) {
    const seg = decodeSafe(pathname.slice("/cl/".length).split("/")[0] || "");
    return seg ? `CL: ${seg}` : "CL View";
  }
  if (pathname === "/cl") return "CL View";
  if (pathname.startsWith("/al/")) {
    const seg = decodeSafe(pathname.slice("/al/".length).split("/")[0] || "");
    return seg ? `AL: ${seg}` : "AL View";
  }
  if (pathname === "/al") return "AL View";
  if (pathname.startsWith("/source-dc/")) {
    const seg = decodeSafe(pathname.slice("/source-dc/".length).split("/")[0] || "");
    return seg ? `${seg} Source DC` : "Source DCs";
  }
  if (pathname === "/source-dc") return "Source DCs";
  if (pathname.startsWith("/dexters/")) {
    const seg = decodeSafe(pathname.slice("/dexters/".length).split("/")[0] || "");
    return seg ? `${seg} Dexter` : "Dexters";
  }
  if (pathname === "/dexters") return "Dexters";
  if (pathname.startsWith("/hubs/")) {
    const seg = decodeSafe(pathname.slice("/hubs/".length).split("/")[0] || "");
    return seg ? `${seg} Dexter` : "Dexters";
  }
  if (pathname === "/hubs") return "Dexters";
  if (pathname.startsWith("/agents/profile/")) {
    const seg = decodeSafe(pathname.slice("/agents/profile/".length).split("/")[0] || "");
    const nameParam = sp?.get("name")?.trim();
    return nameParam ? `Agent: ${nameParam}` : seg ? `Agent: ${seg}` : "Agents";
  }
  if (pathname.startsWith("/agents/")) {
    const seg = decodeSafe(pathname.slice("/agents/".length).split("/")[0] || "");
    if (!seg || AGENT_SUBDIRS.has(seg)) return "Agents";
    const nameParam = sp?.get("name")?.trim();
    return nameParam ? `Agent: ${nameParam}` : `Agent: ${seg}`;
  }
  if (pathname === "/agents") return "Agents";
  if (pathname.startsWith("/cat3/")) {
    const seg = decodeSafe(pathname.slice("/cat3/".length).split("/")[0] || "");
    return seg ? `Cat 3: ${seg}` : "Category 3";
  }
  if (pathname === "/cat3") return "Category 3";
  if (pathname === "/weekly" || pathname.startsWith("/weekly/")) return "Weekly Matrix";
  if (pathname === "/diagnostics" || pathname.startsWith("/diagnostics/")) return "Diagnostics";
  return "Overview";
}

function inferNavLabel(pathname: string): { label: string; sublabel: string } {
  for (const [prefix, name] of ROUTE_LABEL_MAP) {
    if (prefix.endsWith("/") && pathname.startsWith(prefix)) {
      const seg = pathname.slice(prefix.length).split("/")[0] || "";
      const decoded = decodeSafe(seg);
      if (decoded && prefix === "/agents/" && AGENT_SUBDIRS.has(decoded)) {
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
  navStackRef,
  isGoingBackRef,
  onPreviousEntryChange,
}: {
  pending: PendingTransition | null;
  setPending: React.Dispatch<React.SetStateAction<PendingTransition | null>>;
  onFetchingChange: (count: number) => void;
  navStackRef: React.MutableRefObject<NavHistoryEntry[]>;
  isGoingBackRef: React.MutableRefObject<boolean>;
  onPreviousEntryChange: (entry: NavHistoryEntry | null) => void;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchStr = searchParams.toString();
  const currentKey = `${pathname}${searchStr ? `?${searchStr}` : ""}`;
  const normalizedCurrentKey = normalizeRouteKey(currentKey);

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
  const hydratedRef = useRef(false);

  useEffect(() => {
    onFetchingChange(activeMainFetching);
  }, [activeMainFetching, onFetchingChange]);

  // Maintain persistent in-app navigation history stack
  useEffect(() => {
    if (!hydratedRef.current) {
      hydratedRef.current = true;
      navStackRef.current = readPersistedNavStack();
    }

    const label = deriveReadableLabel(pathname, searchStr);
    const stack = navStackRef.current;

    if (isGoingBackRef.current) {
      isGoingBackRef.current = false;
      if (stack.length > 0 && getPathnameFromHref(stack[stack.length - 1].href) === pathname) {
        stack[stack.length - 1] = { href: currentKey, label };
      } else if (stack.length === 0) {
        stack.push({ href: currentKey, label });
      }
      persistNavStack(stack);
      onPreviousEntryChange(stack.length >= 2 ? stack[stack.length - 2] : null);
      return;
    }

    const top = stack[stack.length - 1];
    if (top && getPathnameFromHref(top.href) === pathname) {
      // Same pathname (e.g. ?tab= or filter update): update top entry in place without pushing duplicate
      if (top.href !== currentKey || top.label !== label) {
        stack[stack.length - 1] = { href: currentKey, label };
        persistNavStack(stack);
      }
    } else {
      stack.push({ href: currentKey, label });
      if (stack.length > NAV_STACK_MAX) {
        stack.splice(0, stack.length - NAV_STACK_MAX);
      }
      persistNavStack(stack);
    }

    onPreviousEntryChange(stack.length >= 2 ? stack[stack.length - 2] : null);
  }, [pathname, searchStr, currentKey, navStackRef, isGoingBackRef, onPreviousEntryChange]);

  // Mark transition as committed as soon as route/query changes (handles redirects & encoding differences)
  useEffect(() => {
    // Allow navigating back to a previous URL once route has settled at a new URL
    if (lastNavClickRef.current && lastNavClickRef.current.url !== normalizedCurrentKey) {
      lastNavClickRef.current = null;
    }
    if (!pending || pending.committed) return;
    if (
      normalizedCurrentKey !== pending.originKey ||
      (pending.targetUrl && normalizedCurrentKey === pending.targetUrl)
    ) {
      setPending((prev) =>
        prev && prev.originKey === pending.originKey ? { ...prev, committed: true } : prev
      );
    }
  }, [normalizedCurrentKey, pending, setPending]);

  // Clear transition promptly once committed (never freeze <main> waiting on secondary waterfalls)
  useEffect(() => {
    if (settleTimerRef.current) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
    if (!pending) return;

    if (pending.kind === "refresh") {
      if (activeMainFetching === 0) {
        const elapsed = Date.now() - pending.startedAt;
        const delay = Math.max(80, 120 - elapsed);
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
    }

    if (pending.committed) {
      settleTimerRef.current = window.setTimeout(() => {
        setPending(null);
      }, 0);
    }

    return () => {
      if (settleTimerRef.current) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
    };
  }, [pending, activeMainFetching, setPending]);

  // Hard safety timeout (2.5s) so uncommitted overlay can never hang
  useEffect(() => {
    if (safetyTimerRef.current) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
    if (!pending) return;
    safetyTimerRef.current = window.setTimeout(() => {
      setPending(null);
    }, 2_500);
    return () => {
      if (safetyTimerRef.current) {
        window.clearTimeout(safetyTimerRef.current);
        safetyTimerRef.current = null;
      }
    };
  }, [pending, setPending]);

  // Global capture listener: trigger loader instantly when clicking ANY internal link
  // (runs before Next.js <Link> calls e.preventDefault() during React delegation)
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = (e.target as HTMLElement | null)?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.hasAttribute("download") || anchor.hasAttribute("data-no-nav-loader")) return;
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
        const curPathSearch = window.location.pathname + window.location.search;
        const nextPathSearch = nextUrl.pathname + nextUrl.search;
        const curNorm = normalizeRouteKey(curPathSearch);
        const nextNorm = normalizeRouteKey(nextPathSearch);
        const cur = curPathSearch + window.location.hash;
        const next = nextPathSearch + nextUrl.hash;
        // Ignore clicks on the already-active route/query/hash so Next.js doesn't re-request the server
        if (next === cur) {
          e.preventDefault();
          return;
        }
        // Hash-only navigation stays on the same page — don't show the content loader overlay
        if (nextNorm === curNorm) {
          return;
        }
        // Ignore rapid repeat clicks on the same destination while navigation is already in flight
        const now = Date.now();
        if (
          lastNavClickRef.current &&
          lastNavClickRef.current.url === nextNorm &&
          now - lastNavClickRef.current.at < 450
        ) {
          e.preventDefault();
          return;
        }
        lastNavClickRef.current = { url: nextNorm, at: now };
        const { label, sublabel } = inferNavLabel(nextUrl.pathname);
        setPending({
          label,
          sublabel,
          kind: "nav",
          originKey: curNorm,
          targetUrl: nextNorm,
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
  const router = useRouter();
  const [pending, setPending] = useState<PendingTransition | null>(null);
  const [activeMainFetching, setActiveMainFetching] = useState(0);
  const [previousEntry, setPreviousEntry] = useState<NavHistoryEntry | null>(null);
  const navStackRef = useRef<NavHistoryEntry[]>([]);
  const isGoingBackRef = useRef(false);

  const startTransition = useCallback(
    (label: string, kind: TransitionKind = "nav", sublabel?: string, targetUrl?: string) => {
      const originKey =
        typeof window !== "undefined"
          ? normalizeRouteKey(window.location.pathname + window.location.search)
          : "";
      setPending({
        label,
        sublabel:
          sublabel ||
          (kind === "filter"
            ? "Updating metrics from database..."
            : "Fetching latest records from database..."),
        kind,
        originKey,
        targetUrl: targetUrl ? normalizeRouteKey(targetUrl) : undefined,
        startedAt: Date.now(),
        committed: false,
      });
    },
    []
  );

  const clearTransition = useCallback(() => {
    setPending(null);
  }, []);

  const goBack = useCallback(
    (fallbackHref: string) => {
      const curPathname = typeof window !== "undefined" ? window.location.pathname : "";
      const curPathSearch =
        typeof window !== "undefined" ? window.location.pathname + window.location.search : "";
      const stack = navStackRef.current;

      // Pop the page we are leaving (and any consecutive duplicates with the same pathname)
      while (stack.length > 0 && getPathnameFromHref(stack[stack.length - 1].href) === curPathname) {
        stack.pop();
      }

      const target = stack.length > 0 ? stack[stack.length - 1] : null;
      const targetHref = target ? target.href : fallbackHref;
      const targetPathSearch = targetHref.split("#")[0];
      persistNavStack(stack);
      setPreviousEntry(stack.length >= 2 ? stack[stack.length - 2] : null);
      if (normalizeRouteKey(targetPathSearch) === normalizeRouteKey(curPathSearch)) {
        setPending(null);
        return;
      }
      setPending(null);
      isGoingBackRef.current = true;
      const { label, sublabel } = inferNavLabel(getPathnameFromHref(targetPathSearch));
      startTransition(label, "nav", sublabel, targetPathSearch);
      router.push(targetHref);
    },
    [router, startTransition]
  );

  const actionsValue = useMemo<NavigationActionsCtxValue>(
    () => ({ startTransition, clearTransition, goBack }),
    [startTransition, clearTransition, goBack]
  );

  const stateValue = useMemo<NavigationStateCtxValue>(
    () => ({ pending, activeMainFetching, previousEntry }),
    [pending, activeMainFetching, previousEntry]
  );

  return (
    <NavigationActionsCtx.Provider value={actionsValue}>
      <NavigationHistoryCtx.Provider value={previousEntry}>
        <NavigationStateCtx.Provider value={stateValue}>
          <Suspense fallback={null}>
            <NavigationObserver
              pending={pending}
              setPending={setPending}
              onFetchingChange={setActiveMainFetching}
              navStackRef={navStackRef}
              isGoingBackRef={isGoingBackRef}
              onPreviousEntryChange={setPreviousEntry}
            />
          </Suspense>
          {children}
        </NavigationStateCtx.Provider>
      </NavigationHistoryCtx.Provider>
    </NavigationActionsCtx.Provider>
  );
}

/** Slim top progress bar visible during route/filter transitions and foreground fetches. */
export function NavigationProgress() {
  const { pending, activeMainFetching } = useContext(NavigationStateCtx);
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
 * Non-blocking content-area loader rendered inside `<main>` (keeps sidebar, header & clicks responsive).
 * Shown strictly for uncommitted route/filter transitions (not background refreshes) and clears immediately on commit.
 */
export function ContentLoaderOverlay() {
  const { pending } = useContext(NavigationStateCtx);
  if (!pending || pending.committed || pending.kind === "refresh") return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="pointer-events-none absolute inset-0 z-30 flex justify-center bg-[var(--bg-canvas)]/92 backdrop-blur-[3px] transition-opacity"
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
