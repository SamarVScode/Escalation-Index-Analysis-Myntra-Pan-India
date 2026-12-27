"use client";

import React, { useMemo } from "react";
import { AppLink } from "@/components/layout/PreserveQueryLink";
import type { ColumnDef } from "@tanstack/react-table";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useAgentAnalytics } from "@/lib/api/hooks";
import {
  FWD_EI_THRESHOLD,
  REV_EI_THRESHOLD,
  type SourceDCRow,
} from "@/lib/contracts/escalation";
import { fmtInt } from "@/lib/aggregation/math";
import { DataTable } from "@/components/data-table/DataTable";
import { EiBadge, isDirectParentDc } from "@/components/ui/Badges";
import { PageHeader, RankedNumbersCard, SectionCard, SummaryKpiStrip } from "@/components/layout/PageChrome";
import { PeriodEiStrip } from "@/components/layout/PeriodEiStrip";
import { ProfileTrendCard, Top3MiniCard, type MiniTopItem } from "@/components/layout/ProfileSections";
import { DonutChart, getDistinctCatColor } from "@/components/charts/Charts";
import { agentProfileHref } from "@/components/tables/TopAgentsTable";

export function OverviewView() {
  const { filteredModel, summaryLoading, summaryFetching, startDate, endDate, filters } = useWorkspace();
  const s = filteredModel?.summary;

  const agentTopQuery = useAgentAnalytics(
    {
      start_date: startDate,
      end_date: endDate,
      granularity: "daily",
      region: filters.region || undefined,
      cl: filters.cl || undefined,
      al: filters.al || undefined,
      source_dc: filters.source_dc || undefined,
      dexter: filters.dexter || undefined,
      limit: 100,
    },
    Boolean(startDate && endDate)
  );

  const top3 = useMemo(() => {
    const cls = [...(filteredModel?.by_cl || [])]
      .sort((a, b) => (b.total_tasks || 0) - (a.total_tasks || 0))
      .slice(0, 3)
      .map<MiniTopItem>((r) => ({
        key: r.cl,
        name: r.cl,
        sub: `F ${fmtInt(r.forward_task)} · R ${fmtInt(r.reverse_task)}`,
        primaryLabel: "F",
        primary: r.fwd_task_per_1k !== null ? Number(r.fwd_task_per_1k).toFixed(2) : "—",
        breach: r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD,
        secondaryLabel: "R",
        secondary: r.rev_task_per_1k !== null ? Number(r.rev_task_per_1k).toFixed(2) : "—",
        secondaryBreach: r.rev_task_per_1k !== null && r.rev_task_per_1k > REV_EI_THRESHOLD,
        href: `/cl/${encodeURIComponent(r.cl)}`,
      }));
    const als = [...(filteredModel?.by_al || [])]
      .sort((a, b) => (b.total_tasks || 0) - (a.total_tasks || 0))
      .slice(0, 3)
      .map<MiniTopItem>((r) => ({
        key: r.al,
        name: r.al,
        sub: `F ${fmtInt(r.forward_task)} · R ${fmtInt(r.reverse_task)}`,
        primaryLabel: "F",
        primary: r.fwd_task_per_1k !== null ? Number(r.fwd_task_per_1k).toFixed(2) : "—",
        breach: r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD,
        secondaryLabel: "R",
        secondary: r.rev_task_per_1k !== null ? Number(r.rev_task_per_1k).toFixed(2) : "—",
        secondaryBreach: r.rev_task_per_1k !== null && r.rev_task_per_1k > REV_EI_THRESHOLD,
        href: `/al/${encodeURIComponent(r.al)}`,
      }));
    const dcs = [...(filteredModel?.by_source_dc || [])]
      .sort((a, b) => (b.total_tasks || 0) - (a.total_tasks || 0))
      .slice(0, 3)
      .map<MiniTopItem>((r) => ({
        key: r.source_dc,
        name: r.source_dc,
        sub: `F ${fmtInt(r.forward_task)} · R ${fmtInt(r.reverse_task)}`,
        primaryLabel: "F",
        primary: r.fwd_task_per_1k !== null ? Number(r.fwd_task_per_1k).toFixed(2) : "—",
        breach: r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD,
        secondaryLabel: "R",
        secondary: r.rev_task_per_1k !== null ? Number(r.rev_task_per_1k).toFixed(2) : "—",
        secondaryBreach: r.rev_task_per_1k !== null && r.rev_task_per_1k > REV_EI_THRESHOLD,
        href: `/source-dc/${encodeURIComponent(r.source_dc)}`,
      }));
    const dexters = [...(filteredModel?.by_dexter || [])]
      .filter((r) => !(isDirectParentDc(r) && (Number(r.ofd) || 0) === 0))
      .sort((a, b) => (b.total_tasks || 0) - (a.total_tasks || 0))
      .slice(0, 3)
      .map<MiniTopItem>((r) => ({
        key: r.dexter,
        name: r.dexter,
        sub: `${r.source_dc} · F ${fmtInt(r.forward_task)} · R ${fmtInt(r.reverse_task)}`,
        primaryLabel: "F",
        primary: r.fwd_task_per_1k !== null ? Number(r.fwd_task_per_1k).toFixed(2) : "—",
        breach: r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD,
        secondaryLabel: "R",
        secondary: r.rev_task_per_1k !== null ? Number(r.rev_task_per_1k).toFixed(2) : "—",
        secondaryBreach: r.rev_task_per_1k !== null && r.rev_task_per_1k > REV_EI_THRESHOLD,
        href: `/dexters/${encodeURIComponent(r.dexter)}`,
      }));
    const agents = [...(agentTopQuery.data?.agents || [])]
      .sort((a, b) => (b.total_task || 0) - (a.total_task || 0))
      .slice(0, 3)
      .map<MiniTopItem>((a) => ({
        key: `${a.casper_fhr_id}-${a.agent_name}`,
        name: a.agent_name,
        sub: `${a.dc} · ${fmtInt(a.total_task)} tasks (${fmtInt(a.forward_task)}/${fmtInt(a.reverse_task)})`,
        primaryLabel: "F",
        primary: a.fwd_task_per_1k !== null && a.fwd_task_per_1k !== undefined ? Number(a.fwd_task_per_1k).toFixed(1) : "—",
        breach: a.fwd_task_per_1k !== null && a.fwd_task_per_1k !== undefined && a.fwd_task_per_1k > FWD_EI_THRESHOLD,
        secondaryLabel: "R",
        secondary: a.rev_task_per_1k !== null && a.rev_task_per_1k !== undefined ? Number(a.rev_task_per_1k).toFixed(1) : "—",
        secondaryBreach: a.rev_task_per_1k !== null && a.rev_task_per_1k !== undefined && a.rev_task_per_1k > REV_EI_THRESHOLD,
        href: agentProfileHref({
          casper_fhr_id: a.casper_fhr_id,
          agent_name: a.agent_name,
          dexter: a.dc,
          source_dc: a.source_dc,
        }),
      }));
    return { cls, als, dcs, dexters, agents };
  }, [filteredModel, agentTopQuery.data?.agents]);

  const breachingSourceDcs = useMemo(() => {
    const list = (filteredModel?.by_source_dc || []).filter(
      (dc) =>
        (dc.fwd_task_per_1k !== null && dc.fwd_task_per_1k > FWD_EI_THRESHOLD) ||
        (dc.rev_task_per_1k !== null && dc.rev_task_per_1k > REV_EI_THRESHOLD)
    );
    return [...list]
      .sort((a, b) => (b.total_tasks || 0) - (a.total_tasks || 0))
      .slice(0, 10);
  }, [filteredModel?.by_source_dc]);

  const totalBreachingSourceDcs = useMemo(
    () =>
      (filteredModel?.by_source_dc || []).filter(
        (dc) =>
          (dc.fwd_task_per_1k !== null && dc.fwd_task_per_1k > FWD_EI_THRESHOLD) ||
          (dc.rev_task_per_1k !== null && dc.rev_task_per_1k > REV_EI_THRESHOLD)
      ).length,
    [filteredModel?.by_source_dc]
  );

  const columns = useMemo<ColumnDef<SourceDCRow, unknown>[]>(
    () => [
      {
        accessorKey: "source_dc",
        header: "Source DC",
        cell: ({ row }) => (
          <AppLink
            href={`/source-dc/${encodeURIComponent(row.original.source_dc)}`}
            className="font-semibold text-[var(--accent)] hover:underline"
          >
            {row.original.source_dc}
          </AppLink>
        ),
      },
      { accessorKey: "region", header: "Region" },
      {
        accessorKey: "al",
        header: "AL",
        cell: ({ getValue }) => {
          const al = String(getValue() || "");
          return al && al !== "Unassigned" ? (
            <AppLink href={`/al/${encodeURIComponent(al)}`} className="hover:text-[var(--accent)] hover:underline">
              {al}
            </AppLink>
          ) : (
            <span className="text-[var(--ink-faint)]">—</span>
          );
        },
      },
      {
        accessorKey: "ofd",
        header: () => <span className="block text-right">OFD</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => fmtInt(getValue() as number),
      },
      {
        accessorKey: "forward_task",
        header: () => <span className="block text-right">Fwd</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => (
          <span className="font-semibold text-[#4F46E5] dark:text-[#818CF8]">
            {fmtInt(getValue() as number)}
          </span>
        ),
      },
      {
        accessorKey: "fwd_task_per_1k",
        header: () => <span className="block text-right">Fwd EI</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} />,
      },
      {
        accessorKey: "ofp",
        header: () => <span className="block text-right">OFP</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => fmtInt(getValue() as number),
      },
      {
        accessorKey: "reverse_task",
        header: () => <span className="block text-right">Rev</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => (
          <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
            {fmtInt(getValue() as number)}
          </span>
        ),
      },
      {
        accessorKey: "rev_task_per_1k",
        header: () => <span className="block text-right">Rev EI</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} />,
      },
      {
        accessorKey: "total_tasks",
        header: () => <span className="block text-right">Total</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => <span className="font-extrabold">{fmtInt(getValue() as number)}</span>,
      },
    ],
    []
  );

  const topCats = (filteredModel?.by_category_3 || []).slice(0, 8);
  const totalCatTasks = Math.max(
    1,
    (filteredModel?.by_category_3 || []).reduce((a, c) => a + (Number(c.task_count) || 0), 0)
  );
  const fwdTotal = Number(s?.total_forward_task) || 0;
  const revTotal = Number(s?.total_reverse_task) || 0;
  const ofdTotal = Number(s?.total_ofd) || 0;
  const ofpTotal = Number(s?.total_ofp) || 0;
  const fwdShare = fwdTotal + revTotal > 0 ? ((fwdTotal / (fwdTotal + revTotal)) * 100).toFixed(1) : "0.0";
  const revShare = fwdTotal + revTotal > 0 ? ((revTotal / (fwdTotal + revTotal)) * 100).toFixed(1) : "0.0";

  return (
    <div className="space-y-3">
      <PageHeader
        title="Overview"
        subtitle="Network-wide escalation health. DELAYED_DELIVERY is excluded from EI (viewable via Tickets checkbox)."
      />
      <SummaryKpiStrip summary={s} loading={summaryLoading} />

      {/* 5-Period EI Strip: Today · Yesterday · This Week · Prev Week · Prev-Prev Week */}
      <PeriodEiStrip
        scope={{
          region: filters.region || undefined,
          cl: filters.cl || undefined,
          al: filters.al || undefined,
          source_dc: filters.source_dc || undefined,
          dexter: filters.dexter || undefined,
          leg: filters.leg || undefined,
        }}
      />

      {/* Top 3 Hierarchical Snapshot: CL · AL · Source DC · Dexter · Agent */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <Top3MiniCard title="Top 3 CLs (Fwd / Rev EI)" items={top3.cls} loading={summaryLoading} />
        <Top3MiniCard title="Top 3 ALs (Fwd / Rev EI)" items={top3.als} loading={summaryLoading} />
        <Top3MiniCard title="Top 3 Source DCs (Fwd / Rev EI)" items={top3.dcs} loading={summaryLoading} />
        <Top3MiniCard title="Top 3 Dexters (Fwd / Rev EI)" items={top3.dexters} loading={summaryLoading} />
        <Top3MiniCard
          title="Top 3 Agents (Fwd / Rev EI)"
          items={top3.agents}
          loading={agentTopQuery.isLoading}
          errorText={agentTopQuery.isError ? "Failed to load agents" : null}
        />
      </div>

      {/* Row 2: Perfectly balanced Trend + Forward/Reverse Split */}
      <div className="grid grid-cols-1 items-stretch gap-3 xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-8">
          <ProfileTrendCard title="Network Trend" dailyTrend={filteredModel?.daily_trend || []} loading={summaryLoading} />
        </div>
        <div className="min-w-0 xl:col-span-4">
          <SectionCard
            title="Forward vs Reverse Split"
            subtitle="Share of total escalation tasks"
            className="flex h-full flex-col"
            bodyClassName="flex flex-1 flex-col justify-between p-3"
          >
            <div className="flex flex-1 items-center justify-center">
              <DonutChart
                labels={["Forward", "Reverse"]}
                data={[fwdTotal, revTotal]}
                colors={["#4F46E5", "#0F766E"]}
                centerText={fmtInt(s?.total_tasks)}
                centerSubtext="total"
                sizeClassName="h-[140px] w-[140px]"
              />
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 text-[11.5px]">
              <div className="rounded-md border border-[#c7d2fe] bg-[#eef2ff] px-2.5 py-1.5 dark:border-[#4f46e5]/40 dark:bg-[#4f46e5]/15">
                <div className="flex items-center justify-between font-bold text-[#4F46E5] dark:text-[#A5B4FC]">
                  <span>Forward</span>
                  <span className="font-mono-num">{fwdShare}%</span>
                </div>
                <div className="font-mono-num text-[16px] font-extrabold text-[var(--ink-primary)]">
                  {fmtInt(fwdTotal)}
                </div>
                <div className="font-mono-num text-[10px] font-semibold text-[var(--ink-muted)]">
                  OFD: {fmtInt(ofdTotal)}
                </div>
              </div>
              <div className="rounded-md border border-[#99f6e4] bg-[#f0fdfa] px-2.5 py-1.5 dark:border-[#0f766e]/50 dark:bg-[#0f766e]/20">
                <div className="flex items-center justify-between font-bold text-[#0F766E] dark:text-[#5EEAD4]">
                  <span>Reverse</span>
                  <span className="font-mono-num">{revShare}%</span>
                </div>
                <div className="font-mono-num text-[16px] font-extrabold text-[var(--ink-primary)]">
                  {fmtInt(revTotal)}
                </div>
                <div className="font-mono-num text-[10px] font-semibold text-[var(--ink-muted)]">
                  OFP: {fmtInt(ofpTotal)}
                </div>
              </div>
            </div>
          </SectionCard>
        </div>
      </div>

      {/* Row 3: Perfectly balanced Top Category 3 Drivers + Breaching Dexter Hubs */}
      <div className="grid grid-cols-1 items-start gap-3 xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-4">
          <RankedNumbersCard
            title="Top Category 3 Drivers"
            subtitle="DELAYED_DELIVERY excluded from EI"
            valueLabel="Tasks · Share"
            emptyText="No categories."
            items={topCats.map((c, idx) => ({
              key: `${c.category_3}-${c.leg}`,
              label: c.category_3,
              sublabel: c.leg === "REVERSE" ? "Reverse" : "Forward",
              value: c.task_count,
              sharePct: (Number(c.task_count) / totalCatTasks) * 100,
              color: getDistinctCatColor(idx),
            }))}
          />
        </div>
        <div className="min-w-0 xl:col-span-8">
          <SectionCard
            title={`Breaching Source DCs — Top 10 (of ${fmtInt(totalBreachingSourceDcs)})`}
            subtitle={`Overall Source DCs breaching Forward EI > ${FWD_EI_THRESHOLD} or Reverse EI > ${REV_EI_THRESHOLD}`}
            actions={
              <AppLink
                href="/source-dc"
                className="rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--accent)] hover:opacity-90"
              >
                View all →
              </AppLink>
            }
            bodyClassName="p-0"
          >
            <DataTable
              data={breachingSourceDcs}
              columns={columns}
              initialSorting={[{ id: "total_tasks", desc: true }]}
              stickyFirstCol
              defaultPageSize={10}
              maxHeightClass="max-h-[440px]"
              loading={summaryLoading}
              fetching={summaryFetching}
              emptyText="No breaching Source DCs in current scope."
            />
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
