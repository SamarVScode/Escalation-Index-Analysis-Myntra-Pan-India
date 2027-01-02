"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

function resolveTab<T extends string>(raw: string | null, validTabs: readonly T[], defaultTab: T): T {
  return raw && validTabs.includes(raw as T) ? (raw as T) : defaultTab;
}

/**
 * Instant client-side profile tab state synchronized with `?tab=` via
 * `window.history.replaceState` so switching tabs never triggers a Next.js
 * RSC round-trip while still preserving deep links and browser Back/Forward.
 */
export function useProfileTab<T extends string>(
  validTabs: readonly T[],
  defaultTab: T
): [T, (next: T) => void] {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchTab = searchParams.get("tab");

  const [activeTab, setActiveTab] = useState<T>(() =>
    resolveTab(searchTab, validTabs, defaultTab)
  );

  // Sync when route or URL search params change externally (e.g. clicking a link with ?tab=tickets)
  useEffect(() => {
    const resolved = resolveTab(searchTab, validTabs, defaultTab);
    setActiveTab((prev) => (prev === resolved ? prev : resolved));
  }, [pathname, searchTab, validTabs, defaultTab]);

  // Sync with browser Back/Forward navigation
  useEffect(() => {
    const onPopState = () => {
      try {
        const sp = new URLSearchParams(window.location.search);
        const resolved = resolveTab(sp.get("tab"), validTabs, defaultTab);
        setActiveTab((prev) => (prev === resolved ? prev : resolved));
      } catch {
        // ignore invalid window location state
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [validTabs, defaultTab]);

  const setTab = useCallback(
    (next: T) => {
      const safeNext = validTabs.includes(next) ? next : defaultTab;
      setActiveTab(safeNext);
      if (typeof window === "undefined") return;
      try {
        const sp = new URLSearchParams(window.location.search);
        if (safeNext === defaultTab) sp.delete("tab");
        else sp.set("tab", safeNext);
        const qs = sp.toString();
        const nextUrl = qs
          ? `${window.location.pathname}?${qs}${window.location.hash}`
          : `${window.location.pathname}${window.location.hash}`;
        const curUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
        if (nextUrl !== curUrl) {
          window.history.replaceState(window.history.state, "", nextUrl);
        }
      } catch {
        // ignore history errors
      }
    },
    [validTabs, defaultTab]
  );

  return [activeTab, setTab];
}
