"use client";

import React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

/** Link that keeps the current date range and global filters when navigating between pages. */
export function AppLink({
  href,
  children,
  className,
  title,
}: {
  href: string;
  children: React.ReactNode;
  className?: string;
  title?: string;
}) {
  const sp = useSearchParams();
  const [path, query] = href.split("?");
  const merged = new URLSearchParams(sp.toString());
  if (query) {
    new URLSearchParams(query).forEach((v, k) => merged.set(k, v));
  }
  const qs = merged.toString();
  return (
    <Link href={qs ? `${path}?${qs}` : path} prefetch className={className} title={title}>
      {children}
    </Link>
  );
}
