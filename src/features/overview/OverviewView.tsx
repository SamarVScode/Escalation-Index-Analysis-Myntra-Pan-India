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
import { PageHeader, RankedNumbersCard, SectionCard, SummaryKpiStrip } from "@/components/layout/PageChrome";
import { ProfileTrendCard } from "@/components/layout/ProfileSections";
import { DonutChart, getDistinctCatColor } from "@/components/charts/Charts";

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
  const totalCatTasks = Math.max(1, (filteredModel?.by_category_3 || []).reduce((a, c) => a + (Number(c.task_count) || 0), 0));
  const fwdTotal = Number(s?.total_forward_task) || 0;
  const revTotal = Number(s?.total_reverse_task) || 0;
  const ofdTotal = Number(s?.total_ofd) || 0;
  const ofpTotal = Number(s?.total_ofp) || 0;
  const fwdShare = fwdTotal + revTotal > 0 ? ((fwdTotal / (fwdTotal + revTotal)) * 100).toFixed(1) : "0.0";
  const revShare = fwdTotal + revTotal > 0 ? ((revTotal / (fwdTotal + revTotal)) * 100).toFixed(1) : "0.0";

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
          <SectionCard title="Forward vs Reverse Split" bodyClassName="p-4">
            <div className="h-[175px]">
              <DonutChart
                labels={["Forward (incl. Delayed)", "Reverse"]}
                data={[fwdTotal, revTotal]}
                colors={["#4F46E5", "#0F766E"]}
                centerText={fmtInt(s?.total_tasks)}
              />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2.5 text-[12px]">
              <div className="rounded-lg border border-[#c7d2fe] bg-[#eef2ff] px-3 py-2.5 dark:border-[#4f46e5]/40 dark:bg-[#4f46e5]/15">
                <div className="flex items-center justify-between font-bold text-[#4F46E5] dark:text-[#A5B4FC]">
                  <span>Forward</span>
                  <span className="font-mono-num">{fwdShare}%</span>
                </div>
                <div className="mt-0.5 font-mono-num text-[20px] font-extrabold text-[var(--ink-primary)]">{fmtInt(fwdTotal)}</div>
                <div className="font-mono-num text-[11px] font-semibold text-[var(--ink-muted)]">OFD: {fmtInt(ofdTotal)}</div>
              </div>
              <div className="rounded-lg border border-[#99f6e4] bg-[#f0fdfa] px-3 py-2.5 dark:border-[#0f766e]/50 dark:bg-[#0f766e]/20">
                <div className="flex items-center justify-between font-bold text-[#0F766E] dark:text-[#5EEAD4]">
                  <span>Reverse</span>
                  <span className="font-mono-num">{revShare}%</span>
                </div>
                <div className="mt-0.5 font-mono-num text-[20px] font-extrabold text-[var(--ink-primary)]">{fmtInt(revTotal)}</div>
                <div className="font-mono-num text-[11px] font-semibold text-[var(--ink-muted)]">OFP: {fmtInt(ofpTotal)}</div>
              </div>
            </div>
          </SectionCard>
          <RankedNumbersCard
            title="Top Category 3 Drivers"
            subtitle="Delayed categories count as Forward"
            valueLabel="Tasks · Share"
            emptyText="No categories."
            items={topCats.map((c, idx) => ({
              key: `${c.category_3}-${c.leg}`,
              label: c.category_3,
              sublabel: c.leg === "REVERSE" ? "Reverse" : c.is_delayed ? "Delayed (Forward)" : "Forward",
              value: c.task_count,
              sharePct: (Number(c.task_count) / totalCatTasks) * 100,
              color: getDistinctCatColor(idx),
            }))}
          />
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
