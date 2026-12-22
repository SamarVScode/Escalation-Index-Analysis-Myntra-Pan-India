"use client";

import React, { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { FileSpreadsheet, Search, X } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import {
  FWD_EI_THRESHOLD,
  REV_EI_THRESHOLD,
  type DailyTrendRow,
  type DexterRow,
  type MonthlyTrendRow,
  type SourceDCRow,
  type WeeklyTrendRow,
} from "@/lib/contracts/escalation";
import { calcWeightedEI, fmtEI, fmtInt } from "@/lib/aggregation/math";
import { CHART_PALETTE, ComboTrendChart, DonutChart } from "@/components/charts/Charts";
import { DataTable } from "@/components/data-table/DataTable";
import { DataStatusBadge, EiBadge, LoadingOverlay, TaskMagCell } from "@/components/ui/Badges";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { MetricRail } from "@/components/shell/MetricRail";

export function OverviewView() {
  const {
    filteredModel,
    summaryLoading,
    loadingScopedTrend,
    openHubDrawer,
    openPivotModal,
    setFilter,
    exportActiveXlsx,
    exportingXlsx,
  } = useWorkspace();

  const [trendGrain, setTrendGrain] = useState<"daily" | "weekly" | "monthly">("daily");
  const [donutMode, setDonutMode] = useState<"leg" | "cat3">("leg");
  const [activeTab, setActiveTab] = useState<"watchlist" | "source_dc" | "dexters" | "periods">("watchlist");
  const [watchBreachMode, setWatchBreachMode] = useState<"all" | "fwd" | "rev" | "both">("all");
  const [periodTabMode, setPeriodTabMode] = useState<"daily" | "weekly" | "monthly">("daily");
  const [draftQuickSearch, setDraftQuickSearch] = useState("");
  const [quickSearch, setQuickSearch] = useState("");

  const s = filteredModel?.summary;
  const qLower = quickSearch.trim().toLowerCase();

  const watchlistRows = useMemo(() => {
    const list = (filteredModel?.by_dexter || []).filter((h) => {
      const fBr = h.fwd_task_per_1k !== null && h.fwd_task_per_1k > FWD_EI_THRESHOLD;
      const rBr = h.rev_task_per_1k !== null && h.rev_task_per_1k > REV_EI_THRESHOLD;
      if (watchBreachMode === "fwd") return fBr;
      if (watchBreachMode === "rev") return rBr;
      if (watchBreachMode === "both") return fBr && rBr;
      return fBr || rBr;
    });
    const filtered = qLower
      ? list.filter(
          (h) =>
            h.dexter.toLowerCase().includes(qLower) ||
            h.source_dc.toLowerCase().includes(qLower) ||
            h.al.toLowerCase().includes(qLower) ||
            h.cl.toLowerCase().includes(qLower) ||
            h.region.toLowerCase().includes(qLower)
        )
      : list;
    return [...filtered].sort((a, b) => {
      if (watchBreachMode === "rev") return (b.rev_task_per_1k ?? 0) - (a.rev_task_per_1k ?? 0);
      if (watchBreachMode === "fwd") return (b.fwd_task_per_1k ?? 0) - (a.fwd_task_per_1k ?? 0);
      const aRatio = Math.max((a.fwd_task_per_1k ?? 0) / FWD_EI_THRESHOLD, (a.rev_task_per_1k ?? 0) / REV_EI_THRESHOLD);
      const bRatio = Math.max((b.fwd_task_per_1k ?? 0) / FWD_EI_THRESHOLD, (b.rev_task_per_1k ?? 0) / REV_EI_THRESHOLD);
      return bRatio - aRatio;
    });
  }, [filteredModel?.by_dexter, qLower, watchBreachMode]);

  const sourceDcRows = useMemo(() => {
    const list = filteredModel?.by_source_dc || [];
    return qLower
      ? list.filter(
          (r) =>
            r.source_dc.toLowerCase().includes(qLower) ||
            r.al.toLowerCase().includes(qLower) ||
            r.cl.toLowerCase().includes(qLower) ||
            r.region.toLowerCase().includes(qLower)
        )
      : list;
  }, [filteredModel?.by_source_dc, qLower]);

  const dexterRows = useMemo(() => {
    const list = filteredModel?.by_dexter || [];
    return qLower
      ? list.filter(
          (h) =>
            h.dexter.toLowerCase().includes(qLower) ||
            h.source_dc.toLowerCase().includes(qLower) ||
            h.al.toLowerCase().includes(qLower) ||
            h.cl.toLowerCase().includes(qLower) ||
            h.region.toLowerCase().includes(qLower)
        )
      : list;
  }, [filteredModel?.by_dexter, qLower]);

  const maxWatchTasks = useMemo(() => Math.max(1, ...watchlistRows.map((r) => r.total_tasks)), [watchlistRows]);
  const maxDcTasks = useMemo(() => Math.max(1, ...sourceDcRows.map((r) => r.total_tasks)), [sourceDcRows]);
  const maxDexTasks = useMemo(() => Math.max(1, ...dexterRows.map((r) => r.total_tasks)), [dexterRows]);

  const dexterColumns = (maxTasks: number): ColumnDef<DexterRow, unknown>[] => [
    {
      accessorKey: "dexter",
      header: "Dexter Hub",
      cell: ({ row }) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            openHubDrawer(row.original.dexter);
          }}
          className="font-bold text-[var(--accent)] hover:underline cursor-pointer text-left"
        >
          {row.original.dexter}
        </button>
      ),
    },
    {
      accessorKey: "source_dc",
      header: "Source DC",
      cell: ({ getValue }) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setFilter("source_dc", String(getValue()));
          }}
          className="text-[var(--ink-secondary)] hover:text-[var(--accent)] hover:underline cursor-pointer"
        >
          {String(getValue())}
        </button>
      ),
    },
    {
      accessorKey: "region",
      header: "Region",
    },
    {
      accessorKey: "al",
      header: "AL",
      cell: ({ getValue }) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setFilter("al", String(getValue()));
          }}
          className="hover:text-[var(--accent)] hover:underline cursor-pointer"
        >
          {String(getValue())}
        </button>
      ),
    },
    {
      accessorKey: "cl",
      header: "CL",
    },
    {
      accessorKey: "ofd",
      header: () => <span className="block text-right">OFD</span>,
      meta: { numeric: true },
      cell: ({ getValue }) => fmtInt(getValue() as number),
    },
    {
      accessorKey: "forward_task",
      header: () => <span className="block text-right">Fwd Esc</span>,
      meta: { numeric: true },
      cell: ({ getValue }) => fmtInt(getValue() as number),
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
      header: () => <span className="block text-right">Rev Esc</span>,
      meta: { numeric: true },
      cell: ({ getValue }) => fmtInt(getValue() as number),
    },
    {
      accessorKey: "rev_task_per_1k",
      header: () => <span className="block text-right">Rev EI</span>,
      meta: { numeric: true },
      cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} />,
    },
    {
      accessorKey: "total_tasks",
      header: () => <span className="block text-right">Total Tasks</span>,
      meta: { numeric: true },
      cell: ({ row }) => (
        <TaskMagCell
          value={row.original.total_tasks}
          max={maxTasks}
          breach={
            (row.original.fwd_task_per_1k ?? 0) > FWD_EI_THRESHOLD ||
            (row.original.rev_task_per_1k ?? 0) > REV_EI_THRESHOLD
          }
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
            openPivotModal({ dimension: "dexter", entity: row.original.dexter });
          }}
          className="max-w-[200px] truncate text-left text-[11px] text-[var(--ink-secondary)] hover:text-[var(--accent)] hover:underline cursor-pointer"
          title={row.original.top_category_3 || "None"}
        >
          {row.original.top_category_3 ? `${row.original.top_category_3} (${fmtInt(row.original.top_category_count)})` : "—"}
        </button>
      ),
    },
    {
      accessorKey: "data_status",
      header: "Status",
      cell: ({ getValue }) => <DataStatusBadge status={String(getValue() || "OK")} />,
    },
  ];

  const sourceDcColumns = useMemo<ColumnDef<SourceDCRow, unknown>[]>(
    () => [
      {
        accessorKey: "source_dc",
        header: "Source DC",
        cell: ({ row }) => (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setFilter("source_dc", row.original.source_dc);
            }}
            className="font-bold text-[var(--accent)] hover:underline cursor-pointer text-left"
          >
            {row.original.source_dc}
          </button>
        ),
      },
      { accessorKey: "region", header: "Region" },
      { accessorKey: "al", header: "AL" },
      { accessorKey: "cl", header: "CL" },
      {
        accessorKey: "dexter_count",
        header: () => <span className="block text-right">Dexters</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => fmtInt(getValue() as number),
      },
      {
        accessorKey: "ofd",
        header: () => <span className="block text-right">OFD</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => fmtInt(getValue() as number),
      },
      {
        accessorKey: "forward_task",
        header: () => <span className="block text-right">Fwd Esc</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => fmtInt(getValue() as number),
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
        header: () => <span className="block text-right">Rev Esc</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => fmtInt(getValue() as number),
      },
      {
        accessorKey: "rev_task_per_1k",
        header: () => <span className="block text-right">Rev EI</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} />,
      },
      {
        accessorKey: "total_tasks",
        header: () => <span className="block text-right">Total Tasks</span>,
        meta: { numeric: true },
        cell: ({ row }) => (
          <TaskMagCell
            value={row.original.total_tasks}
            max={maxDcTasks}
            breach={
              (row.original.fwd_task_per_1k ?? 0) > FWD_EI_THRESHOLD ||
              (row.original.rev_task_per_1k ?? 0) > REV_EI_THRESHOLD
            }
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
              openPivotModal({ dimension: "source_dc", entity: row.original.source_dc });
            }}
            className="max-w-[200px] truncate text-left text-[11px] text-[var(--ink-secondary)] hover:text-[var(--accent)] hover:underline cursor-pointer"
          >
            {row.original.top_category_3 ? `${row.original.top_category_3} (${fmtInt(row.original.top_category_count)})` : "—"}
          </button>
        ),
      },
    ],
    [maxDcTasks, openPivotModal, setFilter]
  );

  type PeriodRow = {
    period: string;
    ofd: number;
    forward_task: number;
    fwd_task_per_1k: number | null;
    ofp: number;
    reverse_task: number;
    rev_task_per_1k: number | null;
    total_tasks: number;
  };

  const periodTableRows = useMemo<PeriodRow[]>(() => {
    if (!filteredModel) return [];
    if (periodTabMode === "weekly") {
      return (filteredModel.weekly_trend || []).map((w: WeeklyTrendRow) => ({
        period: `${w.week_label} (${w.days_count}d)`,
        ofd: w.ofd,
        forward_task: w.forward_task,
        fwd_task_per_1k: w.fwd_task_per_1k,
        ofp: w.ofp,
        reverse_task: w.reverse_task,
        rev_task_per_1k: w.rev_task_per_1k,
        total_tasks: w.total_tasks,
      }));
    }
    if (periodTabMode === "monthly") {
      return (filteredModel.monthly_trend || []).map((m: MonthlyTrendRow) => ({
        period: `${m.month_label} (${m.days_count}d)`,
        ofd: m.ofd,
        forward_task: m.forward_task,
        fwd_task_per_1k: m.fwd_task_per_1k,
        ofp: m.ofp,
        reverse_task: m.reverse_task,
        rev_task_per_1k: m.rev_task_per_1k,
        total_tasks: m.total_tasks,
      }));
    }
    return (filteredModel.daily_trend || []).map((d: DailyTrendRow) => ({
      period: d.report_date,
      ofd: d.ofd,
      forward_task: d.forward_task,
      fwd_task_per_1k: d.fwd_task_per_1k,
      ofp: d.ofp,
      reverse_task: d.reverse_task,
      rev_task_per_1k: d.rev_task_per_1k,
      total_tasks: d.total_tasks,
    }));
  }, [filteredModel, periodTabMode]);

  const maxPeriodTasks = useMemo(() => Math.max(1, ...periodTableRows.map((p) => p.total_tasks)), [periodTableRows]);

  const periodColumns = useMemo<ColumnDef<PeriodRow, unknown>[]>(
    () => [
      {
        accessorKey: "period",
        header: "Period",
        cell: ({ getValue }) => <span className="font-mono-num font-bold">{String(getValue())}</span>,
      },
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
        cell: ({ getValue }) => <TaskMagCell value={getValue() as number} max={maxPeriodTasks} />,
      },
    ],
    [maxPeriodTasks]
  );

  // Trend chart series
  const activeTrendRows =
    trendGrain === "weekly"
      ? filteredModel?.weekly_trend || []
      : trendGrain === "monthly"
      ? filteredModel?.monthly_trend || []
      : filteredModel?.daily_trend || [];

  const trendLabels = activeTrendRows.map((r) =>
    "week_label" in r ? r.week_label : "month_label" in r ? r.month_label : r.report_date
  );

  const top5Cats = (filteredModel?.by_category_3 || []).slice(0, 6);

  // Footer totals helper for Dexter/SourceDC tables
  const makeDexterFooter = (rows: DexterRow[], colSpanPrefix: number) => {
    const ofd = rows.reduce((a, b) => a + b.ofd, 0);
    const fwd = rows.reduce((a, b) => a + b.forward_task, 0);
    const ofp = rows.reduce((a, b) => a + b.ofp, 0);
    const rev = rows.reduce((a, b) => a + b.reverse_task, 0);
    const tot = rows.reduce((a, b) => a + b.total_tasks, 0);
    return (
      <tr className="text-[11px] font-mono-num">
        <td colSpan={colSpanPrefix} className="px-2.5 py-2 text-left font-sans font-bold">
          Weighted Total ({fmtInt(rows.length)} hubs)
        </td>
        <td className="px-2.5 py-2 text-right">{fmtInt(ofd)}</td>
        <td className="px-2.5 py-2 text-right">{fmtInt(fwd)}</td>
        <td className="px-2.5 py-2 text-right">{fmtEI(calcWeightedEI(fwd, ofd))}</td>
        <td className="px-2.5 py-2 text-right">{fmtInt(ofp)}</td>
        <td className="px-2.5 py-2 text-right">{fmtInt(rev)}</td>
        <td className="px-2.5 py-2 text-right">{fmtEI(calcWeightedEI(rev, ofp))}</td>
        <td className="px-2.5 py-2 text-right">{fmtInt(tot)}</td>
        <td colSpan={2} />
      </tr>
    );
  };

  return (
    <div className="space-y-4">
      {/* Page-scoped Pan-India EI KPIs (only on Overview) */}
      <MetricRail />

      {/* Row 1: Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <ErrorBoundary name="EI Trend Chart">
          <div className="relative lg:col-span-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
            <LoadingOverlay active={summaryLoading || loadingScopedTrend} message="Updating EI trend..." />
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-[13.5px] font-bold text-[var(--ink-primary)]">
                  Escalation Index &amp; Ticket Volume Trend
                </h2>
                <p className="text-[11px] text-[var(--ink-muted)]">
                  Weighted Fwd (/1k OFD) &amp; Rev (/1k OFP) vs dashed thresholds (2.49 / 6.10)
                </p>
              </div>
              <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11px] font-semibold">
                {(["daily", "weekly", "monthly"] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setTrendGrain(g)}
                    className={`rounded px-2.5 py-1 capitalize cursor-pointer ${
                      trendGrain === g
                        ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs"
                        : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>
            <div className="h-[265px]">
              <ComboTrendChart
                labels={trendLabels}
                bars={activeTrendRows.map((r) => r.total_tasks)}
                line1={activeTrendRows.map((r) => r.fwd_task_per_1k)}
                line2={activeTrendRows.map((r) => r.rev_task_per_1k)}
                yRefLines={[
                  { value: FWD_EI_THRESHOLD, label: "Fwd 2.49", color: CHART_PALETTE.amber },
                  { value: REV_EI_THRESHOLD, label: "Rev 6.1", color: CHART_PALETTE.rose },
                ]}
              />
            </div>
          </div>
        </ErrorBoundary>

        <ErrorBoundary name="Mix Donut Chart">
          <div className="relative lg:col-span-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
            <LoadingOverlay active={summaryLoading} message="Calculating mix..." />
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-[13.5px] font-bold text-[var(--ink-primary)]">Escalation Split</h2>
                <p className="text-[11px] text-[var(--ink-muted)]">
                  {donutMode === "leg" ? "Forward vs Reverse Leg" : "Top Category 3 Issues"}
                </p>
              </div>
              <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setDonutMode("leg")}
                  className={`rounded px-2 py-0.5 cursor-pointer ${
                    donutMode === "leg" ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs" : "text-[var(--ink-muted)]"
                  }`}
                >
                  Leg
                </button>
                <button
                  type="button"
                  onClick={() => setDonutMode("cat3")}
                  className={`rounded px-2 py-0.5 cursor-pointer ${
                    donutMode === "cat3" ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs" : "text-[var(--ink-muted)]"
                  }`}
                >
                  Top Cat 3
                </button>
              </div>
            </div>
            <div className="h-[265px]">
              {donutMode === "leg" ? (
                <DonutChart
                  labels={["Forward Tasks", "Reverse Tasks"]}
                  data={[s?.total_forward_task || 0, s?.total_reverse_task || 0]}
                  colors={[CHART_PALETTE.cobalt, CHART_PALETTE.teal]}
                  centerText={s ? fmtInt(s.total_tasks) : "0"}
                />
              ) : (
                <DonutChart
                  labels={top5Cats.map((c) => c.category_3)}
                  data={top5Cats.map((c) => c.task_count)}
                  centerText={fmtInt(top5Cats.reduce((a, b) => a + b.task_count, 0))}
                  emptyText="No Category 3 breakdown"
                />
              )}
            </div>
          </div>
        </ErrorBoundary>
      </div>

      {/* Row 2: Tabbed Operational Tables */}
      <ErrorBoundary name="Overview Tables">
        <div className="relative rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
          <LoadingOverlay active={summaryLoading} message="Loading tables..." />
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11.5px] font-semibold">
              {[
                { id: "watchlist", label: `Breaching Watchlist (${fmtInt(watchlistRows.length)})` },
                { id: "source_dc", label: `All Source DCs (${fmtInt(sourceDcRows.length)})` },
                { id: "dexters", label: `All Dexters (${fmtInt(dexterRows.length)})` },
                { id: "periods", label: "Period Summary" },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id as typeof activeTab)}
                  className={`rounded px-2.5 py-1 transition-colors cursor-pointer ${
                    activeTab === t.id
                      ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeTab === "watchlist" && (
                <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11px] font-semibold">
                  {[
                    { id: "all", label: "Any SLA" },
                    { id: "fwd", label: "Fwd >2.49" },
                    { id: "rev", label: "Rev >6.1" },
                    { id: "both", label: "Both" },
                  ].map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setWatchBreachMode(b.id as typeof watchBreachMode)}
                      className={`rounded px-2 py-0.5 cursor-pointer ${
                        watchBreachMode === b.id ? "bg-[var(--bg-surface)] text-[var(--rose)] shadow-2xs" : "text-[var(--ink-muted)]"
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              )}
              {activeTab === "periods" ? (
                <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11px] font-semibold">
                  {(["daily", "weekly", "monthly"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPeriodTabMode(m)}
                      className={`rounded px-2 py-0.5 capitalize cursor-pointer ${
                        periodTabMode === m ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs" : "text-[var(--ink-muted)]"
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setQuickSearch(draftQuickSearch);
                  }}
                  className="flex items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-[11.5px]"
                >
                  <Search className="h-3.5 w-3.5 text-[var(--ink-muted)] mr-1.5" />
                  <input
                    type="text"
                    value={draftQuickSearch}
                    onChange={(e) => setDraftQuickSearch(e.target.value)}
                    placeholder="Filter table (Enter)..."
                    className="w-[155px] bg-transparent text-[11.5px] focus:outline-none"
                  />
                  {draftQuickSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setDraftQuickSearch("");
                        setQuickSearch("");
                      }}
                      className="text-[var(--ink-muted)] px-1 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                  <button type="submit" className="ml-1 rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent)] cursor-pointer">
                    Find
                  </button>
                </form>
              )}

              <button
                type="button"
                disabled={exportingXlsx}
                onClick={() => exportActiveXlsx(activeTab === "source_dc" ? "source_dc" : "overview")}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--emerald)]" />
                Export
              </button>
            </div>
          </div>

          {activeTab === "watchlist" && (
            <DataTable
              data={watchlistRows}
              columns={dexterColumns(maxWatchTasks)}
              stickyFirstCol
              defaultPageSize={25}
              maxHeightClass="max-h-[430px]"
              emptyText="No Dexter hubs breaching Fwd (> 2.49) or Rev (> 6.1) thresholds in current scope."
              onRowClick={(r) => openHubDrawer(r.dexter)}
              footerRow={makeDexterFooter(watchlistRows, 5)}
            />
          )}

          {activeTab === "source_dc" && (
            <DataTable
              data={sourceDcRows}
              columns={sourceDcColumns}
              stickyFirstCol
              defaultPageSize={25}
              maxHeightClass="max-h-[430px]"
              footerRow={(() => {
                const ofd = sourceDcRows.reduce((a, b) => a + b.ofd, 0);
                const fwd = sourceDcRows.reduce((a, b) => a + b.forward_task, 0);
                const ofp = sourceDcRows.reduce((a, b) => a + b.ofp, 0);
                const rev = sourceDcRows.reduce((a, b) => a + b.reverse_task, 0);
                const tot = sourceDcRows.reduce((a, b) => a + b.total_tasks, 0);
                return (
                  <tr className="text-[11px] font-mono-num">
                    <td colSpan={4} className="px-2.5 py-2 text-left font-sans font-bold">
                      Weighted Total ({fmtInt(sourceDcRows.length)} Source DCs)
                    </td>
                    <td className="px-2.5 py-2 text-right">{fmtInt(sourceDcRows.reduce((a, b) => a + (b.dexter_count || 0), 0))}</td>
                    <td className="px-2.5 py-2 text-right">{fmtInt(ofd)}</td>
                    <td className="px-2.5 py-2 text-right">{fmtInt(fwd)}</td>
                    <td className="px-2.5 py-2 text-right">{fmtEI(calcWeightedEI(fwd, ofd))}</td>
                    <td className="px-2.5 py-2 text-right">{fmtInt(ofp)}</td>
                    <td className="px-2.5 py-2 text-right">{fmtInt(rev)}</td>
                    <td className="px-2.5 py-2 text-right">{fmtEI(calcWeightedEI(rev, ofp))}</td>
                    <td className="px-2.5 py-2 text-right">{fmtInt(tot)}</td>
                    <td />
                  </tr>
                );
              })()}
            />
          )}

          {activeTab === "dexters" && (
            <DataTable
              data={dexterRows}
              columns={dexterColumns(maxDexTasks)}
              stickyFirstCol
              defaultPageSize={25}
              maxHeightClass="max-h-[430px]"
              onRowClick={(r) => openHubDrawer(r.dexter)}
              footerRow={makeDexterFooter(dexterRows, 5)}
            />
          )}

          {activeTab === "periods" && (
            <DataTable
              data={periodTableRows}
              columns={periodColumns}
              defaultPageSize={25}
              maxHeightClass="max-h-[430px]"
            />
          )}
        </div>
      </ErrorBoundary>
    </div>
  );
}
