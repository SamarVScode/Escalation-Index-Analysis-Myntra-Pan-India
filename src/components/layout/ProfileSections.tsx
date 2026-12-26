"use client";

import React from "react";
import {
  FWD_EI_THRESHOLD,
  REV_EI_THRESHOLD,
  type Cat3Row,
  type DailyTrendRow,
} from "@/lib/contracts/escalation";
import { calcWeightedEI, fmtInt } from "@/lib/aggregation/math";
import { CHART_PALETTE, DonutChart, MultiLineChart, getDistinctCatColor } from "@/components/charts/Charts";
import { SectionCard } from "@/components/layout/PageChrome";

export function ProfileTrendCard({
  title = "Daily Trend",
  dailyTrend,
  loading,
}: {
  title?: string;
  dailyTrend: DailyTrendRow[];
  loading?: boolean;
}) {
  const labels = dailyTrend.map((d) => String(d.report_date).slice(5));
  const fwdEI = dailyTrend.map((d) => Number((d.fwd_task_per_1k ?? calcWeightedEI(d.forward_task, d.ofd)) ?? 0));
  const revEI = dailyTrend.map((d) => Number((d.rev_task_per_1k ?? calcWeightedEI(d.reverse_task, d.ofp)) ?? 0));

  const totals = dailyTrend.reduce(
    (acc, d) => ({
      ofd: acc.ofd + (Number(d.ofd) || 0),
      fwd: acc.fwd + (Number(d.forward_task) || 0),
      ofp: acc.ofp + (Number(d.ofp) || 0),
      rev: acc.rev + (Number(d.reverse_task) || 0),
    }),
    { ofd: 0, fwd: 0, ofp: 0, rev: 0 }
  );

  return (
    <SectionCard title={title} subtitle="Forward EI includes DELAYED_DELIVERY tasks" bodyClassName="p-0 relative">
      <div className="grid grid-cols-2 divide-x divide-[var(--border-soft)] border-b border-[var(--border-soft)] bg-[var(--bg-subtle)]/45 sm:grid-cols-4">
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Fwd Tasks / OFD</div>
          <div className="font-mono-num text-[15px] font-extrabold text-[#4F46E5] dark:text-[#818CF8]">
            {fmtInt(totals.fwd)} <span className="text-[12px] font-semibold text-[var(--ink-muted)]">/ {fmtInt(totals.ofd)}</span>
          </div>
        </div>
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Fwd EI (/1k)</div>
          <div className="font-mono-num text-[15px] font-extrabold text-[var(--ink-primary)]">
            {(calcWeightedEI(totals.fwd, totals.ofd) ?? 0).toFixed(2)}
            <span className="ml-1.5 text-[11px] font-semibold text-[var(--ink-muted)]">≤ {FWD_EI_THRESHOLD}</span>
          </div>
        </div>
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Rev Tasks / OFP</div>
          <div className="font-mono-num text-[15px] font-extrabold text-[#0F766E] dark:text-[#2DD4BF]">
            {fmtInt(totals.rev)} <span className="text-[12px] font-semibold text-[var(--ink-muted)]">/ {fmtInt(totals.ofp)}</span>
          </div>
        </div>
        <div className="px-4 py-2.5">
          <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Rev EI (/1k)</div>
          <div className="font-mono-num text-[15px] font-extrabold text-[var(--ink-primary)]">
            {(calcWeightedEI(totals.rev, totals.ofp) ?? 0).toFixed(2)}
            <span className="ml-1.5 text-[11px] font-semibold text-[var(--ink-muted)]">≤ {REV_EI_THRESHOLD}</span>
          </div>
        </div>
      </div>
      <div className="relative h-[240px] p-3">
        {loading ? (
          <div className="flex h-full items-center justify-center text-[12.5px] text-[var(--ink-muted)]">Loading trend...</div>
        ) : (
          <MultiLineChart
            labels={labels}
            series={[
              { label: "Fwd EI (/1k OFD)", data: fwdEI, color: "#4F46E5" },
              { label: "Rev EI (/1k OFP)", data: revEI, color: "#0F766E" },
            ]}
          />
        )}
      </div>
    </SectionCard>
  );
}

export function Category3Card({
  rows,
  title = "Category 3 Breakdown",
  loading,
}: {
  rows: Cat3Row[];
  title?: string;
  loading?: boolean;
}) {
  const top = rows.slice(0, 8);
  const restCount = rows.slice(8).reduce((a, c) => a + (Number(c.task_count) || 0), 0);
  const total = rows.reduce((a, c) => a + (Number(c.task_count) || 0), 0);

  const labels = top.map((c) => c.category_3);
  const data = top.map((c) => Number(c.task_count) || 0);
  if (restCount > 0) {
    labels.push("Other categories");
    data.push(restCount);
  }
  const colors = top.map((_, i) => getDistinctCatColor(i));
  if (restCount > 0) colors.push(CHART_PALETTE.slate);

  return (
    <SectionCard title={title} subtitle="Delayed Delivery counts as Forward" bodyClassName="p-3">
      {loading ? (
        <div className="flex h-[230px] items-center justify-center text-[12.5px] text-[var(--ink-muted)]">
          Loading categories...
        </div>
      ) : total <= 0 ? (
        <div className="flex h-[230px] items-center justify-center text-[12.5px] text-[var(--ink-muted)]">
          No Category 3 tasks.
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="relative h-[175px] w-full">
            <DonutChart labels={labels} data={data} colors={colors} centerText={fmtInt(total)} />
          </div>
          <div className="grid grid-cols-1 gap-x-3 gap-y-1.5 sm:grid-cols-2">
            {labels.map((label, i) => {
              const pct = total > 0 ? ((data[i] / total) * 100).toFixed(1) : "0.0";
              return (
                <div key={label} className="flex min-w-0 items-center justify-between gap-2 text-[11.5px]">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span
                      className="inline-block h-2 w-2 shrink-0 rounded-full"
                      style={{ background: colors[i] }}
                    />
                    <span className="truncate text-[var(--ink-secondary)]" title={label}>
                      {label}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono-num font-semibold text-[var(--ink-primary)]">
                    {fmtInt(data[i])} <span className="font-normal text-[var(--ink-muted)]">· {pct}%</span>
                  </span>
                </div>
              );
            })}
          </div>
          {top.some((c) => c.is_delayed) && (
            <div className="text-[10.5px] text-[var(--ink-muted)]">
              Delayed-delivery categories are counted in Forward.
            </div>
          )}
        </div>
      )}
    </SectionCard>
  );
}
