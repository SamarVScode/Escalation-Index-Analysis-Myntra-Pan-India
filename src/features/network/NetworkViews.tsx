"use client";

import React, { useMemo, useState } from "react";
import { AppLink } from "@/components/layout/PreserveQueryLink";
import type { ColumnDef } from "@tanstack/react-table";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useAgentAnalytics, useScopedTrend } from "@/lib/api/hooks";
import {
  FWD_EI_THRESHOLD,
  REV_EI_THRESHOLD,
  type ALRow,
  type AgentEntityRow,
  type CLRow,
  type DexterRow,
  type RegionRow,
  type SummaryKpi,
  type TopAgentRow,
} from "@/lib/contracts/escalation";
import { calcWeightedEI, fmtInt } from "@/lib/aggregation/math";
import { DataTable } from "@/components/data-table/DataTable";
import { TopAgentsTable } from "@/components/tables/TopAgentsTable";
import { DataStatusBadge, DirectDcBadge, EiBadge, isDirectParentDc } from "@/components/ui/Badges";
import { MetricKpiStrip, PageHeader, ProfileTabs, RankedNumbersCard, SectionCard, SummaryKpiStrip } from "@/components/layout/PageChrome";
import { PeriodEiStrip } from "@/components/layout/PeriodEiStrip";
import { Category3Card, ProfileCat3Detail, ProfileTrendCard, Top3MiniCard } from "@/components/layout/ProfileSections";
import { agentProfileHref } from "@/components/tables/TopAgentsTable";

function toTopAgentRows(agents: AgentEntityRow[] = []): TopAgentRow[] {
  const sorted = [...agents].sort((a, b) => b.total_task - a.total_task || b.forward_task - a.forward_task);
  const grandTotal = sorted.reduce((acc, a) => acc + (Number(a.total_task) || 0), 0);
  return sorted.map((a, idx) => ({
    rank: idx + 1,
    casper_fhr_id: a.casper_fhr_id || "NA",
    agent_name: a.agent_name,
    source_dc: a.source_dc || "",
    dexter: a.dc || "",
    ofd: Number(a.ofd) || 0,
    ofp: Number(a.ofp) || 0,
    forward_task: Number(a.forward_task) || 0,
    fwd_task_per_1k: a.fwd_task_per_1k ?? null,
    reverse_task: Number(a.reverse_task) || 0,
    rev_task_per_1k: a.rev_task_per_1k ?? null,
    total_task: Number(a.total_task) || 0,
    share_pct: grandTotal > 0 ? Number((((Number(a.total_task) || 0) / grandTotal) * 100).toFixed(2)) : 0,
    top_category_3: a.top_category_3 || null,
    top_category_count: Number(a.top_category_count) || 0,
  }));
}

function rollupSummary(rows: DexterRow[]): SummaryKpi {
  const ofd = rows.reduce((a, r) => a + (Number(r.ofd) || 0), 0);
  const fwd = rows.reduce((a, r) => a + (Number(r.forward_task) || 0), 0);
  const ofp = rows.reduce((a, r) => a + (Number(r.ofp) || 0), 0);
  const rev = rows.reduce((a, r) => a + (Number(r.reverse_task) || 0), 0);
  return {
    total_ofd: ofd,
    total_forward_task: fwd,
    fwd_task_per_1k: calcWeightedEI(fwd, ofd),
    total_ofp: ofp,
    total_reverse_task: rev,
    rev_task_per_1k: calcWeightedEI(rev, ofp),
    total_tasks: fwd + rev,
    total_cat3_tasks: 0,
    unique_source_dcs: new Set(rows.map((r) => r.source_dc)).size,
    unique_dexters: new Set(rows.map((r) => r.dexter)).size,
    dates_count: 0,
  };
}

const baseNumeric = { numeric: true } as const;

