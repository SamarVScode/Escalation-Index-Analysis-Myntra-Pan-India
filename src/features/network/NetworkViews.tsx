"use client";

import React, { useMemo } from "react";
import { AppLink } from "@/components/layout/PreserveQueryLink";
import type { ColumnDef } from "@tanstack/react-table";
import { useProfileTab } from "@/hooks/useProfileTab";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useAgentAnalytics, useScopedTrend } from "@/lib/api/hooks";
import {
  FWD_EI_THRESHOLD,
  REV_EI_THRESHOLD,
  type ALRow,
  type AgentEntityRow,
  type CLRow,
  type DexterRow,
  type PeriodEiMatrixResponse,
  type RegionRow,
  type SummaryKpi,
  type TopAgentRow,
} from "@/lib/contracts/escalation";
import { calcWeightedEI, fmtInt } from "@/lib/aggregation/math";
import { DataTable } from "@/components/data-table/DataTable";
import { TopAgentsTable, agentProfileHref } from "@/components/tables/TopAgentsTable";
import { buildPeriodEiColumnGroups } from "@/components/tables/periodEiColumns";
import { DataStatusBadge, DirectDcBadge, EiBadge, isDirectParentDc } from "@/components/ui/Badges";
import { MetricKpiStrip, PageHeader, ProfileTabs, SectionCard, SummaryKpiStrip } from "@/components/layout/PageChrome";
import { PeriodEiStrip } from "@/components/layout/PeriodEiStrip";
import { Category3Card, ProfileCat3Detail, ProfileTrendCard, Top3MiniCard } from "@/components/layout/ProfileSections";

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
    imd_count: Number(a.imd_count) || 0,
    pndwh_count: Number(a.pndwh_count) || 0,
    share_pct: grandTotal > 0 ? Number((((Number(a.total_task) || 0) / grandTotal) * 100).toFixed(2)) : 0,
    top_category_3: a.top_category_3 || null,
    top_category_count: Number(a.top_category_count) || 0,
    period_ei: a.period_ei,
  }));
}

function rollupSummary(rows: DexterRow[]): SummaryKpi & {
  ofd: number;
  forward_task: number;
  ofp: number;
  reverse_task: number;
} {
  const ofd = rows.reduce((a, r) => a + (Number(r.ofd) || 0), 0);
  const fwd = rows.reduce((a, r) => a + (Number(r.forward_task) || 0), 0);
  const ofp = rows.reduce((a, r) => a + (Number(r.ofp) || 0), 0);
  const rev = rows.reduce((a, r) => a + (Number(r.reverse_task) || 0), 0);
  const imd = rows.reduce((a, r) => a + (Number(r.imd_count) || 0), 0);
  const pndwh = rows.reduce((a, r) => a + (Number(r.pndwh_count) || 0), 0);
  return {
    ofd,
    forward_task: fwd,
    ofp,
    reverse_task: rev,
    total_ofd: ofd,
    total_forward_task: fwd,
    fwd_task_per_1k: calcWeightedEI(fwd, ofd),
    total_ofp: ofp,
    total_reverse_task: rev,
    rev_task_per_1k: calcWeightedEI(rev, ofp),
    total_tasks: fwd + rev,
    imd_count: imd,
    pndwh_count: pndwh,
    total_cat3_tasks: 0,
    unique_source_dcs: new Set(rows.map((r) => r.source_dc)).size,
    unique_dexters: new Set(rows.map((r) => r.dexter)).size,
    dates_count: 0,
  };
}

const REGION_TABS = ["overview", "cls", "als", "dcs", "dexters", "agents", "cat3"] as const;
const CL_TABS = ["overview", "als", "dcs", "dexters", "agents", "cat3"] as const;
const AL_TABS = ["overview", "dcs", "dexters", "agents", "cat3"] as const;

const baseNumeric = { numeric: true } as const;

