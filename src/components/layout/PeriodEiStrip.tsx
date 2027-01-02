"use client";

import React, { useMemo } from "react";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useScopedTrend } from "@/lib/api/hooks";
import {
  FWD_EI_THRESHOLD,
  REV_EI_THRESHOLD,
  type DailyTrendRow,
} from "@/lib/contracts/escalation";
import { calcWeightedEI, fmtEI, fmtInt, fmtShortYmd, getDefaultD1IstYmd } from "@/lib/aggregation/math";

interface PeriodBucket {
  id: string;
  label: string;
  span: string;
  ofd: number;
  fwd: number;
  ofp: number;
  rev: number;
  imd: number;
  pndwh: number;
  delayed3bd: number;
  days: number;
  hasData: boolean;
}

function addDaysYmd(ymd: string, delta: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

function compute5Periods(anchorYmd: string) {
  const clean = /^\d{4}-\d{2}-\d{2}$/.test(anchorYmd) ? anchorYmd : getDefaultD1IstYmd();
  const [y, m, d] = clean.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0=Sun..6=Sat

  const today = clean;
  const yesterday = addDaysYmd(clean, -1);
  const thisSun = addDaysYmd(clean, -day);
  const thisSat = addDaysYmd(thisSun, 6);
  const prevSun = addDaysYmd(thisSun, -7);
  const prevSat = addDaysYmd(prevSun, 6);
  const prevPrevSun = addDaysYmd(thisSun, -14);
  const prevPrevSat = addDaysYmd(prevPrevSun, 6);

  return {
    fetchStart: prevPrevSun,
    fetchEnd: today,
    defs: [
      { id: "today", label: "Today EI", start: today, end: today, span: fmtShortYmd(today) },
      { id: "yesterday", label: "Yesterday EI", start: yesterday, end: yesterday, span: fmtShortYmd(yesterday) },
      { id: "this_week", label: "This Week EI", start: thisSun, end: thisSat, span: `${fmtShortYmd(thisSun)}–${fmtShortYmd(thisSat)}` },
      { id: "prev_week", label: "Prev Week EI", start: prevSun, end: prevSat, span: `${fmtShortYmd(prevSun)}–${fmtShortYmd(prevSat)}` },
      { id: "prev_prev_week", label: "Prev-Prev Wk EI", start: prevPrevSun, end: prevPrevSat, span: `${fmtShortYmd(prevPrevSun)}–${fmtShortYmd(prevPrevSat)}` },
    ],
  };
}

function aggregateWindow(rows: DailyTrendRow[], start: string, end: string) {
  let ofd = 0;
  let fwd = 0;
  let ofp = 0;
  let rev = 0;
  let imd = 0;
  let pndwh = 0;
  let delayed3bd = 0;
  let days = 0;
  for (const r of rows) {
    const dt = String(r.report_date || "").slice(0, 10);
    if (!dt || dt < start || dt > end) continue;
    days += 1;
    ofd += Number(r.ofd) || 0;
    fwd += Number(r.forward_task) || 0;
    ofp += Number(r.ofp) || 0;
    rev += Number(r.reverse_task) || 0;
    imd += Number(r.imd_count) || 0;
    pndwh += Number(r.pndwh_count) || 0;
    delayed3bd += Number(r.delayed_3bd_count) || 0;
  }
  return { ofd, fwd, ofp, rev, imd, pndwh, delayed3bd, days, hasData: days > 0 };
}

/**
 * Compact 5-card weighted EI strip:
 * Today · Yesterday · This Week · Prev Week · Prev-Prev Week
 * Fetches its own lightweight 21-day daily_trend window anchored to latest ingested date.
 */
export function PeriodEiStrip({
  scope,
  externalDailyTrend,
  externalLoading,
}: {
  scope?: {
    region?: string;
    cl?: string;
    al?: string;
    source_dc?: string;
    dexter?: string;
    leg?: string;
  };
  externalDailyTrend?: DailyTrendRow[];
  externalLoading?: boolean;
}) {
  const { datesList, endDate } = useWorkspace();
  const hasAnchor = Boolean(datesList.length || endDate);
  const anchorYmd = datesList.length ? datesList[datesList.length - 1] : endDate || getDefaultD1IstYmd();

  const win = useMemo(() => compute5Periods(anchorYmd), [anchorYmd]);
  const useExternal = Array.isArray(externalDailyTrend);
  const query = useScopedTrend(
    {
      start_date: win.fetchStart,
      end_date: win.fetchEnd,
      include_cat3: true, // Required so daily_trend includes imd_count, pndwh_count, and delayed_3bd_count
      region: scope?.region || undefined,
      cl: scope?.cl || undefined,
      al: scope?.al || undefined,
      source_dc: scope?.source_dc || undefined,
      dexter: scope?.dexter || undefined,
      leg: scope?.leg || undefined,
    },
    !useExternal && hasAnchor && Boolean(win.fetchStart && win.fetchEnd),
    { silent: true }
  );

  const isLoading = useExternal ? Boolean(externalLoading) : query.isLoading;
  const isError = !useExternal && query.isError;
  const effectiveRows = useMemo(
    () => (useExternal ? externalDailyTrend : query.data?.daily_trend ?? []),
    [useExternal, externalDailyTrend, query.data?.daily_trend]
  );

  const buckets = useMemo<PeriodBucket[]>(() => {
    return win.defs.map((d) => ({
      id: d.id,
      label: d.label,
      span: d.span,
      ...aggregateWindow(effectiveRows, d.start, d.end),
    }));
  }, [effectiveRows, win.defs]);

  if (isError) {
    return (
      <section
        aria-label="Period EI Snapshot"
        className="flex items-center justify-between gap-2 rounded-lg border border-[var(--rose-border)] bg-[var(--rose-soft)] px-3 py-2 text-[11.5px] text-[var(--rose)]"
      >
        <span>Unable to load 5-period EI snapshot.</span>
        <button
          type="button"
          onClick={() => void query.refetch()}
          className="cursor-pointer rounded border border-[var(--rose-border)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-bold hover:opacity-90"
        >
          Retry
        </button>
      </section>
    );
  }

  return (
    <section
      aria-label="Period EI Snapshot"
      className="grid w-full min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5"
    >
      {buckets.map((b) => {
        const fwdEi = b.hasData ? calcWeightedEI(b.fwd, b.ofd) : null;
        const revEi = b.hasData ? calcWeightedEI(b.rev, b.ofp) : null;
        const fwdBreach = fwdEi !== null && fwdEi > FWD_EI_THRESHOLD;
        const revBreach = revEi !== null && revEi > REV_EI_THRESHOLD;

        return (
          <div
            key={b.id}
            className="flex w-full min-w-0 flex-col gap-1.5 overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-2 shadow-card"
          >
            <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-1.5 gap-y-0.5">
              <span className="min-w-0 truncate text-[10.5px] font-bold uppercase tracking-wide text-[var(--ink-secondary)]">
                {b.label}
              </span>
              <span className="shrink-0 font-mono-num text-[10px] font-semibold text-[var(--ink-faint)]">
                {b.span}
              </span>
            </div>

            {isLoading ? (
              <div className="space-y-1.5 py-1">
                <div className="h-4 w-20 animate-pulse rounded bg-[var(--bg-subtle)]" />
                <div className="h-3.5 w-24 animate-pulse rounded bg-[var(--bg-subtle)]" />
              </div>
            ) : !b.hasData ? (
              <div className="py-1.5 text-[11px] font-medium text-[var(--ink-faint)]">No ingested data</div>
            ) : (
              <div className="min-w-0 space-y-1.5 pt-0.5">
                <div className="flex min-w-0 flex-wrap gap-1.5">
                  <div className="min-w-0 flex-1 basis-[76px] overflow-hidden rounded border border-[var(--border-soft)] bg-[var(--bg-subtle)]/35 px-1.5 py-1">
                    <div className="text-[10px] font-bold text-[#4F46E5] dark:text-[#818CF8]">FWD</div>
                    <div
                      className={`font-mono-num text-[13.5px] font-extrabold leading-tight ${
                        fwdBreach ? "text-[var(--rose)]" : "text-[var(--ink-primary)]"
                      }`}
                      title={`Forward EI: ${fmtEI(fwdEi)} (${fmtInt(b.fwd)} / ${fmtInt(b.ofd)} OFD)`}
                    >
                      {fmtEI(fwdEi)}
                    </div>
                    <div className="truncate font-mono-num text-[10px] text-[var(--ink-muted)]" title={`${fmtInt(b.fwd)} / ${fmtInt(b.ofd)}`}>
                      {fmtInt(b.fwd)}/{fmtInt(b.ofd)}
                    </div>
                  </div>
                  <div className="min-w-0 flex-1 basis-[76px] overflow-hidden rounded border border-[var(--border-soft)] bg-[var(--bg-subtle)]/35 px-1.5 py-1">
                    <div className="text-[10px] font-bold text-[#0F766E] dark:text-[#2DD4BF]">REV</div>
                    <div
                      className={`font-mono-num text-[13.5px] font-extrabold leading-tight ${
                        revBreach ? "text-[var(--rose)]" : "text-[var(--ink-primary)]"
                      }`}
                      title={`Reverse EI: ${fmtEI(revEi)} (${fmtInt(b.rev)} / ${fmtInt(b.ofp)} OFP)`}
                    >
                      {fmtEI(revEi)}
                    </div>
                    <div className="truncate font-mono-num text-[10px] text-[var(--ink-muted)]" title={`${fmtInt(b.rev)} / ${fmtInt(b.ofp)}`}>
                      {fmtInt(b.rev)}/{fmtInt(b.ofp)}
                    </div>
                  </div>
                </div>
                <div className="flex min-w-0 flex-wrap gap-1 font-mono-num text-[10px]">
                  <span
                    className="inline-flex min-w-0 flex-1 basis-[72px] items-center justify-between gap-1 overflow-hidden rounded-md border border-amber-300/80 bg-amber-50 px-1.5 py-1 font-bold text-amber-800 dark:border-amber-500/45 dark:bg-amber-500/15 dark:text-amber-300"
                    title={`Incorrectly Marked Delivered: ${fmtInt(b.imd)}`}
                  >
                    <span className="shrink-0 whitespace-nowrap">IMD</span>
                    <span className="text-[11px] font-extrabold tabular-nums">{fmtInt(b.imd)}</span>
                  </span>
                  <span
                    className="inline-flex min-w-0 flex-1 basis-[82px] items-center justify-between gap-1 overflow-hidden rounded-md border border-teal-300/80 bg-teal-50 px-1.5 py-1 font-bold text-teal-800 dark:border-teal-500/45 dark:bg-teal-500/15 dark:text-teal-300"
                    title={`Picked Up Not Delivered To WH: ${fmtInt(b.pndwh)}`}
                  >
                    <span className="shrink-0 whitespace-nowrap">PNDWH</span>
                    <span className="text-[11px] font-extrabold tabular-nums">{fmtInt(b.pndwh)}</span>
                  </span>
                  <span
                    className="inline-flex min-w-0 flex-1 basis-[82px] items-center justify-between gap-1 overflow-hidden rounded-md border border-orange-300/80 bg-orange-50 px-1.5 py-1 font-bold text-orange-800 dark:border-orange-500/45 dark:bg-orange-500/15 dark:text-orange-300"
                    title={`Delayed more than 3 Business days: ${fmtInt(b.delayed3bd)}`}
                  >
                    <span className="shrink-0 whitespace-nowrap">D&gt;3BD</span>
                    <span className="text-[11px] font-extrabold tabular-nums">{fmtInt(b.delayed3bd)}</span>
                  </span>
                </div>
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}