function dexterColumns(): ColumnDef<DexterRow, unknown>[] {
  return [
    {
      accessorKey: "dexter",
      header: "Dexter",
      cell: ({ row }) => (
        <span className="inline-flex items-center gap-1.5">
          <AppLink
            href={`/dexters/${encodeURIComponent(row.original.dexter)}`}
            className="font-semibold text-[var(--accent)] hover:underline"
          >
            {row.original.dexter}
          </AppLink>
          {isDirectParentDc(row.original) && <DirectDcBadge />}
        </span>
      ),
    },
    {
      accessorKey: "source_dc",
      header: "Source DC",
      cell: ({ row }) => (
        <AppLink
          href={`/source-dc/${encodeURIComponent(row.original.source_dc)}`}
          className="hover:text-[var(--accent)] hover:underline"
        >
          {row.original.source_dc}
        </AppLink>
      ),
    },
    { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
    {
      accessorKey: "forward_task",
      header: () => <span className="block text-right">Fwd (incl. Delayed)</span>,
      meta: baseNumeric,
      cell: ({ getValue }) => (
        <span className="font-semibold text-[#4F46E5] dark:text-[#818CF8]">{fmtInt(getValue() as number)}</span>
      ),
    },
    { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
    { accessorKey: "ofp", header: () => <span className="block text-right">OFP</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
    {
      accessorKey: "reverse_task",
      header: () => <span className="block text-right">Rev</span>,
      meta: baseNumeric,
      cell: ({ getValue }) => (
        <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF]">{fmtInt(getValue() as number)}</span>
      ),
    },
    { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
    { accessorKey: "total_tasks", header: () => <span className="block text-right">Total</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-extrabold">{fmtInt(getValue() as number)}</span> },
    { accessorKey: "data_status", header: "Status", cell: ({ getValue }) => <DataStatusBadge status={String(getValue() || "OK")} /> },
  ];
}

export function RegionsListView() {
  const { filteredModel, summaryLoading, summaryFetching } = useWorkspace();
  const rows = filteredModel?.by_region || [];
  const ranked = useMemo(
    () => [...rows].sort((a, b) => (b.fwd_task_per_1k ?? 0) - (a.fwd_task_per_1k ?? 0)).slice(0, 10),
    [rows]
  );
  const columns = useMemo<ColumnDef<RegionRow, unknown>[]>(
    () => [
      {
        accessorKey: "region",
        header: "Region",
        cell: ({ row }) => (
          <AppLink href={`/regions/${encodeURIComponent(row.original.region)}`} className="font-semibold text-[var(--accent)] hover:underline">
            {row.original.region}
          </AppLink>
        ),
      },
      { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "forward_task", header: () => <span className="block text-right">Fwd (incl. Delayed)</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-semibold text-[#4F46E5] dark:text-[#818CF8]">{fmtInt(getValue() as number)}</span> },
      { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
      { accessorKey: "ofp", header: () => <span className="block text-right">OFP</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "reverse_task", header: () => <span className="block text-right">Rev</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF]">{fmtInt(getValue() as number)}</span> },
      { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
      { accessorKey: "total_tasks", header: () => <span className="block text-right">Total</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-extrabold">{fmtInt(getValue() as number)}</span> },
      { accessorKey: "source_dc_count", header: () => <span className="block text-right">DCs</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "dexter_count", header: () => <span className="block text-right">Dexters</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "top_category_3", header: "Top Category 3", cell: ({ getValue }) => <span className="block max-w-[220px] truncate">{String(getValue() || "—")}</span> },
    ],
    []
  );
  const regStats = useMemo(() => {
    const breaching = rows.filter(
      (r) =>
        (r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD) ||
        (r.rev_task_per_1k !== null && r.rev_task_per_1k > REV_EI_THRESHOLD)
    ).length;
    const dcs = rows.reduce((a, r) => a + (Number(r.source_dc_count) || 0), 0);
    const dexs = rows.reduce((a, r) => a + (Number(r.dexter_count) || 0), 0);
    const worst = ranked[0];
    return { breaching, dcs, dexs, worst };
  }, [rows, ranked]);
  return (
    <div className="space-y-3">
      <PageHeader title="Regions" subtitle="Regional escalation performance. Click a region to open its focused profile." />
      <MetricKpiStrip
        ariaLabel="Regions directory KPIs"
        loading={summaryLoading}
        items={[
          { label: "Total Regions / Zones", value: fmtInt(rows.length), sub: "Active zones in range" },
          {
            label: "Breaching Regions",
            value: fmtInt(regStats.breaching),
            accentClass: regStats.breaching > 0 ? "text-[var(--rose)]" : "text-[var(--emerald)]",
            sub: `Fwd > ${FWD_EI_THRESHOLD} or Rev > ${REV_EI_THRESHOLD}`,
          },
          {
            label: "Highest Fwd EI Region",
            value: regStats.worst ? regStats.worst.region : "—",
            accentClass: "text-[#4F46E5] dark:text-[#818CF8]",
            badge: regStats.worst ? <EiBadge value={regStats.worst.fwd_task_per_1k} threshold={FWD_EI_THRESHOLD} /> : undefined,
            sub: regStats.worst ? `Fwd ${fmtInt(regStats.worst.forward_task)} / ${fmtInt(regStats.worst.ofd)} OFD` : "—",
          },
          { label: "Mapped Source DCs", value: fmtInt(regStats.dcs), sub: `${fmtInt(regStats.dexs)} Dexter rows across zones` },
        ]}
      />
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
        <SectionCard title={`All Regions (${fmtInt(rows.length)})`} bodyClassName="p-0" className="min-w-0 xl:col-span-2">
          <DataTable
            data={rows}
            columns={columns}
            initialSorting={[{ id: "total_tasks", desc: true }]}
            stickyFirstCol
            searchable
            searchPlaceholder="Search region, top Cat 3..."
            defaultPageSize={15}
            maxHeightClass="max-h-[460px]"
            loading={summaryLoading}
            fetching={summaryFetching}
          />
        </SectionCard>
        <RankedNumbersCard
          title="Highest Forward EI Regions"
          subtitle="Click a region to open its profile"
          valueLabel="Fwd EI"
          items={ranked.map((r) => ({
            key: r.region,
            label: r.region,
            sublabel: `Fwd ${fmtInt(r.forward_task)} / ${fmtInt(r.ofd)} · Rev ${fmtInt(r.reverse_task)} / ${fmtInt(r.ofp)}`,
            value: r.fwd_task_per_1k,
            threshold: FWD_EI_THRESHOLD,
            href: `/regions/${encodeURIComponent(r.region)}`,
          }))}
        />
      </div>
    </div>
  );
}

export function RegionProfileView({ region }: { region: string }) {
  const { allDexters, summaryLoading, summaryFetching, startDate, endDate } = useWorkspace();
  const [tab, setTab] = useState<"overview" | "cls" | "als" | "dcs" | "dexters" | "agents" | "cat3">("overview");
  const scopeDex = useMemo(() => allDexters.filter((d) => d.region === region), [allDexters, region]);
  const clGroups = useMemo(() => {
    const map = new Map<string, DexterRow[]>();
    scopeDex.forEach((d) => map.set(d.cl || "Unassigned", [...(map.get(d.cl || "Unassigned") || []), d]));
    return Array.from(map.entries()).map(([cl, list]) => ({ cl, ...rollupSummary(list) }));
  }, [scopeDex]);
  const alGroups = useMemo(() => {
    const map = new Map<string, DexterRow[]>();
    scopeDex.forEach((d) => map.set(d.al || "Unassigned", [...(map.get(d.al || "Unassigned") || []), d]));
    return Array.from(map.entries()).map(([al, list]) => ({ al, cl: list[0]?.cl || "Unassigned", ...rollupSummary(list) }));
  }, [scopeDex]);
  const dcGroups = useMemo(() => {
    const map = new Map<string, DexterRow[]>();
    scopeDex.forEach((d) => map.set(d.source_dc || "Unassigned", [...(map.get(d.source_dc || "Unassigned") || []), d]));
    return Array.from(map.entries()).map(([source_dc, list]) => ({
      source_dc,
      al: list[0]?.al || "Unassigned",
      cl: list[0]?.cl || "Unassigned",
      ...rollupSummary(list),
    }));
  }, [scopeDex]);
  const trend = useScopedTrend({ start_date: startDate, end_date: endDate, region, include_cat3: true });
  const trendCat3Count = trend.data?.by_category_3?.length ?? 0;
  const agentQuery = useAgentAnalytics(
    { start_date: startDate, end_date: endDate, granularity: "daily", region, limit: 500 },
    Boolean(startDate && endDate && region)
  );
  const topAgents = useMemo(() => toTopAgentRows(agentQuery.data?.agents), [agentQuery.data?.agents]);
  const summary = useMemo(() => {
    const base = rollupSummary(scopeDex);
    return { ...base, total_cat3_tasks: (trend.data?.by_category_3 || []).reduce((a, c) => a + (Number(c.task_count) || 0), 0) };
  }, [scopeDex, trend.data]);
  const clCols = useMemo<ColumnDef<(typeof clGroups)[number], unknown>[]>(
    () => [
      { accessorKey: "cl", header: "CL", cell: ({ row }) => <AppLink href={`/cl/${encodeURIComponent(row.original.cl)}`} className="font-semibold text-[var(--accent)] hover:underline">{row.original.cl}</AppLink> },
      { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "forward_task", header: () => <span className="block text-right">Fwd (incl. Delayed)</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-semibold text-[#4F46E5] dark:text-[#818CF8]">{fmtInt(getValue() as number)}</span> },
      { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
      { accessorKey: "ofp", header: () => <span className="block text-right">OFP</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "reverse_task", header: () => <span className="block text-right">Rev</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF]">{fmtInt(getValue() as number)}</span> },
      { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
      { accessorKey: "total_tasks", header: () => <span className="block text-right">Total</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-extrabold">{fmtInt(getValue() as number)}</span> },
    ],
    []
  );
  const alCols = useMemo<ColumnDef<(typeof alGroups)[number], unknown>[]>(
    () => [
      { accessorKey: "al", header: "AL", cell: ({ row }) => <AppLink href={`/al/${encodeURIComponent(row.original.al)}`} className="font-semibold text-[var(--accent)] hover:underline">{row.original.al}</AppLink> },
      { accessorKey: "cl", header: "CL" },
      { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "forward_task", header: () => <span className="block text-right">Fwd (incl. Delayed)</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-semibold text-[#4F46E5] dark:text-[#818CF8]">{fmtInt(getValue() as number)}</span> },
      { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
      { accessorKey: "ofp", header: () => <span className="block text-right">OFP</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "reverse_task", header: () => <span className="block text-right">Rev</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF]">{fmtInt(getValue() as number)}</span> },
      { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
      { accessorKey: "total_tasks", header: () => <span className="block text-right">Total</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-extrabold">{fmtInt(getValue() as number)}</span> },
    ],
    []
  );
  const dcCols = useMemo<ColumnDef<(typeof dcGroups)[number], unknown>[]>(
    () => [
      { accessorKey: "source_dc", header: "Source DC", cell: ({ row }) => <AppLink href={`/source-dc/${encodeURIComponent(row.original.source_dc)}`} className="font-semibold text-[var(--accent)] hover:underline">{row.original.source_dc}</AppLink> },
      { accessorKey: "al", header: "AL" },
      { accessorKey: "cl", header: "CL" },
      { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "forward_task", header: () => <span className="block text-right">Fwd (incl. Delayed)</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-semibold text-[#4F46E5] dark:text-[#818CF8]">{fmtInt(getValue() as number)}</span> },
      { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
      { accessorKey: "ofp", header: () => <span className="block text-right">OFP</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "reverse_task", header: () => <span className="block text-right">Rev</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF]">{fmtInt(getValue() as number)}</span> },
      { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
      { accessorKey: "total_tasks", header: () => <span className="block text-right">Total</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-extrabold">{fmtInt(getValue() as number)}</span> },
    ],
    []
  );
  return (
    <div className="space-y-3">
      <PageHeader
        title={region}
        profileType="Region Profile"
        subtitle={`Focused escalation summary for ${region} · ${startDate} to ${endDate}`}
        breadcrumbs={[{ label: "Regions", href: "/regions" }, { label: region }]}
      />
      <SummaryKpiStrip summary={summary} loading={summaryLoading || trend.isLoading} contextLabel={region} />
      <ProfileTabs
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "overview", label: "Overview" },
          { id: "cls", label: "CLs", count: clGroups.length },
          { id: "als", label: "ALs", count: alGroups.length },
          { id: "dcs", label: "Source DCs", count: dcGroups.length },
          { id: "dexters", label: "Dexters", count: scopeDex.length },
          { id: "agents", label: "Agents", count: agentQuery.isLoading && !topAgents.length ? "…" : topAgents.length },
          { id: "cat3", label: "Cat 3", count: trend.isLoading && trendCat3Count === 0 ? "…" : trendCat3Count },
        ]}
      />
      {tab === "overview" && (
        <div className="space-y-3">
          <PeriodEiStrip scope={{ region }} />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <Top3MiniCard
              title="Top 3 CLs"
              loading={summaryLoading}
              items={[...clGroups].sort((a, b) => b.total_tasks - a.total_tasks).slice(0, 3).map((r) => ({
                key: r.cl,
                name: r.cl,
                sub: `F ${fmtInt(r.total_forward_task)}/${fmtInt(r.total_ofd)} · R ${fmtInt(r.total_reverse_task)}/${fmtInt(r.total_ofp)}`,
                primary: r.fwd_task_per_1k !== null ? r.fwd_task_per_1k.toFixed(2) : fmtInt(r.total_tasks),
                href: `/cl/${encodeURIComponent(r.cl)}`,
                breach: r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD,
              }))}
            />
            <Top3MiniCard
              title="Top 3 ALs"
              loading={summaryLoading}
              items={[...alGroups].sort((a, b) => b.total_tasks - a.total_tasks).slice(0, 3).map((r) => ({
                key: r.al,
                name: r.al,
                sub: `F ${fmtInt(r.total_forward_task)}/${fmtInt(r.total_ofd)} · R ${fmtInt(r.total_reverse_task)}/${fmtInt(r.total_ofp)}`,
                primary: r.fwd_task_per_1k !== null ? r.fwd_task_per_1k.toFixed(2) : fmtInt(r.total_tasks),
                href: `/al/${encodeURIComponent(r.al)}`,
                breach: r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD,
              }))}
            />
            <Top3MiniCard
              title="Top 3 Source DCs"
              loading={summaryLoading}
              items={[...dcGroups].sort((a, b) => b.total_tasks - a.total_tasks).slice(0, 3).map((r) => ({
                key: r.source_dc,
                name: r.source_dc,
                sub: `F ${fmtInt(r.total_forward_task)}/${fmtInt(r.total_ofd)} · R ${fmtInt(r.total_reverse_task)}/${fmtInt(r.total_ofp)}`,
                primary: r.fwd_task_per_1k !== null ? r.fwd_task_per_1k.toFixed(2) : fmtInt(r.total_tasks),
                href: `/source-dc/${encodeURIComponent(r.source_dc)}`,
                breach: r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD,
              }))}
            />
            <Top3MiniCard
              title="Top 3 Dexters"
              loading={summaryLoading}
              items={[...scopeDex].filter((r) => !(isDirectParentDc(r) && (Number(r.ofd) || 0) === 0)).sort((a, b) => b.total_tasks - a.total_tasks).slice(0, 3).map((r) => ({
                key: r.dexter,
                name: r.dexter,
                sub: `${r.source_dc} · F ${fmtInt(r.forward_task)}/${fmtInt(r.ofd)}`,
                primary: r.fwd_task_per_1k !== null ? r.fwd_task_per_1k.toFixed(2) : fmtInt(r.total_tasks),
                href: `/dexters/${encodeURIComponent(r.dexter)}`,
                breach: r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD,
              }))}
            />
            <Top3MiniCard
              title="Top 3 Agents"
              loading={agentQuery.isLoading}
              errorText={agentQuery.isError ? "Failed to load agents" : null}
              items={topAgents.slice(0, 3).map((a) => ({
                key: `${a.casper_fhr_id}-${a.agent_name}`,
                name: a.agent_name,
                sub: `${a.dexter} · F ${fmtInt(a.forward_task)}${(a.ofd ?? 0) > 0 ? `/${fmtInt(a.ofd)}` : ""} · R ${fmtInt(a.reverse_task)}${(a.ofp ?? 0) > 0 ? `/${fmtInt(a.ofp)}` : ""}`,
                primary: fmtInt(a.total_task),
                href: agentProfileHref(a),
              }))}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
            <div className="min-w-0 xl:col-span-2">
              <ProfileTrendCard dailyTrend={trend.data?.daily_trend || []} loading={trend.isLoading} />
            </div>
            <div className="min-w-0">
              <Category3Card rows={trend.data?.by_category_3 || []} loading={trend.isLoading} />
            </div>
          </div>
        </div>
      )}
      {tab === "cat3" && (
        <ProfileCat3Detail rows={trend.data?.by_category_3 || []} title={`Category 3 in ${region}`} contextLabel={region} loading={trend.isLoading} />
      )}
      {tab === "cls" && (
        <SectionCard title={`CLs in Region (${fmtInt(clGroups.length)})`} bodyClassName="p-0">
          <DataTable
            data={clGroups}
            columns={clCols}
            initialSorting={[{ id: "total_tasks", desc: true }]}
            stickyFirstCol
            searchable
            searchPlaceholder="Search CL..."
            defaultPageSize={20}
            maxHeightClass="max-h-[540px]"
            loading={summaryLoading}
            fetching={summaryFetching}
          />
        </SectionCard>
      )}
      {tab === "als" && (
        <SectionCard title={`ALs in Region (${fmtInt(alGroups.length)})`} bodyClassName="p-0">
          <DataTable
            data={alGroups}
            columns={alCols}
            initialSorting={[{ id: "total_tasks", desc: true }]}
            stickyFirstCol
            searchable
            searchPlaceholder="Search AL, CL..."
            defaultPageSize={20}
            maxHeightClass="max-h-[540px]"
            loading={summaryLoading}
            fetching={summaryFetching}
          />
        </SectionCard>
      )}
      {tab === "dcs" && (
        <SectionCard title={`Source DCs in Region (${fmtInt(dcGroups.length)})`} bodyClassName="p-0">
          <DataTable
            data={dcGroups}
            columns={dcCols}
            initialSorting={[{ id: "total_tasks", desc: true }]}
            stickyFirstCol
            searchable
            searchPlaceholder="Search Source DC, AL, CL..."
            defaultPageSize={20}
            maxHeightClass="max-h-[540px]"
            loading={summaryLoading}
            fetching={summaryFetching}
          />
        </SectionCard>
      )}
      {tab === "dexters" && (
        <SectionCard title={`Dexter Hubs in Region (${fmtInt(scopeDex.length)})`} bodyClassName="p-0">
          <DataTable
            data={scopeDex}
            columns={dexterColumns()}
            initialSorting={[{ id: "total_tasks", desc: true }]}
            stickyFirstCol
            searchable
            searchPlaceholder="Search Dexter, Source DC..."
            defaultPageSize={20}
            maxHeightClass="max-h-[540px]"
            loading={summaryLoading}
            fetching={summaryFetching}
          />
        </SectionCard>
      )}
      {tab === "agents" && (
        <SectionCard
          title={`Top Agent Defaulters (${agentQuery.isLoading && !topAgents.length ? "…" : fmtInt(topAgents.length)})`}
          subtitle={`Attributed agents in ${region}. Click an agent to open their focused profile.`}
          bodyClassName="p-0"
        >
          <TopAgentsTable
            agents={topAgents}
            showSourceDc
            showDexter
            defaultPageSize={20}
            loading={agentQuery.isLoading}
            fetching={agentQuery.isFetching}
          />
        </SectionCard>
      )}
    </div>
  );
}

export function CLListView() {
  const { filteredModel, summaryLoading, summaryFetching } = useWorkspace();
  const rows = filteredModel?.by_cl || [];
  const columns = useMemo<ColumnDef<CLRow, unknown>[]>(
    () => [
      { accessorKey: "cl", header: "CL", cell: ({ row }) => <AppLink href={`/cl/${encodeURIComponent(row.original.cl)}`} className="font-semibold text-[var(--accent)] hover:underline">{row.original.cl}</AppLink> },
      { accessorKey: "regions", header: "Regions", cell: ({ getValue }) => <span className="text-[12px] text-[var(--ink-secondary)]">{(getValue() as string[])?.join(", ") || "—"}</span> },
      { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "forward_task", header: () => <span className="block text-right">Fwd (incl. Delayed)</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-semibold text-[#4F46E5] dark:text-[#818CF8]">{fmtInt(getValue() as number)}</span> },
      { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
      { accessorKey: "ofp", header: () => <span className="block text-right">OFP</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "reverse_task", header: () => <span className="block text-right">Rev</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF]">{fmtInt(getValue() as number)}</span> },
      { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
      { accessorKey: "total_tasks", header: () => <span className="block text-right">Total</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-extrabold">{fmtInt(getValue() as number)}</span> },
      { accessorKey: "al_count", header: () => <span className="block text-right">ALs</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "source_dc_count", header: () => <span className="block text-right">DCs</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
    ],
    []
  );
  const ranked = useMemo(() => [...rows].sort((a, b) => (b.fwd_task_per_1k ?? 0) - (a.fwd_task_per_1k ?? 0)).slice(0, 10), [rows]);
  const clStats = useMemo(() => {
    const breaching = rows.filter(
      (r) =>
        (r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD) ||
        (r.rev_task_per_1k !== null && r.rev_task_per_1k > REV_EI_THRESHOLD)
    ).length;
    const als = rows.reduce((a, r) => a + (Number(r.al_count) || 0), 0);
    const dcs = rows.reduce((a, r) => a + (Number(r.source_dc_count) || 0), 0);
    const worst = ranked[0];
    return { breaching, als, dcs, worst };
  }, [rows, ranked]);
  return (
    <div className="space-y-3">
      <PageHeader title="CL View" subtitle="Cluster Lead performance. Click a CL to open its focused profile." />
      <MetricKpiStrip
        ariaLabel="CL directory KPIs"
        loading={summaryLoading}
        items={[
          { label: "Total CLs", value: fmtInt(rows.length), sub: `${fmtInt(clStats.als)} Area Leads reporting` },
          {
            label: "Breaching CLs",
            value: fmtInt(clStats.breaching),
            accentClass: clStats.breaching > 0 ? "text-[var(--rose)]" : "text-[var(--emerald)]",
            sub: `Fwd > ${FWD_EI_THRESHOLD} or Rev > ${REV_EI_THRESHOLD}`,
          },
          {
            label: "Highest Fwd EI CL",
            value: clStats.worst ? clStats.worst.cl : "—",
            accentClass: "text-[#4F46E5] dark:text-[#818CF8]",
            badge: clStats.worst ? <EiBadge value={clStats.worst.fwd_task_per_1k} threshold={FWD_EI_THRESHOLD} /> : undefined,
            sub: clStats.worst ? `Fwd ${fmtInt(clStats.worst.forward_task)} / ${fmtInt(clStats.worst.ofd)} OFD` : "—",
          },
          { label: "Source DCs Covered", value: fmtInt(clStats.dcs), sub: rows.length > 0 ? `Avg ${(clStats.dcs / rows.length).toFixed(1)} DCs / CL` : "—" },
        ]}
      />
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
        <SectionCard title={`All CLs (${fmtInt(rows.length)})`} bodyClassName="p-0" className="min-w-0 xl:col-span-2">
          <DataTable
            data={rows}
            columns={columns}
            initialSorting={[{ id: "total_tasks", desc: true }]}
            stickyFirstCol
            searchable
            searchPlaceholder="Search CL, region..."
            defaultPageSize={15}
            maxHeightClass="max-h-[460px]"
            loading={summaryLoading}
            fetching={summaryFetching}
          />
        </SectionCard>
        <RankedNumbersCard
          title="Highest Forward EI CLs"
          subtitle="Click a CL to open its profile"
          valueLabel="Fwd EI"
          items={ranked.map((r) => ({
            key: r.cl,
            label: r.cl,
            sublabel: `Fwd ${fmtInt(r.forward_task)} / ${fmtInt(r.ofd)} · Rev ${fmtInt(r.reverse_task)} / ${fmtInt(r.ofp)}`,
            value: r.fwd_task_per_1k,
            threshold: FWD_EI_THRESHOLD,
            href: `/cl/${encodeURIComponent(r.cl)}`,
          }))}
        />
      </div>
    </div>
  );
}

export function CLProfileView({ cl }: { cl: string }) {
  const { allDexters, summaryLoading, summaryFetching, startDate, endDate } = useWorkspace();
  const [tab, setTab] = useState<"overview" | "als" | "dcs" | "dexters" | "agents" | "cat3">("overview");
  const scopeDex = useMemo(() => allDexters.filter((d) => d.cl === cl), [allDexters, cl]);
  const alGroups = useMemo(() => {
    const map = new Map<string, DexterRow[]>();
    scopeDex.forEach((d) => map.set(d.al || "Unassigned", [...(map.get(d.al || "Unassigned") || []), d]));
    return Array.from(map.entries()).map(([al, list]) => ({ al, ...rollupSummary(list) }));
  }, [scopeDex]);
  const dcGroups = useMemo(() => {
    const map = new Map<string, DexterRow[]>();
    scopeDex.forEach((d) => map.set(d.source_dc || "Unassigned", [...(map.get(d.source_dc || "Unassigned") || []), d]));
    return Array.from(map.entries()).map(([source_dc, list]) => ({
      source_dc,
      al: list[0]?.al || "Unassigned",
      ...rollupSummary(list),
    }));
  }, [scopeDex]);
  const trend = useScopedTrend({ start_date: startDate, end_date: endDate, cl, include_cat3: true });
  const trendCat3Count = trend.data?.by_category_3?.length ?? 0;
  const agentQuery = useAgentAnalytics(
    { start_date: startDate, end_date: endDate, granularity: "daily", cl, limit: 500 },
    Boolean(startDate && endDate && cl)
  );
  const topAgents = useMemo(() => toTopAgentRows(agentQuery.data?.agents), [agentQuery.data?.agents]);
  const summary = useMemo(() => {
    const base = rollupSummary(scopeDex);
    return { ...base, total_cat3_tasks: (trend.data?.by_category_3 || []).reduce((a, c) => a + (Number(c.task_count) || 0), 0) };
  }, [scopeDex, trend.data]);
  const alCols = useMemo<ColumnDef<(typeof alGroups)[number], unknown>[]>(
    () => [
      { accessorKey: "al", header: "AL", cell: ({ row }) => <AppLink href={`/al/${encodeURIComponent(row.original.al)}`} className="font-semibold text-[var(--accent)] hover:underline">{row.original.al}</AppLink> },
      { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "forward_task", header: () => <span className="block text-right">Fwd (incl. Delayed)</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-semibold text-[#4F46E5] dark:text-[#818CF8]">{fmtInt(getValue() as number)}</span> },
      { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
      { accessorKey: "ofp", header: () => <span className="block text-right">OFP</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "reverse_task", header: () => <span className="block text-right">Rev</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF]">{fmtInt(getValue() as number)}</span> },
      { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
      { accessorKey: "total_tasks", header: () => <span className="block text-right">Total</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-extrabold">{fmtInt(getValue() as number)}</span> },
    ],
    []
  );
  const dcCols = useMemo<ColumnDef<(typeof dcGroups)[number], unknown>[]>(
    () => [
      { accessorKey: "source_dc", header: "Source DC", cell: ({ row }) => <AppLink href={`/source-dc/${encodeURIComponent(row.original.source_dc)}`} className="font-semibold text-[var(--accent)] hover:underline">{row.original.source_dc}</AppLink> },
      { accessorKey: "al", header: "AL" },
      { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "forward_task", header: () => <span className="block text-right">Fwd (incl. Delayed)</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-semibold text-[#4F46E5] dark:text-[#818CF8]">{fmtInt(getValue() as number)}</span> },
      { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
      { accessorKey: "ofp", header: () => <span className="block text-right">OFP</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "reverse_task", header: () => <span className="block text-right">Rev</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF]">{fmtInt(getValue() as number)}</span> },
      { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
      { accessorKey: "total_tasks", header: () => <span className="block text-right">Total</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-extrabold">{fmtInt(getValue() as number)}</span> },
    ],
    []
  );
  return (
    <div className="space-y-3">
      <PageHeader
        title={cl}
        profileType="CL Profile"
        subtitle={`Focused escalation summary for ${cl} · ${startDate} to ${endDate}`}
        breadcrumbs={[{ label: "CL", href: "/cl" }, { label: cl }]}
      />
      <SummaryKpiStrip summary={summary} loading={summaryLoading || trend.isLoading} contextLabel={cl} />
      <ProfileTabs
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "overview", label: "Overview" },
          { id: "als", label: "ALs", count: alGroups.length },
          { id: "dcs", label: "Source DCs", count: dcGroups.length },
          { id: "dexters", label: "Dexters", count: scopeDex.length },
          { id: "agents", label: "Agents", count: agentQuery.isLoading && !topAgents.length ? "…" : topAgents.length },
          { id: "cat3", label: "Cat 3", count: trend.isLoading && trendCat3Count === 0 ? "…" : trendCat3Count },
        ]}
      />
      {tab === "overview" && (
        <div className="space-y-3">
          <PeriodEiStrip scope={{ cl }} />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
            <Top3MiniCard
              title="Top 3 ALs"
              loading={summaryLoading}
              items={[...alGroups].sort((a, b) => b.total_tasks - a.total_tasks).slice(0, 3).map((r) => ({
                key: r.al,
                name: r.al,
                sub: `F ${fmtInt(r.total_forward_task)}/${fmtInt(r.total_ofd)} · R ${fmtInt(r.total_reverse_task)}/${fmtInt(r.total_ofp)}`,
                primary: r.fwd_task_per_1k !== null ? r.fwd_task_per_1k.toFixed(2) : fmtInt(r.total_tasks),
                href: `/al/${encodeURIComponent(r.al)}`,
                breach: r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD,
              }))}
            />
            <Top3MiniCard
              title="Top 3 Source DCs"
              loading={summaryLoading}
              items={[...dcGroups].sort((a, b) => b.total_tasks - a.total_tasks).slice(0, 3).map((r) => ({
                key: r.source_dc,
                name: r.source_dc,
                sub: `F ${fmtInt(r.total_forward_task)}/${fmtInt(r.total_ofd)} · R ${fmtInt(r.total_reverse_task)}/${fmtInt(r.total_ofp)}`,
                primary: r.fwd_task_per_1k !== null ? r.fwd_task_per_1k.toFixed(2) : fmtInt(r.total_tasks),
                href: `/source-dc/${encodeURIComponent(r.source_dc)}`,
                breach: r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD,
              }))}
            />
            <Top3MiniCard
              title="Top 3 Dexters"
              loading={summaryLoading}
              items={[...scopeDex].filter((r) => !(isDirectParentDc(r) && (Number(r.ofd) || 0) === 0)).sort((a, b) => b.total_tasks - a.total_tasks).slice(0, 3).map((r) => ({
                key: r.dexter,
                name: r.dexter,
                sub: `${r.source_dc} · F ${fmtInt(r.forward_task)}/${fmtInt(r.ofd)}`,
                primary: r.fwd_task_per_1k !== null ? r.fwd_task_per_1k.toFixed(2) : fmtInt(r.total_tasks),
                href: `/dexters/${encodeURIComponent(r.dexter)}`,
                breach: r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD,
              }))}
            />
            <Top3MiniCard
              title="Top 3 Agents"
              loading={agentQuery.isLoading}
              errorText={agentQuery.isError ? "Failed to load agents" : null}
              items={topAgents.slice(0, 3).map((a) => ({
                key: `${a.casper_fhr_id}-${a.agent_name}`,
                name: a.agent_name,
                sub: `${a.dexter} · F ${fmtInt(a.forward_task)}${(a.ofd ?? 0) > 0 ? `/${fmtInt(a.ofd)}` : ""} · R ${fmtInt(a.reverse_task)}${(a.ofp ?? 0) > 0 ? `/${fmtInt(a.ofp)}` : ""}`,
                primary: fmtInt(a.total_task),
                href: agentProfileHref(a),
              }))}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
            <div className="min-w-0 xl:col-span-2">
              <ProfileTrendCard dailyTrend={trend.data?.daily_trend || []} loading={trend.isLoading} />
            </div>
            <div className="min-w-0">
              <Category3Card rows={trend.data?.by_category_3 || []} loading={trend.isLoading} />
            </div>
          </div>
        </div>
      )}
      {tab === "cat3" && (
        <ProfileCat3Detail rows={trend.data?.by_category_3 || []} title={`Category 3 in ${cl}`} contextLabel={cl} loading={trend.isLoading} />
      )}
      {tab === "als" && (
        <SectionCard title={`ALs in CL (${fmtInt(alGroups.length)})`} bodyClassName="p-0">
          <DataTable
            data={alGroups}
            columns={alCols}
            initialSorting={[{ id: "total_tasks", desc: true }]}
            stickyFirstCol
            searchable
            searchPlaceholder="Search AL..."
            defaultPageSize={20}
            maxHeightClass="max-h-[540px]"
            loading={summaryLoading}
            fetching={summaryFetching}
          />
        </SectionCard>
      )}
      {tab === "dcs" && (
        <SectionCard title={`Source DCs in CL (${fmtInt(dcGroups.length)})`} bodyClassName="p-0">
          <DataTable
            data={dcGroups}
            columns={dcCols}
            initialSorting={[{ id: "total_tasks", desc: true }]}
            stickyFirstCol
            searchable
            searchPlaceholder="Search Source DC, AL..."
            defaultPageSize={20}
            maxHeightClass="max-h-[540px]"
            loading={summaryLoading}
            fetching={summaryFetching}
          />
        </SectionCard>
      )}
      {tab === "dexters" && (
        <SectionCard title={`Dexter Hubs in CL (${fmtInt(scopeDex.length)})`} bodyClassName="p-0">
          <DataTable
            data={scopeDex}
            columns={dexterColumns()}
            initialSorting={[{ id: "total_tasks", desc: true }]}
            stickyFirstCol
            searchable
            searchPlaceholder="Search Dexter, Source DC..."
            defaultPageSize={20}
            maxHeightClass="max-h-[540px]"
            loading={summaryLoading}
            fetching={summaryFetching}
          />
        </SectionCard>
      )}
      {tab === "agents" && (
        <SectionCard
          title={`Top Agent Defaulters (${agentQuery.isLoading && !topAgents.length ? "…" : fmtInt(topAgents.length)})`}
          subtitle={`Attributed agents under CL ${cl}. Click an agent to open their focused profile.`}
          bodyClassName="p-0"
        >
          <TopAgentsTable
            agents={topAgents}
            showSourceDc
            showDexter
            defaultPageSize={20}
            loading={agentQuery.isLoading}
            fetching={agentQuery.isFetching}
          />
        </SectionCard>
      )}
    </div>
  );
}

export function ALListView() {
  const { filteredModel, summaryLoading, summaryFetching } = useWorkspace();
  const rows = filteredModel?.by_al || [];
  const columns = useMemo<ColumnDef<ALRow, unknown>[]>(
    () => [
      { accessorKey: "al", header: "AL", cell: ({ row }) => <AppLink href={`/al/${encodeURIComponent(row.original.al)}`} className="font-semibold text-[var(--accent)] hover:underline">{row.original.al}</AppLink> },
      { accessorKey: "cl", header: "CL" },
      { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "forward_task", header: () => <span className="block text-right">Fwd (incl. Delayed)</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-semibold text-[#4F46E5] dark:text-[#818CF8]">{fmtInt(getValue() as number)}</span> },
      { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
      { accessorKey: "ofp", header: () => <span className="block text-right">OFP</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "reverse_task", header: () => <span className="block text-right">Rev</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF]">{fmtInt(getValue() as number)}</span> },
      { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
      { accessorKey: "total_tasks", header: () => <span className="block text-right">Total</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-extrabold">{fmtInt(getValue() as number)}</span> },
      { accessorKey: "source_dc_count", header: () => <span className="block text-right">DCs</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
    ],
    []
  );
  const ranked = useMemo(() => [...rows].sort((a, b) => (b.fwd_task_per_1k ?? 0) - (a.fwd_task_per_1k ?? 0)).slice(0, 10), [rows]);
  const alStats = useMemo(() => {
    const breaching = rows.filter(
      (r) =>
        (r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD) ||
        (r.rev_task_per_1k !== null && r.rev_task_per_1k > REV_EI_THRESHOLD)
    ).length;
    const dcs = rows.reduce((a, r) => a + (Number(r.source_dc_count) || 0), 0);
    const dexs = rows.reduce((a, r) => a + (Number(r.dexter_count) || 0), 0);
    const worst = ranked[0];
    return { breaching, dcs, dexs, worst };
  }, [rows, ranked]);
  return (
    <div className="space-y-3">
      <PageHeader title="AL View" subtitle="Area Lead performance. Click an AL to open its focused profile." />
      <MetricKpiStrip
        ariaLabel="AL directory KPIs"
        loading={summaryLoading}
        items={[
          { label: "Total ALs", value: fmtInt(rows.length), sub: "Active Area Leads in range" },
          {
            label: "Breaching ALs",
            value: fmtInt(alStats.breaching),
            accentClass: alStats.breaching > 0 ? "text-[var(--rose)]" : "text-[var(--emerald)]",
            sub: `Fwd > ${FWD_EI_THRESHOLD} or Rev > ${REV_EI_THRESHOLD}`,
          },
          {
            label: "Highest Fwd EI AL",
            value: alStats.worst ? alStats.worst.al : "—",
            accentClass: "text-[#4F46E5] dark:text-[#818CF8]",
            badge: alStats.worst ? <EiBadge value={alStats.worst.fwd_task_per_1k} threshold={FWD_EI_THRESHOLD} /> : undefined,
            sub: alStats.worst ? `Fwd ${fmtInt(alStats.worst.forward_task)} / ${fmtInt(alStats.worst.ofd)} OFD` : "—",
          },
          { label: "Source DCs Covered", value: fmtInt(alStats.dcs), sub: `${fmtInt(alStats.dexs)} Dexter rows across ALs` },
        ]}
      />
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
        <SectionCard title={`All ALs (${fmtInt(rows.length)})`} bodyClassName="p-0" className="min-w-0 xl:col-span-2">
          <DataTable
            data={rows}
            columns={columns}
            initialSorting={[{ id: "total_tasks", desc: true }]}
            stickyFirstCol
            searchable
            searchPlaceholder="Search AL, CL..."
            defaultPageSize={15}
            maxHeightClass="max-h-[460px]"
            loading={summaryLoading}
            fetching={summaryFetching}
          />
        </SectionCard>
        <RankedNumbersCard
          title="Highest Forward EI ALs"
          subtitle="Click an AL to open its profile"
          valueLabel="Fwd EI"
          items={ranked.map((r) => ({
            key: r.al,
            label: r.al,
            sublabel: `Fwd ${fmtInt(r.forward_task)} / ${fmtInt(r.ofd)} · Rev ${fmtInt(r.reverse_task)} / ${fmtInt(r.ofp)}`,
            value: r.fwd_task_per_1k,
            threshold: FWD_EI_THRESHOLD,
            href: `/al/${encodeURIComponent(r.al)}`,
          }))}
        />
      </div>
    </div>
  );
}

export function ALProfileView({ al }: { al: string }) {
  const { allDexters, summaryLoading, summaryFetching, startDate, endDate } = useWorkspace();
  const [tab, setTab] = useState<"overview" | "dcs" | "dexters" | "agents" | "cat3">("overview");
  const scopeDex = useMemo(() => allDexters.filter((d) => d.al === al), [allDexters, al]);
  const dcGroups = useMemo(() => {
    const map = new Map<string, DexterRow[]>();
    scopeDex.forEach((d) => map.set(d.source_dc || "Unassigned", [...(map.get(d.source_dc || "Unassigned") || []), d]));
    return Array.from(map.entries()).map(([source_dc, list]) => {
      const s = rollupSummary(list);
      return { source_dc, cl: list[0]?.cl || "Unassigned", ...s };
    });
  }, [scopeDex]);
  const trend = useScopedTrend({ start_date: startDate, end_date: endDate, al, include_cat3: true });
  const trendCat3Count = trend.data?.by_category_3?.length ?? 0;
  const agentQuery = useAgentAnalytics(
    { start_date: startDate, end_date: endDate, granularity: "daily", al, limit: 500 },
    Boolean(startDate && endDate && al)
  );
  const topAgents = useMemo(() => toTopAgentRows(agentQuery.data?.agents), [agentQuery.data?.agents]);
  const summary = useMemo(() => {
    const base = rollupSummary(scopeDex);
    return { ...base, total_cat3_tasks: (trend.data?.by_category_3 || []).reduce((a, c) => a + (Number(c.task_count) || 0), 0) };
  }, [scopeDex, trend.data]);
  const dcCols = useMemo<ColumnDef<(typeof dcGroups)[number], unknown>[]>(
    () => [
      { accessorKey: "source_dc", header: "Source DC", cell: ({ row }) => <AppLink href={`/source-dc/${encodeURIComponent(row.original.source_dc)}`} className="font-semibold text-[var(--accent)] hover:underline">{row.original.source_dc}</AppLink> },
      { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "forward_task", header: () => <span className="block text-right">Fwd (incl. Delayed)</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-semibold text-[#4F46E5] dark:text-[#818CF8]">{fmtInt(getValue() as number)}</span> },
      { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
      { accessorKey: "ofp", header: () => <span className="block text-right">OFP</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "reverse_task", header: () => <span className="block text-right">Rev</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF]">{fmtInt(getValue() as number)}</span> },
      { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
      { accessorKey: "total_tasks", header: () => <span className="block text-right">Total</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-extrabold">{fmtInt(getValue() as number)}</span> },
    ],
    []
  );
  return (
    <div className="space-y-3">
      <PageHeader
        title={al}
        profileType="AL Profile"
        subtitle={`Focused escalation summary for ${al} · ${startDate} to ${endDate}`}
        breadcrumbs={[{ label: "AL", href: "/al" }, { label: al }]}
      />
      <SummaryKpiStrip summary={summary} loading={summaryLoading || trend.isLoading} contextLabel={al} />
      <ProfileTabs
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "overview", label: "Overview" },
          { id: "dcs", label: "Source DCs", count: dcGroups.length },
          { id: "dexters", label: "Dexters", count: scopeDex.length },
          { id: "agents", label: "Agents", count: agentQuery.isLoading && !topAgents.length ? "…" : topAgents.length },
          { id: "cat3", label: "Cat 3", count: trend.isLoading && trendCat3Count === 0 ? "…" : trendCat3Count },
        ]}
      />
      {tab === "overview" && (
        <div className="space-y-3">
          <PeriodEiStrip scope={{ al }} />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Top3MiniCard
              title="Top 3 Source DCs"
              loading={summaryLoading}
              items={[...dcGroups].sort((a, b) => b.total_tasks - a.total_tasks).slice(0, 3).map((r) => ({
                key: r.source_dc,
                name: r.source_dc,
                sub: `F ${fmtInt(r.total_forward_task)}/${fmtInt(r.total_ofd)} · R ${fmtInt(r.total_reverse_task)}/${fmtInt(r.total_ofp)}`,
                primary: r.fwd_task_per_1k !== null ? r.fwd_task_per_1k.toFixed(2) : fmtInt(r.total_tasks),
                href: `/source-dc/${encodeURIComponent(r.source_dc)}`,
                breach: r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD,
              }))}
            />
            <Top3MiniCard
              title="Top 3 Dexters"
              loading={summaryLoading}
              items={[...scopeDex].filter((r) => !(isDirectParentDc(r) && (Number(r.ofd) || 0) === 0)).sort((a, b) => b.total_tasks - a.total_tasks).slice(0, 3).map((r) => ({
                key: r.dexter,
                name: r.dexter,
                sub: `${r.source_dc} · F ${fmtInt(r.forward_task)}/${fmtInt(r.ofd)}`,
                primary: r.fwd_task_per_1k !== null ? r.fwd_task_per_1k.toFixed(2) : fmtInt(r.total_tasks),
                href: `/dexters/${encodeURIComponent(r.dexter)}`,
                breach: r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD,
              }))}
            />
            <Top3MiniCard
              title="Top 3 Agents"
              loading={agentQuery.isLoading}
              errorText={agentQuery.isError ? "Failed to load agents" : null}
              items={topAgents.slice(0, 3).map((a) => ({
                key: `${a.casper_fhr_id}-${a.agent_name}`,
                name: a.agent_name,
                sub: `${a.dexter} · F ${fmtInt(a.forward_task)}${(a.ofd ?? 0) > 0 ? `/${fmtInt(a.ofd)}` : ""} · R ${fmtInt(a.reverse_task)}${(a.ofp ?? 0) > 0 ? `/${fmtInt(a.ofp)}` : ""}`,
                primary: fmtInt(a.total_task),
                href: agentProfileHref(a),
              }))}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
            <div className="min-w-0 xl:col-span-2">
              <ProfileTrendCard dailyTrend={trend.data?.daily_trend || []} loading={trend.isLoading} />
            </div>
            <div className="min-w-0">
              <Category3Card rows={trend.data?.by_category_3 || []} loading={trend.isLoading} />
            </div>
          </div>
        </div>
      )}
      {tab === "cat3" && (
        <ProfileCat3Detail rows={trend.data?.by_category_3 || []} title={`Category 3 in ${al}`} contextLabel={al} loading={trend.isLoading} />
      )}
      {tab === "dcs" && (
        <SectionCard title={`Source DCs in AL (${fmtInt(dcGroups.length)})`} bodyClassName="p-0">
          <DataTable
            data={dcGroups}
            columns={dcCols}
            initialSorting={[{ id: "total_tasks", desc: true }]}
            stickyFirstCol
            searchable
            searchPlaceholder="Search Source DC..."
            defaultPageSize={20}
            maxHeightClass="max-h-[540px]"
            loading={summaryLoading}
            fetching={summaryFetching}
          />
        </SectionCard>
      )}
      {tab === "dexters" && (
        <SectionCard title={`Dexter Hubs in AL (${fmtInt(scopeDex.length)})`} bodyClassName="p-0">
          <DataTable
            data={scopeDex}
            columns={dexterColumns()}
            initialSorting={[{ id: "total_tasks", desc: true }]}
            stickyFirstCol
            searchable
            searchPlaceholder="Search Dexter, Source DC..."
            defaultPageSize={20}
            maxHeightClass="max-h-[540px]"
            loading={summaryLoading}
            fetching={summaryFetching}
          />
        </SectionCard>
      )}
      {tab === "agents" && (
        <SectionCard
          title={`Top Agent Defaulters (${agentQuery.isLoading && !topAgents.length ? "…" : fmtInt(topAgents.length)})`}
          subtitle={`Attributed agents under AL ${al}. Click an agent to open their focused profile.`}
          bodyClassName="p-0"
        >
          <TopAgentsTable
            agents={topAgents}
            showSourceDc
            showDexter
            defaultPageSize={20}
            loading={agentQuery.isLoading}
            fetching={agentQuery.isFetching}
          />
        </SectionCard>
      )}
    </div>
  );
}
