"use client";

import React from "react";
import {
  FWD_EI_THRESHOLD,
  REV_EI_THRESHOLD,
  type Cat3Row,
  type DailyTrendRow,
} from "@/lib/contracts/escalation";
import { calcWeightedEI, fmtInt } from "@/lib/aggregation/math";
import { CHART_PALETTE, ComboTrendChart, DonutChart } from "@/components/charts/Charts";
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
  const bars = dailyTrend.map((d) => Number(d.forward_task) || 0);
  const bars2 = dailyTrend.map((d) => Number(d.reverse_task) || 0);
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
            bars2={bars2}
            line1={line1}
            line2={line2}
            barLabel="Forward (incl. Delayed)"
            bar2Label="Reverse"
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
  const top = rows.slice(0, 6);
  const restCount = rows.slice(6).reduce((a, c) => a + (Number(c.task_count) || 0), 0);
  const total = rows.reduce((a, c) => a + (Number(c.task_count) || 0), 0);

  const labels = top.map((c) => c.category_3);
  const data = top.map((c) => Number(c.task_count) || 0);
  if (restCount > 0) {
    labels.push("Other categories");
    data.push(restCount);
  }
  const colors = top.map((c) =>
    c.is_delayed ? CHART_PALETTE.amber : c.leg === "REVERSE" ? CHART_PALETTE.teal : CHART_PALETTE.cobalt
  );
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
              Amber slices are delayed-delivery categories counted in Forward.
            </div>
          )}
        </div>
      )}
    </SectionCard>
  );
}