function dexterColumns(periodEiMatrix?: PeriodEiMatrixResponse): ColumnDef<DexterRow, unknown>[] {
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
    ...buildPeriodEiColumnGroups<DexterRow>(
      (r) => periodEiMatrix?.by_dexter?.[r.dexter],
      periodEiMatrix?.periods,
      (r) => ({
        profileLevel: "dexter",
        scope: { dexter: r.dexter },
        contextLabel: r.dexter,
      })
    ),
    { accessorKey: "data_status", header: "Status", cell: ({ getValue }) => <DataStatusBadge status={String(getValue() || "OK")} /> },
  ];
}

export function RegionsListView() {
  const { filteredModel, summaryLoading, summaryFetching, periodEiMatrix } = useWorkspace();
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
      ...buildPeriodEiColumnGroups<RegionRow>(
        (r) => periodEiMatrix?.by_region?.[r.region],
        periodEiMatrix?.periods,
        (r) => ({
          profileLevel: "region",
          scope: { region: r.region },
          contextLabel: r.region,
        })
      ),
      { accessorKey: "source_dc_count", header: () => <span className="block text-right">DCs</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "dexter_count", header: () => <span className="block text-right">Dexters</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "top_category_3", header: "Top Category 3", cell: ({ getValue }) => <span className="block max-w-[220px] truncate">{String(getValue() || "—")}</span> },
    ],
    [periodEiMatrix]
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
      <SectionCard title={`All Regions (${fmtInt(rows.length)})`} bodyClassName="p-0" className="min-w-0">
        <DataTable
          data={rows}
          columns={columns}
          initialSorting={[{ id: "this_week_total", desc: true }]}
          stickyFirstCol
          searchable
          searchPlaceholder="Search region, top Cat 3..."
          defaultPageSize={15}
          maxHeightClass="max-h-[560px]"
          loading={summaryLoading}
          fetching={summaryFetching}
        />
      </SectionCard>
    </div>
  );
}

