"use client";

import React, { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * Instant top progress bar triggered immediately when any internal link is clicked,
 * cleared cleanly as soon as pathname or searchParams commits.
 */
export function NavigationProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [navigating, setNavigating] = useState(false);

  // Stop bar when navigation commits
  useEffect(() => {
    setNavigating(false);
  }, [pathname, searchParams]);

  // Safety auto-clear so bar never hangs if navigation is cancelled
  useEffect(() => {
    if (!navigating) return;
    const t = window.setTimeout(() => setNavigating(false), 6000);
    return () => window.clearTimeout(t);
  }, [navigating]);

  // Start bar immediately on click of any internal anchor
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return;
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = (e.target as HTMLElement | null)?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target && anchor.target !== "_self") return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:")) return;
      try {
        const nextUrl = new URL(anchor.href, window.location.href);
        if (nextUrl.origin !== window.location.origin) return;
        const cur = window.location.pathname + window.location.search;
        const next = nextUrl.pathname + nextUrl.search;
        if (next !== cur) {
          setNavigating(true);
        }
      } catch {
        // ignore invalid href
      }
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  if (!navigating) return null;

  return (
    <div
      role="progressbar"
      aria-label="Navigating"
      className="pointer-events-none fixed left-0 right-0 top-0 z-[100] h-[2.5px] overflow-hidden bg-[var(--accent-soft)]"
    >
      <div className="h-full w-1/3 bg-[var(--accent)] animate-[navSlide_0.9s_cubic-bezier(0.4,0,0.2,1)_infinite]" />
    </div>
  );
}
