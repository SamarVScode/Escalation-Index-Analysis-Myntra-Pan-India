"use client";

import React, { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Search, X } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { FWD_EI_THRESHOLD, REV_EI_THRESHOLD, type DexterRow } from "@/lib/contracts/escalation";
import { fmtInt } from "@/lib/aggregation/math";
import { CHART_PALETTE, DonutChart, HorizontalBarChart } from "@/components/charts/Charts";
import { DataTable } from "@/components/data-table/DataTable";
import { DataStatusBadge, EiBadge, LoadingOverlay, TaskMagCell } from "@/components/ui/Badges";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";

export function HubsView() {
  const { filteredModel, summaryLoading, openHubDrawer, openPivotModal } = useWorkspace();

  const [minVol, setMinVol] = useState<0 | 100 | 500>(0);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [breachFilter, setBreachFilter] = useState<"all" | "any" | "fwd" | "rev" | "both">("all");
  const [chartMetric, setChartMetric] = useState<"fwd_ei" | "rev_ei">("fwd_ei");
  const [draftQuery, setDraftQuery] = useState("");
  const [query, setQuery] = useState("");

  const dexters = useMemo(() => filteredModel?.by_dexter || [], [filteredModel?.by_dexter]);

  const statusCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const h of dexters) {
      const k = h.data_status || "OK";
      map.set(k, (map.get(k) || 0) + 1);
    }
    return Array.from(map.entries()).map(([status, count]) => ({ status, count }));
  }, [dexters]);

  const filteredHubs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dexters.filter((h) => {
      if (minVol > 0) {
        const vol = chartMetric === "rev_ei" ? h.ofp || 0 : h.ofd || 0;
        if (vol < minVol) return false;
      }
      if (statusFilter !== "ALL" && (h.data_status || "OK") !== statusFilter) return false;
      const fBr = h.fwd_task_per_1k !== null && h.fwd_task_per_1k > FWD_EI_THRESHOLD;
      const rBr = h.rev_task_per_1k !== null && h.rev_task_per_1k > REV_EI_THRESHOLD;
      if (breachFilter === "any" && !(fBr || rBr)) return false;
      if (breachFilter === "fwd" && !fBr) return false;
      if (breachFilter === "rev" && !rBr) return false;
      if (breachFilter === "both" && !(fBr && rBr)) return false;
      if (q) {
        const hay = `${h.dexter} ${h.source_dc} ${h.al} ${h.cl} ${h.region}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [dexters, minVol, chartMetric, statusFilter, breachFilter, query]);

  const topOutliers = useMemo(
    () =>
      [...filteredHubs]
        .filter((h) => (chartMetric === "rev_ei" ? (h.rev_task_per_1k ?? 0) > 0 : (h.fwd_task_per_1k ?? 0) > 0))
        .sort((a, b) =>
          chartMetric === "rev_ei"
            ? (b.rev_task_per_1k ?? 0) - (a.rev_task_per_1k ?? 0)
            : (b.fwd_task_per_1k ?? 0) - (a.fwd_task_per_1k ?? 0)
        )
        .slice(0, 12),
    [filteredHubs, chartMetric]
  );

  const maxTasks = useMemo(() => Math.max(1, ...filteredHubs.map((h) => h.total_tasks)), [filteredHubs]);

  const columns = useMemo<ColumnDef<DexterRow, unknown>[]>(
    () => [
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
            className="font-bold text-[var(--accent)] hover:underline cursor-pointer"
          >
            {row.original.dexter}
          </button>
        ),
      },
      { accessorKey: "source_dc", header: "Source DC" },
      { accessorKey: "region", header: "Region" },
      { accessorKey: "al", header: "AL" },
      { accessorKey: "cl", header: "CL" },
      { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "forward_task", header: () => <span className="block text-right">Fwd Esc</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: { numeric: true }, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
      { accessorKey: "ofp", header: () => <span className="block text-right">OFP</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "reverse_task", header: () => <span className="block text-right">Rev Esc</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: { numeric: true }, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
      {
        accessorKey: "total_tasks",
        header: () => <span className="block text-right">Tasks</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => <TaskMagCell value={getValue() as number} max={maxTasks} />,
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
            className="max-w-[180px] truncate text-left text-[11px] hover:text-[var(--accent)] hover:underline cursor-pointer"
          >
            {row.original.top_category_3 || "—"}
          </button>
        ),
      },
      { accessorKey: "data_status", header: "Status", cell: ({ getValue }) => <DataStatusBadge status={String(getValue() || "OK")} /> },
    ],
    [maxTasks, openHubDrawer, openPivotModal]
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <ErrorBoundary name="Top Breaching Outliers">
          <div className="relative lg:col-span-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
            <LoadingOverlay active={summaryLoading} message="Ranking hubs..." />
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h2 className="text-[13px] font-bold text-[var(--ink-primary)]">
                  Top Dexter Outliers by {chartMetric === "rev_ei" ? "Reverse EI (/1k)" : "Forward EI (/1k)"}
                </h2>
                <p className="text-[11px] text-[var(--ink-muted)]">
                  Full hub names preserved — click any bar to open the Hub Ticket Drawer
                </p>
              </div>
              <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setChartMetric("fwd_ei")}
                  className={`rounded px-2 py-0.5 cursor-pointer ${
                    chartMetric === "fwd_ei" ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs" : "text-[var(--ink-muted)]"
                  }`}
                >
                  Fwd EI (&gt;2.49)
                </button>
                <button
                  type="button"
                  onClick={() => setChartMetric("rev_ei")}
                  className={`rounded px-2 py-0.5 cursor-pointer ${
                    chartMetric === "rev_ei" ? "bg-[var(--bg-surface)] text-[var(--rose)] shadow-2xs" : "text-[var(--ink-muted)]"
                  }`}
                >
                  Rev EI (&gt;6.10)
                </button>
              </div>
            </div>
            <HorizontalBarChart
              labels={topOutliers.map((h) => h.dexter)}
              data={topOutliers.map((h) => (chartMetric === "rev_ei" ? h.rev_task_per_1k : h.fwd_task_per_1k))}
              colors={topOutliers.map((h) => {
                const val = chartMetric === "rev_ei" ? h.rev_task_per_1k : h.fwd_task_per_1k;
                const thr = chartMetric === "rev_ei" ? REV_EI_THRESHOLD : FWD_EI_THRESHOLD;
                return (val ?? 0) > thr ? CHART_PALETTE.rose : CHART_PALETTE.cobalt;
              })}
              label={chartMetric === "rev_ei" ? "Rev EI (/1k)" : "Fwd EI (/1k)"}
              decimals={2}
              xRefLines={[
                {
                  value: chartMetric === "rev_ei" ? REV_EI_THRESHOLD : FWD_EI_THRESHOLD,
                  label: chartMetric === "rev_ei" ? "6.1" : "2.49",
                  color: CHART_PALETTE.rose,
                },
              ]}
              onBarClick={(lbl) => openHubDrawer(lbl)}
            />
          </div>
        </ErrorBoundary>

        <ErrorBoundary name="Data Status Split">
          <div className="relative lg:col-span-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
            <LoadingOverlay active={summaryLoading} message="Checking statuses..." />
            <h2 className="text-[13px] font-bold text-[var(--ink-primary)] mb-1">Hub Data Status Split</h2>
            <p className="text-[11px] text-[var(--ink-muted)] mb-3">OK vs missing OFD/OFP or zero-task cohorts</p>
            <div className="h-[270px]">
              <DonutChart
                labels={statusCounts.map((s) => s.status)}
                data={statusCounts.map((s) => s.count)}
                centerText={fmtInt(dexters.length)}
              />
            </div>
          </div>
        </ErrorBoundary>
      </div>

      {/* Master Hub Ledger */}
      <ErrorBoundary name="Master Hub Ledger">
        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[13px] font-bold text-[var(--ink-primary)] mr-2">
                Master Dexter Ledger ({fmtInt(filteredHubs.length)})
              </h3>
              <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11px] font-semibold">
                {[
                  { v: 0, label: "All Vol" },
                  { v: 100, label: chartMetric === "rev_ei" ? "≥100 OFP" : "≥100 OFD" },
                  { v: 500, label: chartMetric === "rev_ei" ? "≥500 OFP" : "≥500 OFD" },
                ].map((opt) => (
                  <button
                    key={opt.v}
                    type="button"
                    onClick={() => setMinVol(opt.v as typeof minVol)}
                    className={`rounded px-2 py-0.5 cursor-pointer ${
                      minVol === opt.v ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs" : "text-[var(--ink-muted)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11px] font-semibold">
                {[
                  { id: "all", label: "All SLA" },
                  { id: "any", label: "Any Breach" },
                  { id: "fwd", label: "Fwd >2.49" },
                  { id: "rev", label: "Rev >6.1" },
                  { id: "both", label: "Both" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBreachFilter(opt.id as typeof breachFilter)}
                    className={`rounded px-2 py-0.5 cursor-pointer ${
                      breachFilter === opt.id ? "bg-[var(--bg-surface)] text-[var(--rose)] shadow-2xs" : "text-[var(--ink-muted)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1 text-[11px]">
                {["ALL", ...statusCounts.map((s) => s.status)].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-full border px-2.5 py-0.5 font-semibold cursor-pointer ${
                      statusFilter === st
                        ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]"
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setQuery(draftQuery);
              }}
              className="flex items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-[11.5px]"
            >
              <Search className="h-3.5 w-3.5 text-[var(--ink-muted)] mr-1.5" />
              <input
                type="text"
                value={draftQuery}
                onChange={(e) => setDraftQuery(e.target.value)}
                placeholder="Search hub / DC / AL (Enter)..."
                className="w-[175px] bg-transparent focus:outline-none"
              />
              {draftQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setDraftQuery("");
                    setQuery("");
                  }}
                  className="text-[var(--ink-muted)] px-1 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
              <button type="submit" className="ml-1 rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent)] cursor-pointer">
                Search
              </button>
            </form>
          </div>

          <DataTable
            data={filteredHubs}
            columns={columns}
            stickyFirstCol
            defaultPageSize={25}
            maxHeightClass="max-h-[480px]"
            onRowClick={(r) => openHubDrawer(r.dexter)}
          />
        </div>
      </ErrorBoundary>
    </div>
  );
}
