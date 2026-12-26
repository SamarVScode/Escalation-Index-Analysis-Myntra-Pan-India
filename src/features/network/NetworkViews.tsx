"use client";

import React, { useMemo } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AppLink } from "@/components/layout/PreserveQueryLink";
import type { ColumnDef } from "@tanstack/react-table";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useScopedTrend } from "@/lib/api/hooks";
import {
  FWD_EI_THRESHOLD,
  REV_EI_THRESHOLD,
  type ALRow,
  type CLRow,
  type DexterRow,
  type RegionRow,
  type SummaryKpi,
} from "@/lib/contracts/escalation";
import { calcWeightedEI, fmtInt } from "@/lib/aggregation/math";
import { DataTable } from "@/components/data-table/DataTable";
import { DataStatusBadge, EiBadge } from "@/components/ui/Badges";
import { PageHeader, SectionCard, SummaryKpiStrip } from "@/components/layout/PageChrome";
import { Category3Card, ProfileTrendCard } from "@/components/layout/ProfileSections";
import { CHART_PALETTE, HorizontalBarChart } from "@/components/charts/Charts";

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
        <AppLink href={`/dexters/${encodeURIComponent(row.original.dexter)}`} className="font-semibold text-[var(--accent)] hover:underline">
          {row.original.dexter}
        </AppLink>
      ),
    },
    { accessorKey: "source_dc", header: "Source DC" },
    { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
    { accessorKey: "forward_task", header: () => <span className="block text-right">Fwd (incl. Delayed)</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
    { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
    { accessorKey: "ofp", header: () => <span className="block text-right">OFP</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
    { accessorKey: "reverse_task", header: () => <span className="block text-right">Rev</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
    { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
    { accessorKey: "total_tasks", header: () => <span className="block text-right">Total</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-bold">{fmtInt(getValue() as number)}</span> },
    { accessorKey: "data_status", header: "Status", cell: ({ getValue }) => <DataStatusBadge status={String(getValue() || "OK")} /> },
  ];
}

function TopBarCard({
  title,
  labels,
  values,
  onClickHref,
}: {
  title: string;
  labels: string[];
  values: (number | null)[];
  onClickHref?: (label: string) => string;
}) {
  const router = useRouter();
  const sp = useSearchParams();
  return (
    <SectionCard title={title} subtitle="Top 10 by Forward EI (/1k OFD)" bodyClassName="p-3">
      <div className="h-[280px]">
        <HorizontalBarChart
          labels={labels.slice(0, 10)}
          data={values.slice(0, 10)}
          xRefLines={[{ value: FWD_EI_THRESHOLD, label: "2.49", color: CHART_PALETTE.rose }]}
          label="Fwd EI"
          decimals={2}
          onBarClick={
            onClickHref
              ? (lbl) => {
                  const base = onClickHref(lbl);
                  const qs = sp.toString();
                  router.push(qs ? `${base}?${qs}` : base);
                }
              : undefined
          }
        />
      </div>
    </SectionCard>
  );
}

export function RegionsListView() {
  const { filteredModel, summaryLoading, startDate, endDate } = useWorkspace();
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
      { accessorKey: "forward_task", header: () => <span className="block text-right">Fwd (incl. Delayed)</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
      { accessorKey: "ofp", header: () => <span className="block text-right">OFP</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "reverse_task", header: () => <span className="block text-right">Rev</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
      { accessorKey: "total_tasks", header: () => <span className="block text-right">Total</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-bold">{fmtInt(getValue() as number)}</span> },
      { accessorKey: "source_dc_count", header: () => <span className="block text-right">DCs</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "dexter_count", header: () => <span className="block text-right">Dexters</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "top_category_3", header: "Top Category 3", cell: ({ getValue }) => <span className="block max-w-[220px] truncate">{String(getValue() || "—")}</span> },
    ],
    []
  );
  return (
    <div className="space-y-5">
      <PageHeader title="Regions" subtitle="Regional escalation performance. Click a region to open its full profile." />
      <SummaryKpiStrip summary={filteredModel?.summary} loading={summaryLoading} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <SectionCard title="All Regions" bodyClassName="p-0" className="xl:col-span-2">
          <DataTable data={rows} columns={columns} stickyFirstCol defaultPageSize={15} maxHeightClass="max-h-[420px]" />
        </SectionCard>
        <TopBarCard
          title="Highest Forward EI Regions"
          labels={ranked.map((r) => r.region)}
          values={ranked.map((r) => r.fwd_task_per_1k)}
          onClickHref={(region) => `/regions/${encodeURIComponent(region)}`}
        />
      </div>
    </div>
  );
}

export function RegionProfileView({ region }: { region: string }) {
  const { filteredModel, summaryLoading, startDate, endDate } = useWorkspace();
  const allDex = filteredModel?.by_dexter || [];
  const scopeDex = useMemo(() => allDex.filter((d) => d.region === region), [allDex, region]);
  const clGroups = useMemo(() => {
    const map = new Map<string, DexterRow[]>();
    scopeDex.forEach((d) => map.set(d.cl || "Unassigned", [...(map.get(d.cl || "Unassigned") || []), d]));
    return Array.from(map.entries()).map(([cl, list]) => {
      const s = rollupSummary(list);
      return { cl, ...s };
    });
  }, [scopeDex]);
  const trend = useScopedTrend({ start_date: startDate, end_date: endDate, region, include_cat3: true });
  const summary = useMemo(() => {
    const base = rollupSummary(scopeDex);
    return { ...base, total_cat3_tasks: (trend.data?.by_category_3 || []).reduce((a, c) => a + (Number(c.task_count) || 0), 0) };
  }, [scopeDex, trend.data]);
  const clCols = useMemo<ColumnDef<(typeof clGroups)[number], unknown>[]>(
    () => [
      { accessorKey: "cl", header: "CL", cell: ({ row }) => <AppLink href={`/cl/${encodeURIComponent(row.original.cl)}`} className="font-semibold text-[var(--accent)] hover:underline">{row.original.cl}</AppLink> },
      { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "forward_task", header: () => <span className="block text-right">Fwd (incl. Delayed)</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
      { accessorKey: "reverse_task", header: () => <span className="block text-right">Rev</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
      { accessorKey: "total_tasks", header: () => <span className="block text-right">Total</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-bold">{fmtInt(getValue() as number)}</span> },
    ],
    []
  );
  return (
    <div className="space-y-5">
      <PageHeader
        title={region}
        profileType="Region Profile"
        subtitle="Region profile — KPIs, trend, CLs and Dexter hubs"
        breadcrumbs={[{ label: "Regions", href: "/regions" }, { label: region }]}
      />
      <SummaryKpiStrip summary={summary} loading={summaryLoading} contextLabel={region} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <ProfileTrendCard dailyTrend={trend.data?.daily_trend || []} loading={trend.isLoading} />
        </div>
        <Category3Card rows={trend.data?.by_category_3 || []} loading={trend.isLoading} />
      </div>
      <SectionCard title="CLs in Region" bodyClassName="p-0">
        <DataTable data={clGroups} columns={clCols} stickyFirstCol defaultPageSize={15} maxHeightClass="max-h-[360px]" />
      </SectionCard>
      <SectionCard title="Dexter Hubs in Region" bodyClassName="p-0">
        <DataTable data={scopeDex} columns={dexterColumns()} stickyFirstCol defaultPageSize={15} maxHeightClass="max-h-[480px]" />
      </SectionCard>
    </div>
  );
}

export function CLListView() {
  const { filteredModel, summaryLoading } = useWorkspace();
  const rows = filteredModel?.by_cl || [];
  const columns = useMemo<ColumnDef<CLRow, unknown>[]>(
    () => [
      { accessorKey: "cl", header: "CL", cell: ({ row }) => <AppLink href={`/cl/${encodeURIComponent(row.original.cl)}`} className="font-semibold text-[var(--accent)] hover:underline">{row.original.cl}</AppLink> },
      { accessorKey: "regions", header: "Regions", cell: ({ getValue }) => <span className="text-[12px] text-[var(--ink-secondary)]">{(getValue() as string[])?.join(", ") || "—"}</span> },
      { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "forward_task", header: () => <span className="block text-right">Fwd (incl. Delayed)</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
      { accessorKey: "reverse_task", header: () => <span className="block text-right">Rev</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
      { accessorKey: "total_tasks", header: () => <span className="block text-right">Total</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-bold">{fmtInt(getValue() as number)}</span> },
      { accessorKey: "al_count", header: () => <span className="block text-right">ALs</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "source_dc_count", header: () => <span className="block text-right">DCs</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
    ],
    []
  );
  const ranked = useMemo(() => [...rows].sort((a, b) => (b.fwd_task_per_1k ?? 0) - (a.fwd_task_per_1k ?? 0)).slice(0, 10), [rows]);
  return (
    <div className="space-y-5">
      <PageHeader title="CL View" subtitle="Cluster Lead performance. Click a CL to open its full profile." />
      <SummaryKpiStrip summary={filteredModel?.summary} loading={summaryLoading} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <SectionCard title="All CLs" bodyClassName="p-0" className="xl:col-span-2">
          <DataTable data={rows} columns={columns} stickyFirstCol defaultPageSize={15} maxHeightClass="max-h-[420px]" />
        </SectionCard>
        <TopBarCard title="Highest Forward EI CLs" labels={ranked.map((r) => r.cl)} values={ranked.map((r) => r.fwd_task_per_1k)} />
      </div>
    </div>
  );
}

export function CLProfileView({ cl }: { cl: string }) {
  const { filteredModel, summaryLoading, startDate, endDate } = useWorkspace();
  const scopeDex = useMemo(() => (filteredModel?.by_dexter || []).filter((d) => d.cl === cl), [filteredModel, cl]);
  const alGroups = useMemo(() => {
    const map = new Map<string, DexterRow[]>();
    scopeDex.forEach((d) => map.set(d.al || "Unassigned", [...(map.get(d.al || "Unassigned") || []), d]));
    return Array.from(map.entries()).map(([al, list]) => ({ al, ...rollupSummary(list) }));
  }, [scopeDex]);
  const trend = useScopedTrend({ start_date: startDate, end_date: endDate, cl, include_cat3: true });
  const summary = useMemo(() => {
    const base = rollupSummary(scopeDex);
    return { ...base, total_cat3_tasks: (trend.data?.by_category_3 || []).reduce((a, c) => a + (Number(c.task_count) || 0), 0) };
  }, [scopeDex, trend.data]);
  const alCols = useMemo<ColumnDef<(typeof alGroups)[number], unknown>[]>(
    () => [
      { accessorKey: "al", header: "AL", cell: ({ row }) => <AppLink href={`/al/${encodeURIComponent(row.original.al)}`} className="font-semibold text-[var(--accent)] hover:underline">{row.original.al}</AppLink> },
      { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "forward_task", header: () => <span className="block text-right">Fwd (incl. Delayed)</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
      { accessorKey: "reverse_task", header: () => <span className="block text-right">Rev</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
      { accessorKey: "total_tasks", header: () => <span className="block text-right">Total</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-bold">{fmtInt(getValue() as number)}</span> },
    ],
    []
  );
  return (
    <div className="space-y-5">
      <PageHeader
        title={cl}
        profileType="CL Profile"
        subtitle="CL profile — KPIs, trend, ALs and Dexter hubs"
        breadcrumbs={[{ label: "CL", href: "/cl" }, { label: cl }]}
      />
      <SummaryKpiStrip summary={summary} loading={summaryLoading} contextLabel={cl} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <ProfileTrendCard dailyTrend={trend.data?.daily_trend || []} loading={trend.isLoading} />
        </div>
        <Category3Card rows={trend.data?.by_category_3 || []} loading={trend.isLoading} />
      </div>
      <SectionCard title="ALs in CL" bodyClassName="p-0">
        <DataTable data={alGroups} columns={alCols} stickyFirstCol defaultPageSize={15} maxHeightClass="max-h-[360px]" />
      </SectionCard>
      <SectionCard title="Dexter Hubs in CL" bodyClassName="p-0">
        <DataTable data={scopeDex} columns={dexterColumns()} stickyFirstCol defaultPageSize={15} maxHeightClass="max-h-[480px]" />
      </SectionCard>
    </div>
  );
}

export function ALListView() {
  const { filteredModel, summaryLoading } = useWorkspace();
  const rows = filteredModel?.by_al || [];
  const columns = useMemo<ColumnDef<ALRow, unknown>[]>(
    () => [
      { accessorKey: "al", header: "AL", cell: ({ row }) => <AppLink href={`/al/${encodeURIComponent(row.original.al)}`} className="font-semibold text-[var(--accent)] hover:underline">{row.original.al}</AppLink> },
      { accessorKey: "cl", header: "CL" },
      { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "forward_task", header: () => <span className="block text-right">Fwd (incl. Delayed)</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
      { accessorKey: "reverse_task", header: () => <span className="block text-right">Rev</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
      { accessorKey: "total_tasks", header: () => <span className="block text-right">Total</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-bold">{fmtInt(getValue() as number)}</span> },
      { accessorKey: "source_dc_count", header: () => <span className="block text-right">DCs</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
    ],
    []
  );
  const ranked = useMemo(() => [...rows].sort((a, b) => (b.fwd_task_per_1k ?? 0) - (a.fwd_task_per_1k ?? 0)).slice(0, 10), [rows]);
  return (
    <div className="space-y-5">
      <PageHeader title="AL View" subtitle="Area Lead performance. Click an AL to open its full profile." />
      <SummaryKpiStrip summary={filteredModel?.summary} loading={summaryLoading} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <SectionCard title="All ALs" bodyClassName="p-0" className="xl:col-span-2">
          <DataTable data={rows} columns={columns} stickyFirstCol defaultPageSize={15} maxHeightClass="max-h-[420px]" />
        </SectionCard>
        <TopBarCard title="Highest Forward EI ALs" labels={ranked.map((r) => r.al)} values={ranked.map((r) => r.fwd_task_per_1k)} />
      </div>
    </div>
  );
}

export function ALProfileView({ al }: { al: string }) {
  const { filteredModel, summaryLoading, startDate, endDate } = useWorkspace();
  const scopeDex = useMemo(() => (filteredModel?.by_dexter || []).filter((d) => d.al === al), [filteredModel, al]);
  const dcGroups = useMemo(() => {
    const map = new Map<string, DexterRow[]>();
    scopeDex.forEach((d) => map.set(d.source_dc || "Unassigned", [...(map.get(d.source_dc || "Unassigned") || []), d]));
    return Array.from(map.entries()).map(([source_dc, list]) => {
      const s = rollupSummary(list);
      return { source_dc, cl: list[0]?.cl || "Unassigned", ...s };
    });
  }, [scopeDex]);
  const trend = useScopedTrend({ start_date: startDate, end_date: endDate, al, include_cat3: true });
  const summary = useMemo(() => {
    const base = rollupSummary(scopeDex);
    return { ...base, total_cat3_tasks: (trend.data?.by_category_3 || []).reduce((a, c) => a + (Number(c.task_count) || 0), 0) };
  }, [scopeDex, trend.data]);
  const dcCols = useMemo<ColumnDef<(typeof dcGroups)[number], unknown>[]>(
    () => [
      { accessorKey: "source_dc", header: "Source DC", cell: ({ row }) => <AppLink href={`/source-dc/${encodeURIComponent(row.original.source_dc)}`} className="font-semibold text-[var(--accent)] hover:underline">{row.original.source_dc}</AppLink> },
      { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "forward_task", header: () => <span className="block text-right">Fwd (incl. Delayed)</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
      { accessorKey: "reverse_task", header: () => <span className="block text-right">Rev</span>, meta: baseNumeric, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: baseNumeric, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
      { accessorKey: "total_tasks", header: () => <span className="block text-right">Total</span>, meta: baseNumeric, cell: ({ getValue }) => <span className="font-bold">{fmtInt(getValue() as number)}</span> },
    ],
    []
  );
  return (
    <div className="space-y-5">
      <PageHeader
        title={al}
        profileType="AL Profile"
        subtitle="AL profile — KPIs, trend, Source DCs and Dexter hubs"
        breadcrumbs={[{ label: "AL", href: "/al" }, { label: al }]}
      />
      <SummaryKpiStrip summary={summary} loading={summaryLoading} contextLabel={al} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <ProfileTrendCard dailyTrend={trend.data?.daily_trend || []} loading={trend.isLoading} />
        </div>
        <Category3Card rows={trend.data?.by_category_3 || []} loading={trend.isLoading} />
      </div>
      <SectionCard title="Source DCs in AL" bodyClassName="p-0">
        <DataTable data={dcGroups} columns={dcCols} stickyFirstCol defaultPageSize={15} maxHeightClass="max-h-[360px]" />
      </SectionCard>
      <SectionCard title="Dexter Hubs in AL" bodyClassName="p-0">
        <DataTable data={scopeDex} columns={dexterColumns()} stickyFirstCol defaultPageSize={15} maxHeightClass="max-h-[480px]" />
      </SectionCard>
    </div>
  );
}
