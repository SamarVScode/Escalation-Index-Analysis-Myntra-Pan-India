"use client";

import React, { useMemo } from "react";
import { AppLink } from "@/components/layout/PreserveQueryLink";
import type { ColumnDef } from "@tanstack/react-table";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import {
  FWD_EI_THRESHOLD,
  REV_EI_THRESHOLD,
  type DexterRow,
} from "@/lib/contracts/escalation";
import { fmtInt } from "@/lib/aggregation/math";
import { DataTable } from "@/components/data-table/DataTable";
import { EiBadge } from "@/components/ui/Badges";
import { PageHeader, SectionCard, SummaryKpiStrip } from "@/components/layout/PageChrome";
import { ProfileTrendCard } from "@/components/layout/ProfileSections";
import { CHART_PALETTE, DonutChart } from "@/components/charts/Charts";

export function OverviewView() {
  const { filteredModel, summaryLoading } = useWorkspace();
  const s = filteredModel?.summary;

  const breaching = useMemo(() => {
    const list = (filteredModel?.by_dexter || []).filter(
      (h) =>
        (h.fwd_task_per_1k !== null && h.fwd_task_per_1k > FWD_EI_THRESHOLD) ||
        (h.rev_task_per_1k !== null && h.rev_task_per_1k > REV_EI_THRESHOLD)
    );
    return [...list].sort((a, b) => {
      const ra = Math.max((a.fwd_task_per_1k ?? 0) / FWD_EI_THRESHOLD, (a.rev_task_per_1k ?? 0) / REV_EI_THRESHOLD);
      const rb = Math.max((b.fwd_task_per_1k ?? 0) / FWD_EI_THRESHOLD, (b.rev_task_per_1k ?? 0) / REV_EI_THRESHOLD);
      return rb - ra;
    });
  }, [filteredModel?.by_dexter]);

  const columns = useMemo<ColumnDef<DexterRow, unknown>[]>(
    () => [
      {
        accessorKey: "dexter",
        header: "Dexter",
        cell: ({ row }) => (
          <AppLink href={`/dexters/${encodeURIComponent(row.original.dexter)}`} className="font-semibold text-[var(--accent)] hover:underline">
            {row.original.dexter}
          </AppLink>
        ),
      },
      {
        accessorKey: "source_dc",
        header: "Source DC",
        cell: ({ row }) => (
          <AppLink href={`/source-dc/${encodeURIComponent(row.original.source_dc)}`} className="hover:text-[var(--accent)] hover:underline">
            {row.original.source_dc}
          </AppLink>
        ),
      },
      { accessorKey: "region", header: "Region" },
      { accessorKey: "forward_task", header: () => <span className="block text-right">Fwd (incl. Delayed)</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: { numeric: true }, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
      { accessorKey: "reverse_task", header: () => <span className="block text-right">Rev</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: { numeric: true }, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
      { accessorKey: "total_tasks", header: () => <span className="block text-right">Total</span>, meta: { numeric: true }, cell: ({ getValue }) => <span className="font-bold">{fmtInt(getValue() as number)}</span> },
    ],
    []
  );

  const topCats = (filteredModel?.by_category_3 || []).slice(0, 8);
  const maxCat = Math.max(1, ...topCats.map((c) => c.task_count));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Overview"
        subtitle="Network-wide escalation health. Forward counts include DELAYED_DELIVERY tasks."
      />
      <SummaryKpiStrip summary={s} loading={summaryLoading} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <ProfileTrendCard title="Network Trend" dailyTrend={filteredModel?.daily_trend || []} loading={summaryLoading} />
        </div>
        <div className="space-y-5">
          <SectionCard title="Escalation Split" bodyClassName="p-3">
            <div className="h-[180px]">
              <DonutChart
                labels={["Forward (incl. Delayed)", "Reverse"]}
                data={[Number(s?.total_forward_task) || 0, Number(s?.total_reverse_task) || 0]}
                colors={[CHART_PALETTE.cobalt, CHART_PALETTE.teal]}
                centerText={fmtInt(s?.total_tasks)}
              />
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 text-[12px]">
              <div className="rounded-lg border border-[var(--border-soft)] px-3 py-2">
                <div className="text-[var(--ink-muted)]">Forward</div>
                <div className="font-mono-num text-[16px] font-bold">{fmtInt(s?.total_forward_task)}</div>
              </div>
              <div className="rounded-lg border border-[var(--border-soft)] px-3 py-2">
                <div className="text-[var(--ink-muted)]">Reverse</div>
                <div className="font-mono-num text-[16px] font-bold">{fmtInt(s?.total_reverse_task)}</div>
              </div>
            </div>
          </SectionCard>
          <SectionCard title="Top Category 3 Drivers" subtitle="Delayed categories count as Forward" bodyClassName="p-4">
            {topCats.length === 0 ? (
              <div className="py-4 text-center text-[12.5px] text-[var(--ink-muted)]">No categories.</div>
            ) : (
              <div className="space-y-2.5">
                {topCats.map((c) => (
                  <div key={`${c.category_3}-${c.leg}`}>
                    <div className="mb-1 flex items-center justify-between gap-2 text-[12px]">
                      <span className="truncate text-[var(--ink-secondary)]" title={c.category_3}>{c.category_3}</span>
                      <span className="shrink-0 font-mono-num font-bold">{fmtInt(c.task_count)}</span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(3, Math.round((c.task_count / maxCat) * 100))}%`,
                          background: c.leg === "REVERSE" ? CHART_PALETTE.teal : CHART_PALETTE.cobalt,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>
      </div>
      <SectionCard
        title={`Breaching Dexter Hubs (${fmtInt(breaching.length)})`}
        subtitle={`Forward EI > ${FWD_EI_THRESHOLD} or Reverse EI > ${REV_EI_THRESHOLD}`}
        bodyClassName="p-0"
      >
        <DataTable
          data={breaching}
          columns={columns}
          initialSorting={[{ id: "total_tasks", desc: true }]}
          stickyFirstCol
          defaultPageSize={15}
          maxHeightClass="max-h-[420px]"
          emptyText="No breaches in current scope."
        />
      </SectionCard>
    </div>
  );
}
