"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowUpRight, FileSpreadsheet } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import {
  FWD_EI_THRESHOLD,
  REV_EI_THRESHOLD,
  type CLRow,
  type RegionRow,
} from "@/lib/contracts/escalation";
import { fmtInt } from "@/lib/aggregation/math";
import { CHART_PALETTE, GroupedBarChart, MultiLineChart } from "@/components/charts/Charts";
import { DataTable } from "@/components/data-table/DataTable";
import { EiBadge, LoadingOverlay, TaskMagCell } from "@/components/ui/Badges";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";

export function RegionView({ initialRegion = "" }: { initialRegion?: string }) {
  const router = useRouter();
  const {
    filteredModel,
    summaryLoading,
    filters,
    setFilter,
    openPivotModal,
    exportActiveXlsx,
    exportingXlsx,
  } = useWorkspace();

  const regions = useMemo(() => filteredModel?.by_region || [], [filteredModel?.by_region]);
  const cls = useMemo(() => filteredModel?.by_cl || [], [filteredModel?.by_cl]);
  const regionDaily = useMemo(() => filteredModel?.region_daily_trend || [], [filteredModel?.region_daily_trend]);

  const [selectedRegion, setSelectedRegion] = useState<string>(initialRegion);
  const [eiMetric, setEiMetric] = useState<"fwd_ei" | "rev_ei">("fwd_ei");

  const activeRegion = useMemo(() => {
    if (selectedRegion && regions.some((r) => r.region === selectedRegion)) return selectedRegion;
    if (filters.region && regions.some((r) => r.region === filters.region)) return filters.region;
    return regions[0]?.region || "";
  }, [selectedRegion, filters.region, regions]);

  const clsInRegion = useMemo(
    () => cls.filter((c) => !activeRegion || c.regions.includes(activeRegion)),
    [cls, activeRegion]
  );

  const maxRegTasks = useMemo(() => Math.max(1, ...regions.map((r) => r.total_tasks)), [regions]);
  const maxClTasks = useMemo(() => Math.max(1, ...clsInRegion.map((c) => c.total_tasks)), [clsInRegion]);

  // Multi-line daily EI trend series per region
  const regTrendLabels = useMemo(
    () => Array.from(new Set(regionDaily.map((r) => r.report_date))).sort(),
    [regionDaily]
  );

  const regTrendSeries = useMemo(() => {
    const regNames = regions.map((r) => r.region).slice(0, 6);
    const byKey = new Map<string, typeof regionDaily[number]>();
    regionDaily.forEach((row) => byKey.set(`${row.region}::${row.report_date}`, row));
    return regNames.map((reg, idx) => ({
      label: reg,
      color: CHART_PALETTE.series[idx % CHART_PALETTE.series.length],
      data: regTrendLabels.map((dt) => {
        const hit = byKey.get(`${reg}::${dt}`);
        if (!hit) return null;
        return eiMetric === "rev_ei" ? hit.rev_task_per_1k : hit.fwd_task_per_1k;
      }),
    }));
  }, [regions, regionDaily, regTrendLabels, eiMetric]);

  const regionColumns = useMemo<ColumnDef<RegionRow, unknown>[]>(
    () => [
      {
        accessorKey: "region",
        header: "Region",
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() => {
              setSelectedRegion(row.original.region);
              setFilter("region", row.original.region);
            }}
            className="font-bold text-[var(--accent)] hover:underline cursor-pointer text-left"
          >
            {row.original.region}
          </button>
        ),
      },
      { accessorKey: "source_dc_count", header: () => <span className="block text-right">Source DCs</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "dexter_count", header: () => <span className="block text-right">Dexters</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "forward_task", header: () => <span className="block text-right">Fwd Esc</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: { numeric: true }, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
      { accessorKey: "ofp", header: () => <span className="block text-right">OFP</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "reverse_task", header: () => <span className="block text-right">Rev Esc</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: { numeric: true }, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
      {
        accessorKey: "total_tasks",
        header: () => <span className="block text-right">Total Tasks</span>,
        meta: { numeric: true },
        cell: ({ row }) => (
          <TaskMagCell
            value={row.original.total_tasks}
            max={maxRegTasks}
            breach={(row.original.fwd_task_per_1k ?? 0) > FWD_EI_THRESHOLD || (row.original.rev_task_per_1k ?? 0) > REV_EI_THRESHOLD}
          />
        ),
      },
      {
        accessorKey: "top_category_3",
        header: "Top Category 3",
        cell: ({ row }) => (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openPivotModal({ dimension: "region", entity: row.original.region });
            }}
            className="max-w-[210px] truncate text-left text-[11px] hover:text-[var(--accent)] hover:underline cursor-pointer"
          >
            {row.original.top_category_3 ? `${row.original.top_category_3} (${fmtInt(row.original.top_category_count)})` : "—"}
          </button>
        ),
      },
      {
        id: "open_cl",
        header: "Drilldown",
        enableSorting: false,
        cell: ({ row }) => (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setFilter("region", row.original.region);
              router.push(`/cl`);
            }}
            className="inline-flex items-center gap-0.5 rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--accent)] hover:opacity-90 cursor-pointer"
          >
            CL View <ArrowUpRight className="h-3 w-3" />
          </button>
        ),
      },
    ],
    [maxRegTasks, openPivotModal, router, setFilter]
  );

  const clColumns = useMemo<ColumnDef<CLRow, unknown>[]>(
    () => [
      {
        accessorKey: "cl",
        header: "Cluster Lead (CL)",
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() => router.push(`/cl/${encodeURIComponent(row.original.cl)}`)}
            className="font-bold text-[var(--accent)] hover:underline cursor-pointer text-left"
          >
            {row.original.cl}
          </button>
        ),
      },
      { accessorKey: "al_count", header: () => <span className="block text-right">ALs</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "source_dc_count", header: () => <span className="block text-right">Source DCs</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "dexter_count", header: () => <span className="block text-right">Dexters</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "forward_task", header: () => <span className="block text-right">Fwd Esc</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: { numeric: true }, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
      { accessorKey: "ofp", header: () => <span className="block text-right">OFP</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "reverse_task", header: () => <span className="block text-right">Rev Esc</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: { numeric: true }, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
      {
        accessorKey: "total_tasks",
        header: () => <span className="block text-right">Total Tasks</span>,
        meta: { numeric: true },
        cell: ({ row }) => (
          <TaskMagCell
            value={row.original.total_tasks}
            max={maxClTasks}
            breach={(row.original.fwd_task_per_1k ?? 0) > FWD_EI_THRESHOLD || (row.original.rev_task_per_1k ?? 0) > REV_EI_THRESHOLD}
          />
        ),
      },
    ],
    [maxClTasks, router]
  );

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5 shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-faint)] mr-1">
            Focus Region:
          </span>
          {regions.map((r) => (
            <button
              key={r.region}
              type="button"
              onClick={() => setSelectedRegion(r.region)}
              className={`rounded-md border px-2.5 py-1 text-[11.5px] font-semibold cursor-pointer transition-colors ${
                activeRegion === r.region
                  ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              }`}
            >
              {r.region}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11px] font-semibold">
            {(
              [
                { id: "fwd_ei", label: "Fwd EI" },
                { id: "rev_ei", label: "Rev EI" },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setEiMetric(m.id)}
                className={`rounded px-2.5 py-0.5 cursor-pointer ${
                  eiMetric === m.id ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs" : "text-[var(--ink-muted)]"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={exportingXlsx}
            onClick={() => exportActiveXlsx("hierarchy", { region: activeRegion || undefined })}
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--accent)] hover:opacity-90 cursor-pointer disabled:opacity-50"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Export Region XLSX
          </button>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <ErrorBoundary name="Regional EI Benchmark">
          <div className="relative rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)]">
            <LoadingOverlay active={summaryLoading} message="Loading regions..." />
            <h2 className="text-[13px] font-bold text-[var(--ink-primary)] mb-1">Regional EI Benchmark (/1k)</h2>
            <p className="text-[11px] text-[var(--ink-muted)] mb-3">Weighted Forward vs Reverse EI across Regions</p>
            <div className="h-[245px]">
              <GroupedBarChart
                labels={regions.map((r) => r.region)}
                series={[
                  { label: "Fwd EI (/1k)", data: regions.map((r) => r.fwd_task_per_1k), color: CHART_PALETTE.cobalt },
                  { label: "Rev EI (/1k)", data: regions.map((r) => r.rev_task_per_1k), color: CHART_PALETTE.teal },
                ]}
                yRefLines={[
                  { value: FWD_EI_THRESHOLD, label: "Fwd 2.49", color: CHART_PALETTE.amber },
                  { value: REV_EI_THRESHOLD, label: "Rev 6.1", color: CHART_PALETTE.rose },
                ]}
              />
            </div>
          </div>
        </ErrorBoundary>

        <ErrorBoundary name="Regional Daily EI Curve">
          <div className="relative rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)]">
            <LoadingOverlay active={summaryLoading} message="Loading trend..." />
            <h2 className="text-[13px] font-bold text-[var(--ink-primary)] mb-1">
              Regional Daily {eiMetric === "rev_ei" ? "Reverse" : "Forward"} EI Trend (/1k)
            </h2>
            <p className="text-[11px] text-[var(--ink-muted)] mb-3">Daily EI trajectory comparing Regions</p>
            <div className="h-[245px]">
              <MultiLineChart
                labels={regTrendLabels}
                series={regTrendSeries}
                ySuffix="/1k"
                yRefLines={[
                  eiMetric === "rev_ei"
                    ? { value: REV_EI_THRESHOLD, label: "Rev 6.1", color: CHART_PALETTE.rose }
                    : { value: FWD_EI_THRESHOLD, label: "Fwd 2.49", color: CHART_PALETTE.amber },
                ]}
              />
            </div>
          </div>
        </ErrorBoundary>
      </div>

      {/* Regions Table */}
      <ErrorBoundary name="Regions Scorecard">
        <div className="relative overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]">
          <div className="border-b border-[var(--border-hairline)] px-4 py-2.5 flex items-center justify-between">
            <div>
              <h3 className="text-[13.5px] font-bold text-[var(--ink-primary)]">All Regions Scorecard ({regions.length})</h3>
              <p className="text-[11px] text-[var(--ink-muted)]">Click a Region to inspect its Cluster Leads below, or open CL View</p>
            </div>
          </div>
          <DataTable
            data={regions}
            columns={regionColumns}
            initialSorting={[{ id: "fwd_task_per_1k", desc: true }]}
            defaultPageSize={15}
            stickyFirstCol
          />
        </div>
      </ErrorBoundary>

      {/* CLs inside Selected Region */}
      {activeRegion && (
        <ErrorBoundary name="Region Child CLs">
          <div className="relative overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]">
            <div className="border-b border-[var(--border-hairline)] px-4 py-2.5 flex items-center justify-between">
              <div>
                <h3 className="text-[13.5px] font-bold text-[var(--ink-primary)]">
                  Cluster Leads in {activeRegion} ({clsInRegion.length})
                </h3>
                <p className="text-[11px] text-[var(--ink-muted)]">Click any CL name to open their dedicated CL Hub View page</p>
              </div>
            </div>
            <DataTable
              data={clsInRegion}
              columns={clColumns}
              initialSorting={[{ id: "fwd_task_per_1k", desc: true }]}
              defaultPageSize={25}
              stickyFirstCol
            />
          </div>
        </ErrorBoundary>
      )}
    </div>
  );
}
