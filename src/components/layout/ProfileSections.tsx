"use client";

import React, { useMemo } from "react";
import dynamic from "next/dynamic";
import type { ColumnDef } from "@tanstack/react-table";
import {
  FWD_EI_THRESHOLD,
  REV_EI_THRESHOLD,
  type Cat3Row,
  type DailyTrendRow,
} from "@/lib/contracts/escalation";
import { calcWeightedEI, fmtInt, isSafetyCat3 } from "@/lib/aggregation/math";
import { CHART_PALETTE, getDistinctCatColor } from "@/components/charts/Charts";
import { DataTable } from "@/components/data-table/DataTable";
import { AppLink } from "@/components/layout/PreserveQueryLink";
import { SectionCard } from "@/components/layout/PageChrome";
import { LegBadge } from "@/components/ui/Badges";

const MultiLineChart = dynamic(
  () => import("@/components/charts/Charts").then((m) => m.MultiLineChart),
  {
    ssr: false,
    loading: () => <div className="h-full w-full animate-pulse rounded-lg bg-[var(--bg-subtle)]/60" />,
  }
);

const DonutChart = dynamic(
  () => import("@/components/charts/Charts").then((m) => m.DonutChart),
  {
    ssr: false,
    loading: () => (
      <div className="flex w-full flex-col items-center gap-3 py-2">
        <div className="h-[176px] w-[176px] animate-pulse rounded-full border-[14px] border-[var(--bg-subtle)]" />
      </div>
    ),
  }
);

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
      <div className="grid grid-cols-2 divide-y divide-[var(--border-soft)] border-b border-[var(--border-soft)] bg-[var(--bg-subtle)]/40 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="border-r border-[var(--border-soft)] px-2.5 py-1.5 sm:border-r-0 sm:px-3">
          <div className="text-[10px] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Fwd / OFD</div>
          <div className="font-mono-num text-[13px] font-extrabold text-[#4F46E5] dark:text-[#818CF8]">
            {fmtInt(totals.fwd)} <span className="text-[10.5px] font-semibold text-[var(--ink-muted)]">/ {fmtInt(totals.ofd)}</span>
          </div>
        </div>
        <div className="px-2.5 py-1.5 sm:px-3">
          <div className="text-[10px] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Fwd EI (/1k)</div>
          <div className="font-mono-num text-[13px] font-extrabold text-[var(--ink-primary)]">
            {(calcWeightedEI(totals.fwd, totals.ofd) ?? 0).toFixed(2)}
            <span className="ml-1 text-[10px] font-semibold text-[var(--ink-muted)]">≤{FWD_EI_THRESHOLD}</span>
          </div>
        </div>
        <div className="border-r border-[var(--border-soft)] px-2.5 py-1.5 sm:border-r-0 sm:px-3">
          <div className="text-[10px] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Rev / OFP</div>
          <div className="font-mono-num text-[13px] font-extrabold text-[#0F766E] dark:text-[#2DD4BF]">
            {fmtInt(totals.rev)} <span className="text-[10.5px] font-semibold text-[var(--ink-muted)]">/ {fmtInt(totals.ofp)}</span>
          </div>
        </div>
        <div className="px-2.5 py-1.5 sm:px-3">
          <div className="text-[10px] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Rev EI (/1k)</div>
          <div className="font-mono-num text-[13px] font-extrabold text-[var(--ink-primary)]">
            {(calcWeightedEI(totals.rev, totals.ofp) ?? 0).toFixed(2)}
            <span className="ml-1 text-[10px] font-semibold text-[var(--ink-muted)]">≤{REV_EI_THRESHOLD}</span>
          </div>
        </div>
      </div>
      <div className="relative h-[185px] w-full p-2 sm:h-[205px]">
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
        <div className="flex h-[195px] items-center justify-center text-[12px] text-[var(--ink-muted)]">
          Loading categories...
        </div>
      ) : total <= 0 ? (
        <div className="flex h-[195px] items-center justify-center text-[12px] text-[var(--ink-muted)]">
          No Category 3 tasks.
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <DonutChart
            labels={labels}
            data={data}
            colors={colors}
            centerText={fmtInt(total)}
            centerSubtext="tasks"
            sizeClassName="h-[144px] w-[144px]"
            showLegend
            legendLayout="list"
          />
          {top.some((c) => c.is_delayed) && (
            <div className="border-t border-[var(--border-soft)] pt-2 text-[11px] text-[var(--ink-muted)]">
              Delayed-delivery categories are counted in Forward.
            </div>
          )}
        </div>
      )}
    </SectionCard>
  );
}

export interface MiniTopItem {
  key: string;
  name: string;
  sub: string;
  primary: string;
  href?: string;
  breach?: boolean;
}

