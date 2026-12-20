"use client";

import React, { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowLeft, ChevronDown, ChevronRight, FileSpreadsheet, Search, X } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useScopedTrend } from "@/lib/api/hooks";
import { FWD_EI_THRESHOLD, REV_EI_THRESHOLD, type DexterRow } from "@/lib/contracts/escalation";
import { fmtInt } from "@/lib/aggregation/math";
import { CHART_PALETTE, ComboTrendChart, HorizontalBarChart } from "@/components/charts/Charts";
import { DataTable } from "@/components/data-table/DataTable";
import { DataStatusBadge, EiBadge, LoadingOverlay, TaskMagCell } from "@/components/ui/Badges";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";

export function SourceDCView({ initialSourceDC = "" }: { initialSourceDC?: string }) {
  const {
    filteredModel,
    summaryLoading,
    startDate,
    endDate,
    filters,
    openHubDrawer,
    openPivotModal,
    exportActiveXlsx,
    exportingXlsx,
  } = useWorkspace();

  const sourceDcs = useMemo(() => filteredModel?.by_source_dc || [], [filteredModel?.by_source_dc]);
  const dexters = useMemo(() => filteredModel?.by_dexter || [], [filteredModel?.by_dexter]);

  const [selectedDC, setSelectedDC] = useState<string>(initialSourceDC);
  const [eiMetric, setEiMetric] = useState<"fwd_ei" | "rev_ei">("fwd_ei");
  const [showAllDcsInChart, setShowAllDcsInChart] = useState(false);
  const [expandedDCs, setExpandedDCs] = useState<Record<string, boolean>>({});
  const [draftLedgerSearch, setDraftLedgerSearch] = useState("");
  const [ledgerSearch, setLedgerSearch] = useState("");
  const [trendGrain, setTrendGrain] = useState<"daily" | "weekly">("daily");

  const activeDC = useMemo(() => {
    if (selectedDC && sourceDcs.some((d) => d.source_dc === selectedDC)) return selectedDC;
    if (filters.source_dc && sourceDcs.some((d) => d.source_dc === filters.source_dc)) return filters.source_dc;
    return sourceDcs[0]?.source_dc || "";
  }, [selectedDC, filters.source_dc, sourceDcs]);

  const dcRecord = useMemo(() => sourceDcs.find((d) => d.source_dc === activeDC), [sourceDcs, activeDC]);
  const childDexters = useMemo(() => dexters.filter((h) => h.source_dc === activeDC), [dexters, activeDC]);

  const scopedTrend = useScopedTrend(
    {
      start_date: startDate,
      end_date: endDate,
      source_dc: activeDC || undefined,
      region: filters.region || undefined,
      cl: filters.cl || undefined,
      al: filters.al || undefined,
    },
    Boolean(activeDC && startDate && endDate)
  );

  const activeThresh = eiMetric === "rev_ei" ? REV_EI_THRESHOLD : FWD_EI_THRESHOLD;
  const rankedDcs = useMemo(
    () =>
      [...sourceDcs].sort((a, b) =>
        eiMetric === "rev_ei"
          ? (b.rev_task_per_1k ?? 0) - (a.rev_task_per_1k ?? 0)
          : (b.fwd_task_per_1k ?? 0) - (a.fwd_task_per_1k ?? 0)
      ),
    [sourceDcs, eiMetric]
  );
  const chartDcs = useMemo(() => (showAllDcsInChart ? rankedDcs : rankedDcs.slice(0, 12)), [rankedDcs, showAllDcsInChart]);
  const rankedChildDexters = useMemo(
    () =>
      [...childDexters].sort((a, b) =>
        eiMetric === "rev_ei"
          ? (b.rev_task_per_1k ?? 0) - (a.rev_task_per_1k ?? 0)
          : (b.fwd_task_per_1k ?? 0) - (a.fwd_task_per_1k ?? 0)
      ),
    [childDexters, eiMetric]
  );

  const maxChildTasks = useMemo(() => Math.max(1, ...childDexters.map((d) => d.total_tasks)), [childDexters]);

  const childDexterCols = useMemo<ColumnDef<DexterRow, unknown>[]>(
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
        cell: ({ getValue }) => <TaskMagCell value={getValue() as number} max={maxChildTasks} />,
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
    [maxChildTasks, openHubDrawer, openPivotModal]
  );

  const ledgerDcs = useMemo(() => {
    const q = ledgerSearch.trim().toLowerCase();
    if (!q) return sourceDcs;
    return sourceDcs.filter(
      (dc) =>
        dc.source_dc.toLowerCase().includes(q) ||
        dc.al.toLowerCase().includes(q) ||
        dc.cl.toLowerCase().includes(q) ||
        dc.region.toLowerCase().includes(q)
    );
  }, [sourceDcs, ledgerSearch]);

  const trendRows = trendGrain === "weekly" ? scopedTrend.data?.weekly_trend || [] : scopedTrend.data?.daily_trend || [];

  return (
    <div className="space-y-4">
      {/* Top Row: Leaderboard + Selected DC Trend */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <ErrorBoundary name="Source DC Leaderboard">
          <div className="relative xl:col-span-5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
            <LoadingOverlay active={summaryLoading} message="Loading Source DCs..." />
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div>
                <h2 className="text-[13px] font-bold text-[var(--ink-primary)]">
                  Source DC Leaderboard ({eiMetric === "rev_ei" ? "Rev EI" : "Fwd EI"})
                </h2>
                <p className="text-[11px] text-[var(--ink-muted)]">Click any bar to inspect child Dexters &amp; trend →</p>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[10.5px] font-semibold">
                  {(["fwd_ei", "rev_ei"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setEiMetric(m)}
                      className={`rounded px-2 py-0.5 cursor-pointer ${
                        eiMetric === m ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs" : "text-[var(--ink-muted)]"
                      }`}
                    >
                      {m === "fwd_ei" ? "Fwd" : "Rev"}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setShowAllDcsInChart((s) => !s)}
                  className="rounded border border-[var(--border-hairline)] px-2 py-1 text-[10.5px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  {showAllDcsInChart ? `Top 12` : `All (${sourceDcs.length})`}
                </button>
              </div>
            </div>
            <HorizontalBarChart
              labels={chartDcs.map((d) => d.source_dc)}
              data={chartDcs.map((d) => (eiMetric === "rev_ei" ? d.rev_task_per_1k : d.fwd_task_per_1k))}
              colors={chartDcs.map((d) => {
                const v = eiMetric === "rev_ei" ? d.rev_task_per_1k : d.fwd_task_per_1k;
                return d.source_dc === activeDC
                  ? CHART_PALETTE.violet
                  : (v ?? 0) > activeThresh
                  ? CHART_PALETTE.rose
                  : CHART_PALETTE.cobalt;
              })}
              label={eiMetric === "rev_ei" ? "Rev EI (/1k)" : "Fwd EI (/1k)"}
              decimals={2}
              xRefLines={[{ value: activeThresh, label: String(activeThresh), color: CHART_PALETTE.rose }]}
              onBarClick={(lbl) => setSelectedDC(lbl)}
            />
          </div>
        </ErrorBoundary>

        <ErrorBoundary name="Selected Source DC EI Trend">
          <div className="relative xl:col-span-7 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
            <LoadingOverlay active={scopedTrend.isLoading || scopedTrend.isFetching} message={`Loading ${activeDC} trend...`} />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                {selectedDC && (
                  <button
                    type="button"
                    onClick={() => setSelectedDC("")}
                    className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] px-2 py-0.5 text-[11px] font-semibold hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <ArrowLeft className="h-3 w-3" /> Back
                  </button>
                )}
                <div className="min-w-0">
                  <h2 className="text-[14px] font-extrabold text-[var(--ink-primary)] truncate">
                    Selected Source DC EI Trend — {activeDC || "None"}
                  </h2>
                  {dcRecord && (
                    <p className="text-[11px] text-[var(--ink-muted)] truncate">
                      {dcRecord.region} · CL: {dcRecord.cl} · AL: {dcRecord.al} · Fwd EI:{" "}
                      <strong>{dcRecord.fwd_task_per_1k?.toFixed(2) ?? "—"}</strong> · Rev EI:{" "}
                      <strong>{dcRecord.rev_task_per_1k?.toFixed(2) ?? "—"}</strong>
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11px] font-semibold">
                  {(["daily", "weekly"] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setTrendGrain(g)}
                      className={`rounded px-2 py-0.5 capitalize cursor-pointer ${
                        trendGrain === g ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs" : "text-[var(--ink-muted)]"
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
                {activeDC && (
                  <button
                    type="button"
                    disabled={exportingXlsx}
                    onClick={() => exportActiveXlsx("source_dc", { source_dc: activeDC })}
                    className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] px-2 py-1 text-[11px] font-semibold hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--emerald)]" /> Export
                  </button>
                )}
              </div>
            </div>

            <div className="h-[245px]">
              <ComboTrendChart
                labels={trendRows.map((r) => ("week_label" in r ? r.week_label : r.report_date))}
                bars={trendRows.map((r) => r.total_tasks)}
                line1={trendRows.map((r) => r.fwd_task_per_1k)}
                line2={trendRows.map((r) => r.rev_task_per_1k)}
                yRefLines={[
                  { value: FWD_EI_THRESHOLD, label: "Fwd 2.49", color: CHART_PALETTE.amber },
                  { value: REV_EI_THRESHOLD, label: "Rev 6.1", color: CHART_PALETTE.rose },
                ]}
              />
            </div>
          </div>
        </ErrorBoundary>
      </div>

      {/* Middle Row: Child Dexters Chart & Comparison Table */}
      <ErrorBoundary name="Child Dexters Under Source DC">
        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[13px] font-bold text-[var(--ink-primary)]">
              Child Dexter Hubs Under {activeDC} ({fmtInt(childDexters.length)})
            </h3>
            <span className="text-[11px] text-[var(--ink-muted)]">Click any Dexter row to inspect raw tickets</span>
          </div>

          <HorizontalBarChart
            labels={rankedChildDexters.map((d) => d.dexter)}
            data={rankedChildDexters.map((d) => (eiMetric === "rev_ei" ? d.rev_task_per_1k : d.fwd_task_per_1k))}
            colors={rankedChildDexters.map((d) => {
              const v = eiMetric === "rev_ei" ? d.rev_task_per_1k : d.fwd_task_per_1k;
              return (v ?? 0) > activeThresh ? CHART_PALETTE.rose : CHART_PALETTE.teal;
            })}
            label={eiMetric === "rev_ei" ? "Rev EI (/1k)" : "Fwd EI (/1k)"}
            decimals={2}
            xRefLines={[{ value: activeThresh, label: String(activeThresh), color: CHART_PALETTE.rose }]}
            onBarClick={(lbl) => openHubDrawer(lbl)}
          />

          <DataTable
            data={childDexters}
            columns={childDexterCols}
            stickyFirstCol
            defaultPageSize={15}
            maxHeightClass="max-h-[340px]"
            onRowClick={(r) => openHubDrawer(r.dexter)}
          />
        </div>
      </ErrorBoundary>

      {/* Bottom Row: Expandable Source DC -> Dexter Master Ledger */}
      <ErrorBoundary name="Expandable Source DC Ledger">
        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[13px] font-bold text-[var(--ink-primary)]">
              Master Source DC → Dexter Expandable Ledger ({fmtInt(ledgerDcs.length)})
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setLedgerSearch(draftLedgerSearch);
                }}
                className="flex items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-[11.5px]"
              >
                <Search className="h-3.5 w-3.5 text-[var(--ink-muted)] mr-1.5" />
                <input
                  type="text"
                  value={draftLedgerSearch}
                  onChange={(e) => setDraftLedgerSearch(e.target.value)}
                  placeholder="Search Source DC / AL (Enter)..."
                  className="w-[175px] bg-transparent focus:outline-none"
                />
                {draftLedgerSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftLedgerSearch("");
                      setLedgerSearch("");
                    }}
                    className="text-[var(--ink-muted)] px-1 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </form>
              <button
                type="button"
                onClick={() => setExpandedDCs({})}
                className="rounded border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] font-semibold hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                Collapse All
              </button>
            </div>
          </div>

          <div className="max-h-[460px] overflow-auto rounded-lg border border-[var(--border-hairline)]">
            <table className="w-full text-left text-[12px] border-collapse">
              <thead className="sticky top-0 z-10 bg-[var(--bg-subtle)]">
                <tr className="border-b border-[var(--border-hairline)] text-[10.5px] font-bold uppercase text-[var(--ink-muted)]">
                  <th className="px-3 py-2">Source DC / Dexter</th>
                  <th className="px-3 py-2">Region / AL / CL</th>
                  <th className="px-3 py-2 text-right">OFD</th>
                  <th className="px-3 py-2 text-right">Fwd Esc</th>
                  <th className="px-3 py-2 text-right">Fwd EI</th>
                  <th className="px-3 py-2 text-right">OFP</th>
                  <th className="px-3 py-2 text-right">Rev Esc</th>
                  <th className="px-3 py-2 text-right">Rev EI</th>
                  <th className="px-3 py-2 text-right">Total Tasks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-soft)]">
                {ledgerDcs.map((dc) => {
                  const isOpen = Boolean(expandedDCs[dc.source_dc]);
                  const dcDexters = dexters.filter((h) => h.source_dc === dc.source_dc);
                  return (
                    <React.Fragment key={dc.source_dc}>
                      <tr
                        onClick={() => setExpandedDCs((p) => ({ ...p, [dc.source_dc]: !isOpen }))}
                        className="hover:bg-[var(--bg-subtle)]/50 cursor-pointer font-semibold"
                      >
                        <td className="px-3 py-2 flex items-center gap-1.5">
                          {isOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedDC(dc.source_dc);
                            }}
                            className="font-bold text-[var(--accent)] hover:underline cursor-pointer"
                          >
                            {dc.source_dc}
                          </button>
                          <span className="text-[10.5px] font-normal text-[var(--ink-muted)]">
                            ({dcDexters.length})
                          </span>
                        </td>
                        <td className="px-3 py-2 text-[11px] text-[var(--ink-muted)]">
                          {dc.region} · {dc.al} · {dc.cl}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num">{fmtInt(dc.ofd)}</td>
                        <td className="px-3 py-2 text-right font-mono-num">{fmtInt(dc.forward_task)}</td>
                        <td className="px-3 py-2 text-right"><EiBadge value={dc.fwd_task_per_1k} threshold={FWD_EI_THRESHOLD} /></td>
                        <td className="px-3 py-2 text-right font-mono-num">{fmtInt(dc.ofp)}</td>
                        <td className="px-3 py-2 text-right font-mono-num">{fmtInt(dc.reverse_task)}</td>
                        <td className="px-3 py-2 text-right"><EiBadge value={dc.rev_task_per_1k} threshold={REV_EI_THRESHOLD} /></td>
                        <td className="px-3 py-2 text-right font-mono-num font-bold">{fmtInt(dc.total_tasks)}</td>
                      </tr>
                      {isOpen &&
                        dcDexters.map((h) => (
                          <tr key={h.dexter} className="bg-[var(--bg-subtle)]/25 hover:bg-[var(--bg-subtle)]/50 text-[11.5px]">
                            <td className="py-1.5 pr-3 pl-9">
                              <button
                                type="button"
                                onClick={() => openHubDrawer(h.dexter)}
                                className="font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                              >
                                {h.dexter}
                              </button>
                            </td>
                            <td className="px-3 py-1.5"><DataStatusBadge status={h.data_status} /></td>
                            <td className="px-3 py-1.5 text-right font-mono-num">{fmtInt(h.ofd)}</td>
                            <td className="px-3 py-1.5 text-right font-mono-num">{fmtInt(h.forward_task)}</td>
                            <td className="px-3 py-1.5 text-right"><EiBadge value={h.fwd_task_per_1k} threshold={FWD_EI_THRESHOLD} /></td>
                            <td className="px-3 py-1.5 text-right font-mono-num">{fmtInt(h.ofp)}</td>
                            <td className="px-3 py-1.5 text-right font-mono-num">{fmtInt(h.reverse_task)}</td>
                            <td className="px-3 py-1.5 text-right"><EiBadge value={h.rev_task_per_1k} threshold={REV_EI_THRESHOLD} /></td>
                            <td className="px-3 py-1.5 text-right font-mono-num font-bold">{fmtInt(h.total_tasks)}</td>
                          </tr>
                        ))}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </ErrorBoundary>
    </div>
  );
}
