"use client";

import React from "react";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { FWD_EI_THRESHOLD, REV_EI_THRESHOLD } from "@/lib/contracts/escalation";
import { calcWeightedEI, fmtEI, fmtInt } from "@/lib/aggregation/math";

export function MetricRail() {
  const { filteredModel, summaryLoading } = useWorkspace();
  const s = filteredModel?.summary;

  const fwdEI = s ? calcWeightedEI(s.total_forward_task, s.total_ofd) : null;
  const revEI = s ? calcWeightedEI(s.total_reverse_task, s.total_ofp) : null;

  const fwdPct = fwdEI === null ? 0 : Math.min(100, Math.max(4, Math.round((fwdEI / FWD_EI_THRESHOLD) * 55)));
  const revPct = revEI === null ? 0 : Math.min(100, Math.max(4, Math.round((revEI / REV_EI_THRESHOLD) * 55)));

  const dexterList = filteredModel?.by_dexter || [];
  const fwdBreachHubs = dexterList.filter(
    (h) => h.fwd_task_per_1k !== null && h.fwd_task_per_1k > FWD_EI_THRESHOLD
  ).length;
  const revBreachHubs = dexterList.filter(
    (h) => h.rev_task_per_1k !== null && h.rev_task_per_1k > REV_EI_THRESHOLD
  ).length;
  const breachingHubs = dexterList.filter(
    (h) =>
      (h.fwd_task_per_1k !== null && h.fwd_task_per_1k > FWD_EI_THRESHOLD) ||
      (h.rev_task_per_1k !== null && h.rev_task_per_1k > REV_EI_THRESHOLD)
  ).length;

  const topCat = (filteredModel?.by_category_3 || [])[0];

  return (
    <section
      aria-label="Key Escalation Metrics"
      className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden shadow-xs"
    >
      {/* 1. Forward EI */}
      <div className="border-r border-b xl:border-b-0 border-[var(--border-soft)] px-3.5 py-2.5 flex flex-col gap-1 min-w-0 hover:bg-[var(--bg-subtle)]/30 transition-colors">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[10.5px] font-semibold text-[var(--ink-muted)] truncate">Forward EI (/1k)</span>
          <span
            className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-bold border ${
              fwdEI === null
                ? "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-muted)]"
                : fwdEI > FWD_EI_THRESHOLD
                ? "border-[var(--rose-border)] bg-[var(--rose-soft)] text-[var(--rose)]"
                : "border-[var(--emerald-border)] bg-[var(--emerald-soft)] text-[var(--emerald)]"
            }`}
          >
            {fwdEI === null ? "No OFD" : fwdEI > FWD_EI_THRESHOLD ? "> 2.49" : "≤ 2.49"}
          </span>
        </div>
        <div className="font-mono-num text-[21px] font-bold leading-tight tracking-tight text-[var(--ink-primary)]">
          {summaryLoading ? <div className="h-6 w-16 animate-pulse rounded bg-[var(--bg-subtle)]" /> : fmtEI(fwdEI)}
        </div>
        <div className="h-1 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              fwdEI !== null && fwdEI > FWD_EI_THRESHOLD ? "bg-[var(--rose)]" : "bg-[var(--emerald)]"
            }`}
            style={{ width: `${fwdPct}%` }}
          />
        </div>
        <div className="truncate text-[10.5px] text-[var(--ink-muted)]">
          {s ? `${fmtInt(s.total_forward_task)} Fwd / ${fmtInt(s.total_ofd)} OFD` : "Loading OFD..."}
        </div>
      </div>

      {/* 2. Reverse EI */}
      <div className="border-r-0 sm:border-r border-b xl:border-b-0 border-[var(--border-soft)] px-3.5 py-2.5 flex flex-col gap-1 min-w-0 hover:bg-[var(--bg-subtle)]/30 transition-colors">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[10.5px] font-semibold text-[var(--ink-muted)] truncate">Reverse EI (/1k)</span>
          <span
            className={`rounded-full px-1.5 py-0.5 text-[9.5px] font-bold border ${
              revEI === null
                ? "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-muted)]"
                : revEI > REV_EI_THRESHOLD
                ? "border-[var(--rose-border)] bg-[var(--rose-soft)] text-[var(--rose)]"
                : "border-[var(--emerald-border)] bg-[var(--emerald-soft)] text-[var(--emerald)]"
            }`}
          >
            {revEI === null ? "No OFP" : revEI > REV_EI_THRESHOLD ? "> 6.1" : "≤ 6.1"}
          </span>
        </div>
        <div className="font-mono-num text-[21px] font-bold leading-tight tracking-tight text-[var(--ink-primary)]">
          {summaryLoading ? <div className="h-6 w-16 animate-pulse rounded bg-[var(--bg-subtle)]" /> : fmtEI(revEI)}
        </div>
        <div className="h-1 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              revEI !== null && revEI > REV_EI_THRESHOLD ? "bg-[var(--rose)]" : "bg-[var(--emerald)]"
            }`}
            style={{ width: `${revPct}%` }}
          />
        </div>
        <div className="truncate text-[10.5px] text-[var(--ink-muted)]">
          {s ? `${fmtInt(s.total_reverse_task)} Rev / ${fmtInt(s.total_ofp)} OFP` : "Loading OFP..."}
        </div>
      </div>

      {/* 3. Total Escalation Tasks */}
      <div className="border-r border-b xl:border-b-0 border-[var(--border-soft)] px-3.5 py-2.5 flex flex-col gap-1 min-w-0 hover:bg-[var(--bg-subtle)]/30 transition-colors">
        <span className="text-[10.5px] font-semibold text-[var(--ink-muted)] truncate">Total Escalation Tasks</span>
        <div className="font-mono-num text-[21px] font-bold leading-tight tracking-tight text-[var(--ink-primary)]">
          {summaryLoading ? <div className="h-6 w-20 animate-pulse rounded bg-[var(--bg-subtle)]" /> : fmtInt(s?.total_tasks)}
        </div>
        <div className="truncate text-[10.5px] text-[var(--ink-muted)] mt-auto">
          {s ? `Fwd: ${fmtInt(s.total_forward_task)} · Rev: ${fmtInt(s.total_reverse_task)}` : "Forward + Reverse"}
        </div>
      </div>

      {/* 4. Self Volume */}
      <div className="border-r-0 sm:border-r border-b xl:border-b-0 border-[var(--border-soft)] px-3.5 py-2.5 flex flex-col gap-1 min-w-0 hover:bg-[var(--bg-subtle)]/30 transition-colors">
        <span className="text-[10.5px] font-semibold text-[var(--ink-muted)] truncate">Self Volume (OFD + OFP)</span>
        <div className="font-mono-num text-[21px] font-bold leading-tight tracking-tight text-[var(--ink-primary)]">
          {summaryLoading ? (
            <div className="h-6 w-24 animate-pulse rounded bg-[var(--bg-subtle)]" />
          ) : (
            fmtInt((Number(s?.total_ofd) || 0) + (Number(s?.total_ofp) || 0))
          )}
        </div>
        <div className="truncate text-[10.5px] text-[var(--ink-muted)] mt-auto">
          {s ? `OFD: ${fmtInt(s.total_ofd)} · OFP: ${fmtInt(s.total_ofp)}` : "Denominator"}
        </div>
      </div>

      {/* 5. Breaching Hubs */}
      <div className="border-r border-[var(--border-soft)] px-3.5 py-2.5 flex flex-col gap-1 min-w-0 hover:bg-[var(--bg-subtle)]/30 transition-colors">
        <span className="text-[10.5px] font-semibold text-[var(--ink-muted)] truncate">Breaching Hubs / Network</span>
        <div className="font-mono-num text-[21px] font-bold leading-tight tracking-tight text-[var(--ink-primary)]">
          {summaryLoading ? (
            <div className="h-6 w-20 animate-pulse rounded bg-[var(--bg-subtle)]" />
          ) : (
            `${fmtInt(breachingHubs)} / ${fmtInt(filteredModel?.by_dexter.length)}`
          )}
        </div>
        <div className="truncate text-[10.5px] text-[var(--ink-muted)] mt-auto">
          {filteredModel ? (
            <span>
              Fwd &gt;2.49: <strong className="text-[var(--ink-primary)]">{fmtInt(fwdBreachHubs)}</strong> · Rev &gt;6.1:{" "}
              <strong className="text-[var(--rose)]">{fmtInt(revBreachHubs)}</strong>
            </span>
          ) : (
            "Fwd > 2.49 or Rev > 6.1"
          )}
        </div>
      </div>

      {/* 6. Top Category 3 */}
      <div className="px-3.5 py-2.5 flex flex-col gap-1 min-w-0 hover:bg-[var(--bg-subtle)]/30 transition-colors">
        <span className="text-[10.5px] font-semibold text-[var(--ink-muted)] truncate">Top Category 3 Driver</span>
        <div
          className="text-[13.5px] font-bold leading-snug text-[var(--ink-primary)] truncate pt-0.5"
          title={topCat?.category_3 || ""}
        >
          {summaryLoading ? <div className="h-5 w-28 animate-pulse rounded bg-[var(--bg-subtle)]" /> : topCat?.category_3 || "—"}
        </div>
        <div className="truncate text-[10.5px] text-[var(--ink-muted)] mt-auto">
          {topCat ? `${fmtInt(topCat.task_count)} tasks (${Number(topCat.share_pct || 0).toFixed(1)}%)` : "No Cat-3 tasks"}
        </div>
      </div>
    </section>
  );
}