/** Compact ranked Top-3 card used on Overview and every profile Overview tab. */
export function Top3MiniCard({
  title,
  items,
  loading,
  errorText,
}: {
  title: string;
  items: MiniTopItem[];
  loading?: boolean;
  errorText?: string | null;
}) {
  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-card">
      <div className="border-b border-[var(--border-soft)] bg-[var(--bg-subtle)]/50 px-2.5 py-1.5 text-[10.5px] font-extrabold uppercase tracking-wide text-[var(--ink-secondary)]">
        {title}
      </div>
      {loading ? (
        <div className="space-y-1.5 p-2.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-6 animate-pulse rounded bg-[var(--bg-subtle)]" />
          ))}
        </div>
      ) : errorText ? (
        <div className="px-2.5 py-4 text-center text-[11px] font-medium text-[var(--rose)]">{errorText}</div>
      ) : items.length === 0 ? (
        <div className="px-2.5 py-4 text-center text-[11px] text-[var(--ink-faint)]">No data</div>
      ) : (
        <div className="divide-y divide-[var(--border-soft)]">
          {items.map((it, idx) => {
            const inner = (
              <>
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded bg-[var(--bg-subtle)] font-mono-num text-[9.5px] font-bold text-[var(--ink-secondary)]">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="truncate text-[11.5px] font-bold text-[var(--ink-primary)]" title={it.name}>
                      {it.name}
                    </div>
                    <div className="truncate font-mono-num text-[10px] text-[var(--ink-muted)]" title={it.sub}>
                      {it.sub}
                    </div>
                  </div>
                </div>
                <span
                  className={`shrink-0 font-mono-num text-[11.5px] font-extrabold ${
                    it.breach ? "text-[var(--rose)]" : "text-[var(--accent)]"
                  }`}
                >
                  {it.primary}
                </span>
              </>
            );
            if (it.href) {
              return (
                <AppLink
                  key={it.key}
                  href={it.href}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 transition-colors hover:bg-[var(--accent-soft)]"
                >
                  {inner}
                </AppLink>
              );
            }
            return (
              <div key={it.key} className="flex items-center justify-between gap-2 px-2.5 py-1.5">
                {inner}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Rich detailed Category 3 panel for the `Cat 3` mini-nav tab inside every profile. */
export function ProfileCat3Detail({
  rows,
  title = "Category 3 Detailed View",
  contextLabel = "this profile",
  loading,
}: {
  rows: Cat3Row[];
  title?: string;
  contextLabel?: string;
  loading?: boolean;
}) {
  const total = useMemo(() => rows.reduce((a, r) => a + (Number(r.task_count) || 0), 0), [rows]);
  const colorByCat = useMemo(() => {
    const map = new Map<string, string>();
    rows.forEach((r, idx) => map.set(r.category_3, getDistinctCatColor(idx)));
    return map;
  }, [rows]);

  const cols = useMemo<ColumnDef<Cat3Row, unknown>[]>(
    () => [
      {
        accessorKey: "category_3",
        header: "Category 3",
        cell: ({ row }) => {
          const cat = row.original.category_3;
          const color = colorByCat.get(cat) || CHART_PALETTE.slate;
          return (
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
              {isSafetyCat3(cat) && (
                <span className="inline-flex items-center rounded border border-[var(--rose-border)] bg-[var(--rose-soft)] px-1 py-0.5 text-[9px] font-bold text-[var(--rose)]">
                  SAFETY
                </span>
              )}
              <AppLink
                href={`/cat3/${encodeURIComponent(cat)}`}
                className="font-semibold text-[var(--accent)] hover:underline"
              >
                {cat}
              </AppLink>
            </div>
          );
        },
      },
      {
        accessorKey: "leg",
        header: "Leg",
        cell: ({ getValue }) => <LegBadge leg={String(getValue() || "FORWARD")} />,
      },
      {
        accessorKey: "task_count",
        header: () => <span className="block text-right">Tasks</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => <span className="font-mono-num font-extrabold">{fmtInt(getValue() as number)}</span>,
      },
      {
        accessorKey: "share_pct",
        header: () => <span className="block text-right">Share %</span>,
        meta: { numeric: true },
        cell: ({ row }) => {
          const pct = total > 0 ? ((Number(row.original.task_count) || 0) / total) * 100 : Number(row.original.share_pct || 0);
          return <span className="font-mono-num">{pct.toFixed(2)}%</span>;
        },
      },
      {
        accessorKey: "dexter_count",
        header: () => <span className="block text-right">Hubs</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => fmtInt(getValue() as number),
      },
    ],
    [colorByCat, total]
  );

  return (
    <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
      <div className="min-w-0 xl:col-span-4">
        <Category3Card rows={rows} title="Category 3 Distribution" loading={loading} />
      </div>
      <div className="min-w-0 xl:col-span-8">
        <SectionCard
          title={`${title} (${fmtInt(rows.length)})`}
          subtitle={`All Category 3 drivers for ${contextLabel}. Click any category for Region/CL/AL/Hub/Dexter/Agent drilldown.`}
          bodyClassName="p-0"
        >
          <DataTable
            data={rows}
            columns={cols}
            initialSorting={[{ id: "task_count", desc: true }]}
            searchable
            searchPlaceholder="Search Category 3..."
            defaultPageSize={20}
            maxHeightClass="max-h-[520px]"
            loading={loading}
            emptyText="No Category 3 tasks recorded for this profile."
          />
        </SectionCard>
      </div>
    </div>
  );
}
