"use client";

import React from "react";
import {
  FWD_EI_THRESHOLD,
  REV_EI_THRESHOLD,
  type Cat3Row,
  type DailyTrendRow,
} from "@/lib/contracts/escalation";
import { calcWeightedEI, fmtInt } from "@/lib/aggregation/math";
import { CHART_PALETTE, ComboTrendChart } from "@/components/charts/Charts";
import { SectionCard } from "@/components/layout/PageChrome";
import { LegBadge } from "@/components/ui/Badges";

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
  const bars = dailyTrend.map((d) => Number(d.total_tasks ?? (Number(d.forward_task) + Number(d.reverse_task))) || 0);
  const line1 = dailyTrend.map((d) => (d.fwd_task_per_1k ?? calcWeightedEI(d.forward_task, d.ofd)));
  const line2 = dailyTrend.map((d) => (d.rev_task_per_1k ?? calcWeightedEI(d.reverse_task, d.ofp)));

  return (
    <SectionCard title={title} subtitle="Forward EI includes DELAYED_DELIVERY tasks" bodyClassName="p-3 relative">
      <div className="relative h-[260px]">
        {loading ? (
          <div className="flex h-full items-center justify-center text-[12.5px] text-[var(--ink-muted)]">Loading trend...</div>
        ) : (
          <ComboTrendChart
            labels={labels}
            bars={bars}
            line1={line1}
            line2={line2}
            barLabel="Total tasks"
            line1Label="Fwd EI (incl. Delayed)"
            line2Label="Rev EI"
            yRefLines={[
              { value: FWD_EI_THRESHOLD, label: "Fwd 2.49", color: CHART_PALETTE.amber },
              { value: REV_EI_THRESHOLD, label: "Rev 6.1", color: CHART_PALETTE.rose },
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
  const top = rows.slice(0, 15);
  return (
    <SectionCard title={title} subtitle="Delayed Delivery categories are counted in Forward" bodyClassName="p-0">
      {loading ? (
        <div className="px-4 py-8 text-center text-[12.5px] text-[var(--ink-muted)]">Loading categories...</div>
      ) : top.length === 0 ? (
        <div className="px-4 py-8 text-center text-[12.5px] text-[var(--ink-muted)]">No Category 3 tasks.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/70 text-[12px] text-[var(--ink-muted)]">
                <th className="px-4 py-2 text-left font-semibold">Category 3</th>
                <th className="px-4 py-2 text-left font-semibold">Leg</th>
                <th className="px-4 py-2 text-right font-semibold">Tasks</th>
                <th className="px-4 py-2 text-right font-semibold">Share</th>
              </tr>
            </thead>
            <tbody>
              {top.map((c) => (
                <tr key={`${c.category_3}-${c.leg}`} className="border-b border-[var(--border-soft)] last:border-b-0">
                  <td className="px-4 py-2 font-medium text-[var(--ink-primary)]">{c.category_3}</td>
                  <td className="px-4 py-2">
                    {c.is_delayed ? <LegBadge leg="DELAYED_DELIVERY" /> : <LegBadge leg={c.leg} />}
                  </td>
                  <td className="px-4 py-2 text-right font-mono-num">{fmtInt(c.task_count)}</td>
                  <td className="px-4 py-2 text-right font-mono-num text-[var(--ink-muted)]">
                    {Number(c.share_pct || 0).toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  );
}
