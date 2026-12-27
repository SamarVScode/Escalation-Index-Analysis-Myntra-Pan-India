"use client";

import React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

const DATE_KEYS = ["start", "end", "preset"] as const;
const AGENT_SUBDIRS = new Set(["al", "cl", "dexter", "region", "source-dc", "profile"]);

function isProfilePath(path: string): boolean {
  if (
    path.startsWith("/regions/") ||
    path.startsWith("/cl/") ||
    path.startsWith("/al/") ||
    path.startsWith("/source-dc/") ||
    path.startsWith("/dexters/") ||
    path.startsWith("/hubs/") ||
    path.startsWith("/cat3/")
  ) {
    return true;
  }
  if (path.startsWith("/agents/")) {
    const seg = path.slice("/agents/".length).split("/")[0] || "";
    return Boolean(seg && !AGENT_SUBDIRS.has(seg));
  }
  return false;
}

/**
 * Link that keeps the current date range cleanly.
 * - For focused profile pages: keeps ONLY date range (`start`, `end`, `preset`) + explicit href params
 *   so stale global filters never pollute the profile URL.
 * - For directory pages: preserves active date range and directory filter params (never drawer params).
 */
export function AppLink({
  href,
  children,
  className,
  title,
  onClick,
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
  title?: string;
  onClick?: React.MouseEventHandler<HTMLAnchorElement>;
}) {
  const sp = useSearchParams();
  const [path, query] = href.split("?");
  const merged = new URLSearchParams();

  if (isProfilePath(path)) {
    for (const key of DATE_KEYS) {
      const val = sp.get(key);
      if (val) merged.set(key, val);
    }
  } else {
    sp.forEach((v, k) => {
      if (k === "hub" || k === "agent_id" || k === "agent_name" || k === "agent_dc") return;
      merged.set(k, v);
    });
  }

  if (query) {
    new URLSearchParams(query).forEach((v, k) => merged.set(k, v));
  }
  const qs = merged.toString();
  return (
    <Link href={qs ? `${path}?${qs}` : path} prefetch={false} className={className} title={title} onClick={onClick}>
      {children}
    </Link>
  );
}
