"use client";

import React from "react";
import { Check, Copy } from "lucide-react";
import { useToast } from "@/components/providers/AppProviders";
import { fmtInt } from "@/lib/aggregation/math";

export function EiBadge({
  value,
  threshold,
}: {
  value: number | null | undefined;
  threshold: number;
}) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return <span className="font-mono-num text-[11.5px] text-[var(--ink-faint)]">—</span>;
  }
  const num = Number(value);
  const breach = num > threshold;
  return (
    <span
      className={
        breach
          ? "inline-flex min-w-[54px] items-center justify-end gap-1.5 rounded-full border border-[var(--rose-border)] bg-[var(--rose-soft)] px-2 py-0.5 font-mono-num text-[11.5px] font-bold text-[var(--rose)]"
          : "inline-flex min-w-[54px] items-center justify-end gap-1.5 px-1.5 py-0.5 font-mono-num text-[11.5px] font-semibold text-[var(--ink-secondary)]"
      }
    >
      <span
        className={`h-1.5 w-1.5 rounded-full shrink-0 ${
          breach ? "bg-[var(--rose)]" : "bg-[var(--emerald)]"
        }`}
      />
      {num.toFixed(2)}
    </span>
  );
}

export function TaskMagCell({
  value,
  max,
  breach,
}: {
  value: number | null | undefined;
  max: number;
  breach?: boolean;
}) {
  const n = Number(value) || 0;
  const pct = max > 0 ? Math.max(2, Math.min(100, Math.round((n / max) * 100))) : 0;
  return (
    <span className="inline-flex items-center justify-end gap-2 font-mono-num">
      <span className="h-1 w-10 rounded-full bg-[var(--border-hairline)] overflow-hidden shrink-0" aria-hidden="true">
        <span
          className={`block h-full rounded-full ${breach ? "bg-[var(--rose)]" : "bg-[var(--accent)]"}`}
          style={{ width: `${pct}%` }}
        />
      </span>
      <span className="font-bold text-[var(--ink-primary)]">{fmtInt(n)}</span>
    </span>
  );
}

export function DataStatusBadge({ status }: { status?: string | null }) {
  const s = String(status || "OK").trim();
  if (s === "OK") {
    return (
      <span className="inline-flex items-center rounded-full border border-[var(--emerald-border)] bg-[var(--emerald-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--emerald)]">
        OK
      </span>
    );
  }
  if (s === "No Self OFD/OFP") {
    return (
      <span className="inline-flex items-center rounded-full border border-[var(--amber-border)] bg-[var(--amber-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--amber)]">
        No Self OFD/OFP
      </span>
    );
  }
  if (s.startsWith("Zero")) {
    return (
      <span className="inline-flex items-center rounded-full border border-[var(--rose-border)] bg-[var(--rose-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--rose)]">
        {s}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] font-semibold text-[var(--ink-muted)]">
      {s}
    </span>
  );
}

export function isDirectParentDc(row: {
  is_parent_dc?: boolean;
  dexter?: string | null;
  source_dc?: string | null;
}): boolean {
  if (typeof row.is_parent_dc === "boolean") return row.is_parent_dc;
  const d = String(row.dexter || "").trim().toUpperCase();
  const s = String(row.source_dc || "").trim().toUpperCase();
  return Boolean(d && s && d === s);
}

export function DirectDcBadge({ className = "" }: { className?: string }) {
  return (
    <span
      title="Direct parent Source DC row (dexter matches source_dc)"
      className={`inline-flex shrink-0 items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[var(--ink-muted)] ${className}`}
    >
      Direct DC
    </span>
  );
}

export function LegBadge({ leg }: { leg?: string | null }) {
  const u = String(leg || "").trim().toUpperCase();
  if (u === "DELAYED_DELIVERY" || u === "DELAYED DELIVERY") {
    return (
      <span
        className="inline-flex items-center rounded-full border border-[var(--amber-border)] bg-[var(--amber-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--amber)]"
        title="Delayed Delivery counts toward Forward"
      >
        DELAYED
      </span>
    );
  }
  if (u === "FORWARD" || u === "FWD") {
    return (
      <span className="inline-flex items-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--accent)]">
        FORWARD
      </span>
    );
  }
  if (u === "REVERSE" || u === "REV") {
    return (
      <span className="inline-flex items-center rounded-full border border-[var(--teal-border)] bg-[var(--teal-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--teal)]">
        REVERSE
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-muted)]">
      {leg || "—"}
    </span>
  );
}

export function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = React.useState(false);
  const { showToast } = useToast();
  if (!text || text === "—") return null;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        navigator.clipboard?.writeText(text).then(() => {
          setCopied(true);
          showToast(`Copied ${text}`, "cobalt");
          setTimeout(() => setCopied(false), 1400);
        });
      }}
      className="ml-1.5 inline-flex items-center gap-0.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[9.5px] font-semibold text-[var(--ink-muted)] hover:border-[var(--accent-border)] hover:text-[var(--accent)] transition-colors cursor-pointer"
      title={`Copy ${text}`}
    >
      {copied ? <Check className="h-2.5 w-2.5 text-[var(--emerald)]" /> : <Copy className="h-2.5 w-2.5" />}
    </button>
  );
}

export function LoadingOverlay({
  active,
  message = "Loading...",
}: {
  active: boolean;
  message?: string;
}) {
  if (!active) return null;
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 rounded-lg bg-[var(--bg-surface)]/80 backdrop-blur-[2px]">
      <div className="h-5 w-5 animate-spin rounded-full border-2 border-[var(--border-strong)] border-t-[var(--accent)]" />
      <span className="text-[11px] font-semibold text-[var(--ink-secondary)]">{message}</span>
    </div>
  );
}