export function RegionProfileView({ region }: { region: string }) {
  const { allDexters, summaryLoading, summaryFetching, startDate, endDate, anchorYmd, datesReady, periodEiMatrix } = useWorkspace();
  const [tab, setTab] = useProfileTab(REGION_TABS, "overview");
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
    {
      start_date: startDate,
      end_date: endDate,
      granularity: "daily",
      region,
      limit: 500,
      lean: true,
      include_period_ei: true,
      anchor_date: anchorYmd,
      sort_by: "this_week_total",
      sort_dir: "desc",
    },
    Boolean(datesReady && anchorYmd && startDate && endDate && region)
  );
  const topAgents = useMemo(() => toTopAgentRows(agentQuery.data?.agents), [agentQuery.data?.agents]);
  const summary = useMemo(() => {
    const base = rollupSummary(scopeDex);
    return { ...base, total_cat3_tasks: (trend.data?.by_category_3 || []).reduce((a, c) => a + (Number(c.task_count) || 0), 0) };
  }, [scopeDex, trend.data]);
  const clCols = useMemo<ColumnDef<(typeof clGroups)[number], unknown>[]>(
    () => [
      { accessorKey: "cl", header: "CL", cell: ({ row }) => <AppLink href={`/cl/${encodeURIComponent(row.original.cl)}`} className="font-semibold text-[var(--accent)] hover:underline">{row.original.cl}</AppLink> },
      ...buildPeriodEiColumnGroups<(typeof clGroups)[number]>(
        (r) => periodEiMatrix?.by_cl?.[r.cl],
        periodEiMatrix?.periods,
        (r) => ({
          profileLevel: "cl",
          scope: { region, cl: r.cl },
          contextLabel: r.cl,
        })
      ),
    ],
    [periodEiMatrix, region]
  );
  const alCols = useMemo<ColumnDef<(typeof alGroups)[number], unknown>[]>(
    () => [
      { accessorKey: "al", header: "AL", cell: ({ row }) => <AppLink href={`/al/${encodeURIComponent(row.original.al)}`} className="font-semibold text-[var(--accent)] hover:underline">{row.original.al}</AppLink> },
      { accessorKey: "cl", header: "CL" },
      ...buildPeriodEiColumnGroups<(typeof alGroups)[number]>(
        (r) => periodEiMatrix?.by_al?.[r.al],
        periodEiMatrix?.periods,
        (r) => ({
          profileLevel: "al",
          scope: { region, al: r.al },
          contextLabel: r.al,
        })
      ),
    ],
    [periodEiMatrix, region]
  );
  const dcCols = useMemo<ColumnDef<(typeof dcGroups)[number], unknown>[]>(
    () => [
      { accessorKey: "source_dc", header: "Source DC", cell: ({ row }) => <AppLink href={`/source-dc/${encodeURIComponent(row.original.source_dc)}`} className="font-semibold text-[var(--accent)] hover:underline">{row.original.source_dc}</AppLink> },
      { accessorKey: "al", header: "AL" },
      { accessorKey: "cl", header: "CL" },
      ...buildPeriodEiColumnGroups<(typeof dcGroups)[number]>(
        (r) => periodEiMatrix?.by_source_dc?.[r.source_dc],
        periodEiMatrix?.periods,
        (r) => ({
          profileLevel: "source_dc",
          scope: { region, source_dc: r.source_dc },
          contextLabel: r.source_dc,
        })
      ),
    ],
    [periodEiMatrix, region]
  );
  const dexCols = useMemo(() => dexterColumns(periodEiMatrix), [periodEiMatrix]);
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
              title="Top 3 CLs (Fwd / Rev EI)"
              loading={summaryLoading}
              items={[...clGroups].sort((a, b) => b.total_tasks - a.total_tasks).slice(0, 3).map((r) => ({
                key: r.cl,
                name: r.cl,
                taskCount: fmtInt(r.total_tasks),
                meta: `F ${fmtInt(r.total_forward_task)} / R ${fmtInt(r.total_reverse_task)}`,
                primaryLabel: "F",
                primary: r.fwd_task_per_1k !== null ? r.fwd_task_per_1k.toFixed(2) : "—",
                breach: r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD,
                secondaryLabel: "R",
                secondary: r.rev_task_per_1k !== null ? r.rev_task_per_1k.toFixed(2) : "—",
                secondaryBreach: r.rev_task_per_1k !== null && r.rev_task_per_1k > REV_EI_THRESHOLD,
                href: `/cl/${encodeURIComponent(r.cl)}`,
              }))}
            />
            <Top3MiniCard
              title="Top 3 ALs (Fwd / Rev EI)"
              loading={summaryLoading}
              items={[...alGroups].sort((a, b) => b.total_tasks - a.total_tasks).slice(0, 3).map((r) => ({
                key: r.al,
                name: r.al,
                taskCount: fmtInt(r.total_tasks),
                meta: `F ${fmtInt(r.total_forward_task)} / R ${fmtInt(r.total_reverse_task)}`,
                primaryLabel: "F",
                primary: r.fwd_task_per_1k !== null ? r.fwd_task_per_1k.toFixed(2) : "—",
                breach: r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD,
                secondaryLabel: "R",
                secondary: r.rev_task_per_1k !== null ? r.rev_task_per_1k.toFixed(2) : "—",
                secondaryBreach: r.rev_task_per_1k !== null && r.rev_task_per_1k > REV_EI_THRESHOLD,
                href: `/al/${encodeURIComponent(r.al)}`,
              }))}
            />
            <Top3MiniCard
              title="Top 3 Source DCs (Fwd / Rev EI)"
              loading={summaryLoading}
              items={[...dcGroups].sort((a, b) => b.total_tasks - a.total_tasks).slice(0, 3).map((r) => ({
                key: r.source_dc,
                name: r.source_dc,
                taskCount: fmtInt(r.total_tasks),
                meta: `F ${fmtInt(r.total_forward_task)} / R ${fmtInt(r.total_reverse_task)}`,
                primaryLabel: "F",
                primary: r.fwd_task_per_1k !== null ? r.fwd_task_per_1k.toFixed(2) : "—",
                breach: r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD,
                secondaryLabel: "R",
                secondary: r.rev_task_per_1k !== null ? r.rev_task_per_1k.toFixed(2) : "—",
                secondaryBreach: r.rev_task_per_1k !== null && r.rev_task_per_1k > REV_EI_THRESHOLD,
                href: `/source-dc/${encodeURIComponent(r.source_dc)}`,
              }))}
            />
            <Top3MiniCard
              title="Top 3 Dexters (Fwd / Rev EI)"
              loading={summaryLoading}
              items={[...scopeDex].filter((r) => !(isDirectParentDc(r) && (Number(r.ofd) || 0) === 0)).sort((a, b) => b.total_tasks - a.total_tasks).slice(0, 3).map((r) => ({
                key: r.dexter,
                name: r.dexter,
                taskCount: fmtInt(r.total_tasks),
                meta: r.source_dc,
                primaryLabel: "F",
                primary: r.fwd_task_per_1k !== null ? r.fwd_task_per_1k.toFixed(2) : "—",
                breach: r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD,
                secondaryLabel: "R",
                secondary: r.rev_task_per_1k !== null ? r.rev_task_per_1k.toFixed(2) : "—",
                secondaryBreach: r.rev_task_per_1k !== null && r.rev_task_per_1k > REV_EI_THRESHOLD,
                href: `/dexters/${encodeURIComponent(r.dexter)}`,
              }))}
            />
            <Top3MiniCard
              title="Top 3 Agents (Fwd / Rev Tasks)"
              loading={agentQuery.isLoading}
              errorText={agentQuery.isError ? "Failed to load agents" : null}
              items={topAgents.slice(0, 3).map((a) => ({
                key: `${a.casper_fhr_id}-${a.agent_name}`,
                name: a.agent_name,
                taskCount: fmtInt(a.total_task),
                meta: a.dexter,
                primaryLabel: "F",
                primary: fmtInt(a.forward_task),
                secondaryLabel: "R",
                secondary: fmtInt(a.reverse_task),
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
        <ProfileCat3Detail
          rows={trend.data?.by_category_3 || []}
          title={`Category 3 in ${region}`}
          contextLabel={region}
          profileLevel="region"
          scope={{ region }}
          loading={trend.isLoading}
        />
      )}
      {tab === "cls" && (
        <SectionCard title={`CLs in Region (${fmtInt(clGroups.length)})`} bodyClassName="p-0">
          <DataTable
            data={clGroups}
            columns={clCols}
            initialSorting={[{ id: "this_week_total", desc: true }]}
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
            initialSorting={[{ id: "this_week_total", desc: true }]}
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
            initialSorting={[{ id: "this_week_total", desc: true }]}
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
            columns={dexCols}
            initialSorting={[{ id: "this_week_total", desc: true }]}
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
          {agentQuery.isError && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--rose-border)] bg-[var(--rose-soft)] px-3 py-1.5 text-[11.5px] text-[var(--rose)]">
              <span>Unable to load agents for {region}.</span>
              <button
                type="button"
                onClick={() => void agentQuery.refetch()}
                className="cursor-pointer rounded border border-[var(--rose-border)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-bold hover:opacity-90"
              >
                Retry
              </button>
            </div>
          )}
          <TopAgentsTable
            agents={topAgents}
            periodsMeta={agentQuery.data?.period_meta}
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
  const { filteredModel, summaryLoading, summaryFetching, periodEiMatrix } = useWorkspace();
  const rows = filteredModel?.by_cl || [];
  const columns = useMemo<ColumnDef<CLRow, unknown>[]>(
    () => [
      { accessorKey: "cl", header: "CL", cell: ({ row }) => <AppLink href={`/cl/${encodeURIComponent(row.original.cl)}`} className="font-semibold text-[var(--accent)] hover:underline">{row.original.cl}</AppLink> },
      { accessorKey: "regions", header: "Regions", cell: ({ getValue }) => <span className="text-[12px] text-[var(--ink-secondary)]">{(getValue() as string[])?.join(", ") || "—"}</span> },
      ...buildPeriodEiColumnGroups<CLRow>(
        (r) => periodEiMatrix?.by_cl?.[r.cl],
        periodEiMatrix?.periods,
        (r) => ({
          profileLevel: "cl",
          scope: { cl: r.cl },
          contextLabel: r.cl,
        })
      ),
      { accessorKey: "al_count", header: () => <span className="block text-right">ALs</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "source_dc_count", header: () => <span className="block text-right">DCs</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
    ],
    [periodEiMatrix]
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
      <SectionCard title={`All CLs (${fmtInt(rows.length)})`} bodyClassName="p-0" className="min-w-0">
        <DataTable
          data={rows}
          columns={columns}
          initialSorting={[{ id: "this_week_total", desc: true }]}
          stickyFirstCol
          searchable
          searchPlaceholder="Search CL, region..."
          defaultPageSize={15}
          maxHeightClass="max-h-[560px]"
          loading={summaryLoading}
          fetching={summaryFetching}
        />
      </SectionCard>
    </div>
  );
}

export function CLProfileView({ cl }: { cl: string }) {
  const { allDexters, summaryLoading, summaryFetching, startDate, endDate, anchorYmd, datesReady, periodEiMatrix } = useWorkspace();
  const [tab, setTab] = useProfileTab(CL_TABS, "overview");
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
    {
      start_date: startDate,
      end_date: endDate,
      granularity: "daily",
      cl,
      limit: 500,
      lean: true,
      include_period_ei: true,
      anchor_date: anchorYmd,
      sort_by: "this_week_total",
      sort_dir: "desc",
    },
    Boolean(datesReady && anchorYmd && startDate && endDate && cl)
  );
  const topAgents = useMemo(() => toTopAgentRows(agentQuery.data?.agents), [agentQuery.data?.agents]);
  const summary = useMemo(() => {
    const base = rollupSummary(scopeDex);
    return { ...base, total_cat3_tasks: (trend.data?.by_category_3 || []).reduce((a, c) => a + (Number(c.task_count) || 0), 0) };
  }, [scopeDex, trend.data]);
  const alCols = useMemo<ColumnDef<(typeof alGroups)[number], unknown>[]>(
    () => [
      { accessorKey: "al", header: "AL", cell: ({ row }) => <AppLink href={`/al/${encodeURIComponent(row.original.al)}`} className="font-semibold text-[var(--accent)] hover:underline">{row.original.al}</AppLink> },
      ...buildPeriodEiColumnGroups<(typeof alGroups)[number]>(
        (r) => periodEiMatrix?.by_al?.[r.al],
        periodEiMatrix?.periods,
        (r) => ({
          profileLevel: "al",
          scope: { cl, al: r.al },
          contextLabel: r.al,
        })
      ),
    ],
    [periodEiMatrix, cl]
  );
  const dcCols = useMemo<ColumnDef<(typeof dcGroups)[number], unknown>[]>(
    () => [
      { accessorKey: "source_dc", header: "Source DC", cell: ({ row }) => <AppLink href={`/source-dc/${encodeURIComponent(row.original.source_dc)}`} className="font-semibold text-[var(--accent)] hover:underline">{row.original.source_dc}</AppLink> },
      { accessorKey: "al", header: "AL" },
      ...buildPeriodEiColumnGroups<(typeof dcGroups)[number]>(
        (r) => periodEiMatrix?.by_source_dc?.[r.source_dc],
        periodEiMatrix?.periods,
        (r) => ({
          profileLevel: "source_dc",
          scope: { cl, source_dc: r.source_dc },
          contextLabel: r.source_dc,
        })
      ),
    ],
    [periodEiMatrix, cl]
  );
  const dexCols = useMemo(() => dexterColumns(periodEiMatrix), [periodEiMatrix]);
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
              title="Top 3 ALs (Fwd / Rev EI)"
              loading={summaryLoading}
              items={[...alGroups].sort((a, b) => b.total_tasks - a.total_tasks).slice(0, 3).map((r) => ({
                key: r.al,
                name: r.al,
                taskCount: fmtInt(r.total_tasks),
                meta: `F ${fmtInt(r.total_forward_task)} / R ${fmtInt(r.total_reverse_task)}`,
                primaryLabel: "F",
                primary: r.fwd_task_per_1k !== null ? r.fwd_task_per_1k.toFixed(2) : "—",
                breach: r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD,
                secondaryLabel: "R",
                secondary: r.rev_task_per_1k !== null ? r.rev_task_per_1k.toFixed(2) : "—",
                secondaryBreach: r.rev_task_per_1k !== null && r.rev_task_per_1k > REV_EI_THRESHOLD,
                href: `/al/${encodeURIComponent(r.al)}`,
              }))}
            />
            <Top3MiniCard
              title="Top 3 Source DCs (Fwd / Rev EI)"
              loading={summaryLoading}
              items={[...dcGroups].sort((a, b) => b.total_tasks - a.total_tasks).slice(0, 3).map((r) => ({
                key: r.source_dc,
                name: r.source_dc,
                taskCount: fmtInt(r.total_tasks),
                meta: `F ${fmtInt(r.total_forward_task)} / R ${fmtInt(r.total_reverse_task)}`,
                primaryLabel: "F",
                primary: r.fwd_task_per_1k !== null ? r.fwd_task_per_1k.toFixed(2) : "—",
                breach: r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD,
                secondaryLabel: "R",
                secondary: r.rev_task_per_1k !== null ? r.rev_task_per_1k.toFixed(2) : "—",
                secondaryBreach: r.rev_task_per_1k !== null && r.rev_task_per_1k > REV_EI_THRESHOLD,
                href: `/source-dc/${encodeURIComponent(r.source_dc)}`,
              }))}
            />
            <Top3MiniCard
              title="Top 3 Dexters (Fwd / Rev EI)"
              loading={summaryLoading}
              items={[...scopeDex].filter((r) => !(isDirectParentDc(r) && (Number(r.ofd) || 0) === 0)).sort((a, b) => b.total_tasks - a.total_tasks).slice(0, 3).map((r) => ({
                key: r.dexter,
                name: r.dexter,
                taskCount: fmtInt(r.total_tasks),
                meta: r.source_dc,
                primaryLabel: "F",
                primary: r.fwd_task_per_1k !== null ? r.fwd_task_per_1k.toFixed(2) : "—",
                breach: r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD,
                secondaryLabel: "R",
                secondary: r.rev_task_per_1k !== null ? r.rev_task_per_1k.toFixed(2) : "—",
                secondaryBreach: r.rev_task_per_1k !== null && r.rev_task_per_1k > REV_EI_THRESHOLD,
                href: `/dexters/${encodeURIComponent(r.dexter)}`,
              }))}
            />
            <Top3MiniCard
              title="Top 3 Agents (Fwd / Rev Tasks)"
              loading={agentQuery.isLoading}
              errorText={agentQuery.isError ? "Failed to load agents" : null}
              items={topAgents.slice(0, 3).map((a) => ({
                key: `${a.casper_fhr_id}-${a.agent_name}`,
                name: a.agent_name,
                taskCount: fmtInt(a.total_task),
                meta: a.dexter,
                primaryLabel: "F",
                primary: fmtInt(a.forward_task),
                secondaryLabel: "R",
                secondary: fmtInt(a.reverse_task),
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
        <ProfileCat3Detail
          rows={trend.data?.by_category_3 || []}
          title={`Category 3 in ${cl}`}
          contextLabel={cl}
          profileLevel="cl"
          scope={{ cl }}
          loading={trend.isLoading}
        />
      )}
      {tab === "als" && (
        <SectionCard title={`ALs in CL (${fmtInt(alGroups.length)})`} bodyClassName="p-0">
          <DataTable
            data={alGroups}
            columns={alCols}
            initialSorting={[{ id: "this_week_total", desc: true }]}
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
            initialSorting={[{ id: "this_week_total", desc: true }]}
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
            columns={dexCols}
            initialSorting={[{ id: "this_week_total", desc: true }]}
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
          {agentQuery.isError && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--rose-border)] bg-[var(--rose-soft)] px-3 py-1.5 text-[11.5px] text-[var(--rose)]">
              <span>Unable to load agents for {cl}.</span>
              <button
                type="button"
                onClick={() => void agentQuery.refetch()}
                className="cursor-pointer rounded border border-[var(--rose-border)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-bold hover:opacity-90"
              >
                Retry
              </button>
            </div>
          )}
          <TopAgentsTable
            agents={topAgents}
            periodsMeta={agentQuery.data?.period_meta}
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
  const { filteredModel, summaryLoading, summaryFetching, periodEiMatrix } = useWorkspace();
  const rows = filteredModel?.by_al || [];
  const columns = useMemo<ColumnDef<ALRow, unknown>[]>(
    () => [
      { accessorKey: "al", header: "AL", cell: ({ row }) => <AppLink href={`/al/${encodeURIComponent(row.original.al)}`} className="font-semibold text-[var(--accent)] hover:underline">{row.original.al}</AppLink> },
      { accessorKey: "cl", header: "CL" },
      ...buildPeriodEiColumnGroups<ALRow>(
        (r) => periodEiMatrix?.by_al?.[r.al],
        periodEiMatrix?.periods,
        (r) => ({
          profileLevel: "al",
          scope: { al: r.al },
          contextLabel: r.al,
        })
      ),
      { accessorKey: "source_dc_count", header: () => <span className="block text-right">DCs</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
    ],
    [periodEiMatrix]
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
      <SectionCard title={`All ALs (${fmtInt(rows.length)})`} bodyClassName="p-0" className="min-w-0">
        <DataTable
          data={rows}
          columns={columns}
          initialSorting={[{ id: "this_week_total", desc: true }]}
          stickyFirstCol
          searchable
          searchPlaceholder="Search AL, CL..."
          defaultPageSize={20}
          maxHeightClass="max-h-[580px]"
          loading={summaryLoading}
          fetching={summaryFetching}
        />
      </SectionCard>
    </div>
  );
}

export function ALProfileView({ al }: { al: string }) {
  const { allDexters, summaryLoading, summaryFetching, startDate, endDate, anchorYmd, datesReady, periodEiMatrix } = useWorkspace();
  const [tab, setTab] = useProfileTab(AL_TABS, "overview");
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
    {
      start_date: startDate,
      end_date: endDate,
      granularity: "daily",
      al,
      limit: 500,
      lean: true,
      include_period_ei: true,
      anchor_date: anchorYmd,
      sort_by: "this_week_total",
      sort_dir: "desc",
    },
    Boolean(datesReady && anchorYmd && startDate && endDate && al)
  );
  const topAgents = useMemo(() => toTopAgentRows(agentQuery.data?.agents), [agentQuery.data?.agents]);
  const summary = useMemo(() => {
    const base = rollupSummary(scopeDex);
    return { ...base, total_cat3_tasks: (trend.data?.by_category_3 || []).reduce((a, c) => a + (Number(c.task_count) || 0), 0) };
  }, [scopeDex, trend.data]);
  const dcCols = useMemo<ColumnDef<(typeof dcGroups)[number], unknown>[]>(
    () => [
      { accessorKey: "source_dc", header: "Source DC", cell: ({ row }) => <AppLink href={`/source-dc/${encodeURIComponent(row.original.source_dc)}`} className="font-semibold text-[var(--accent)] hover:underline">{row.original.source_dc}</AppLink> },
      ...buildPeriodEiColumnGroups<(typeof dcGroups)[number]>(
        (r) => periodEiMatrix?.by_source_dc?.[r.source_dc],
        periodEiMatrix?.periods,
        (r) => ({
          profileLevel: "source_dc",
          scope: { al, source_dc: r.source_dc },
          contextLabel: r.source_dc,
        })
      ),
    ],
    [periodEiMatrix, al]
  );
  const dexCols = useMemo(() => dexterColumns(periodEiMatrix), [periodEiMatrix]);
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
              title="Top 3 Source DCs (Fwd / Rev EI)"
              loading={summaryLoading}
              items={[...dcGroups].sort((a, b) => b.total_tasks - a.total_tasks).slice(0, 3).map((r) => ({
                key: r.source_dc,
                name: r.source_dc,
                taskCount: fmtInt(r.total_tasks),
                meta: `F ${fmtInt(r.total_forward_task)} / R ${fmtInt(r.total_reverse_task)}`,
                primaryLabel: "F",
                primary: r.fwd_task_per_1k !== null ? r.fwd_task_per_1k.toFixed(2) : "—",
                breach: r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD,
                secondaryLabel: "R",
                secondary: r.rev_task_per_1k !== null ? r.rev_task_per_1k.toFixed(2) : "—",
                secondaryBreach: r.rev_task_per_1k !== null && r.rev_task_per_1k > REV_EI_THRESHOLD,
                href: `/source-dc/${encodeURIComponent(r.source_dc)}`,
              }))}
            />
            <Top3MiniCard
              title="Top 3 Dexters (Fwd / Rev EI)"
              loading={summaryLoading}
              items={[...scopeDex].filter((r) => !(isDirectParentDc(r) && (Number(r.ofd) || 0) === 0)).sort((a, b) => b.total_tasks - a.total_tasks).slice(0, 3).map((r) => ({
                key: r.dexter,
                name: r.dexter,
                taskCount: fmtInt(r.total_tasks),
                meta: r.source_dc,
                primaryLabel: "F",
                primary: r.fwd_task_per_1k !== null ? r.fwd_task_per_1k.toFixed(2) : "—",
                breach: r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD,
                secondaryLabel: "R",
                secondary: r.rev_task_per_1k !== null ? r.rev_task_per_1k.toFixed(2) : "—",
                secondaryBreach: r.rev_task_per_1k !== null && r.rev_task_per_1k > REV_EI_THRESHOLD,
                href: `/dexters/${encodeURIComponent(r.dexter)}`,
              }))}
            />
            <Top3MiniCard
              title="Top 3 Agents (Fwd / Rev Tasks)"
              loading={agentQuery.isLoading}
              errorText={agentQuery.isError ? "Failed to load agents" : null}
              items={topAgents.slice(0, 3).map((a) => ({
                key: `${a.casper_fhr_id}-${a.agent_name}`,
                name: a.agent_name,
                taskCount: fmtInt(a.total_task),
                meta: a.dexter,
                primaryLabel: "F",
                primary: fmtInt(a.forward_task),
                secondaryLabel: "R",
                secondary: fmtInt(a.reverse_task),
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
        <ProfileCat3Detail
          rows={trend.data?.by_category_3 || []}
          title={`Category 3 in ${al}`}
          contextLabel={al}
          profileLevel="al"
          scope={{ al }}
          loading={trend.isLoading}
        />
      )}
      {tab === "dcs" && (
        <SectionCard title={`Source DCs in AL (${fmtInt(dcGroups.length)})`} bodyClassName="p-0">
          <DataTable
            data={dcGroups}
            columns={dcCols}
            initialSorting={[{ id: "this_week_total", desc: true }]}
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
            columns={dexCols}
            initialSorting={[{ id: "this_week_total", desc: true }]}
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
          {agentQuery.isError && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--rose-border)] bg-[var(--rose-soft)] px-3 py-1.5 text-[11.5px] text-[var(--rose)]">
              <span>Unable to load agents for {al}.</span>
              <button
                type="button"
                onClick={() => void agentQuery.refetch()}
                className="cursor-pointer rounded border border-[var(--rose-border)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-bold hover:opacity-90"
              >
                Retry
              </button>
            </div>
          )}
          <TopAgentsTable
            agents={topAgents}
            periodsMeta={agentQuery.data?.period_meta}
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
