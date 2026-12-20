"use client";

import React, { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowLeft, FileSpreadsheet, Search, X } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useScopedTrend } from "@/lib/api/hooks";
import { FWD_EI_THRESHOLD, REV_EI_THRESHOLD, type DexterRow, type SourceDCRow } from "@/lib/contracts/escalation";
import { calcWeightedEI, fmtInt } from "@/lib/aggregation/math";
import { CHART_PALETTE, ComboTrendChart, DonutChart, HorizontalBarChart } from "@/components/charts/Charts";
import { DataTable } from "@/components/data-table/DataTable";
import { DataStatusBadge, EiBadge, LoadingOverlay, TaskMagCell } from "@/components/ui/Badges";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";

export function ALView({ initialAL = "" }: { initialAL?: string }) {
  const {
    filteredModel,
    startDate,
    endDate,
    filters,
    openHubDrawer,
    openPivotModal,
    setFilter,
    exportActiveXlsx,
    exportingXlsx,
  } = useWorkspace();

  const als = useMemo(() => filteredModel?.by_al || [], [filteredModel?.by_al]);
  const [selectedAL, setSelectedAL] = useState<string>(initialAL);
  const [draftRailSearch, setDraftRailSearch] = useState("");
  const [railSearch, setRailSearch] = useState("");
  const [railSort, setRailSort] = useState<"fwd_ei" | "tasks" | "name">("fwd_ei");
  const [trendGrain, setTrendGrain] = useState<"daily" | "weekly">("daily");

  const activeAL = useMemo(() => {
    if (selectedAL && als.some((a) => a.al === selectedAL)) return selectedAL;
    if (filters.al && als.some((a) => a.al === filters.al)) return filters.al;
    return als[0]?.al || "";
  }, [selectedAL, filters.al, als]);

  const alRecord = useMemo(() => als.find((a) => a.al === activeAL), [als, activeAL]);

  const filteredRailALs = useMemo(() => {
    const q = railSearch.trim().toLowerCase();
    const list = q ? als.filter((a) => a.al.toLowerCase().includes(q) || a.cl.toLowerCase().includes(q)) : als;
    return [...list].sort((a, b) => {
      if (railSort === "tasks") return b.total_tasks - a.total_tasks;
      if (railSort === "name") return a.al.localeCompare(b.al);
      return (b.fwd_task_per_1k ?? 0) - (a.fwd_task_per_1k ?? 0);
    });
  }, [als, railSearch, railSort]);

  const childSourceDcs = useMemo(
    () => (filteredModel?.by_source_dc || []).filter((dc) => !activeAL || dc.al === activeAL),
    [filteredModel?.by_source_dc, activeAL]
  );

  const childDexters = useMemo(
    () => (filteredModel?.by_dexter || []).filter((h) => !activeAL || h.al === activeAL),
    [filteredModel?.by_dexter, activeAL]
  );

  const scopedTrend = useScopedTrend(
    {
      start_date: startDate,
      end_date: endDate,
      al: activeAL || undefined,
      region: filters.region || undefined,
      cl: filters.cl || undefined,
    },
    Boolean(activeAL && startDate && endDate)
  );

  const maxDcTasks = useMemo(() => Math.max(1, ...childSourceDcs.map((d) => d.total_tasks)), [childSourceDcs]);
  const maxDexTasks = useMemo(() => Math.max(1, ...childDexters.map((d) => d.total_tasks)), [childDexters]);

  const dcColumns = useMemo<ColumnDef<SourceDCRow, unknown>[]>(
    () => [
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
            className="font-bold text-[var(--accent)] hover:underline cursor-pointer"
          >
            {String(getValue())}
          </button>
        ),
      },
      { accessorKey: "region", header: "Region" },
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
            max={maxDcTasks}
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
              openPivotModal({ dimension: "source_dc", entity: row.original.source_dc });
            }}
            className="max-w-[180px] truncate text-left text-[11px] hover:text-[var(--accent)] hover:underline cursor-pointer"
          >
            {row.original.top_category_3 || "—"}
          </button>
        ),
      },
    ],
    [maxDcTasks, openPivotModal, setFilter]
  );

  const dexterColumns = useMemo<ColumnDef<DexterRow, unknown>[]>(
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
      { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: { numeric: true }, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
      { accessorKey: "ofp", header: () => <span className="block text-right">OFP</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: { numeric: true }, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
      {
        accessorKey: "total_tasks",
        header: () => <span className="block text-right">Tasks</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => <TaskMagCell value={getValue() as number} max={maxDexTasks} />,
      },
      { accessorKey: "data_status", header: "Status", cell: ({ getValue }) => <DataStatusBadge status={String(getValue() || "OK")} /> },
    ],
    [maxDexTasks, openHubDrawer]
  );

  const trendRows = trendGrain === "weekly" ? scopedTrend.data?.weekly_trend || [] : scopedTrend.data?.daily_trend || [];
  const topCats = (scopedTrend.data?.by_category_3 || []).slice(0, 6);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* Left Rail: Area Leads */}
      <ErrorBoundary name="AL Roster Rail">
        <div className="lg:col-span-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 space-y-2.5 lg:sticky lg:top-16">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[12.5px] font-bold text-[var(--ink-primary)]">
              Area Leads ({fmtInt(filteredRailALs.length)})
            </h2>
            <select
              value={railSort}
              onChange={(e) => setRailSort(e.target.value as typeof railSort)}
              className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10.5px] font-semibold"
            >
              <option value="fwd_ei">Sort: Fwd EI</option>
              <option value="tasks">Sort: Tasks</option>
              <option value="name">Sort: Name</option>
            </select>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setRailSearch(draftRailSearch);
            }}
            className="flex items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 px-2 py-1 text-[11px]"
          >
            <Search className="h-3 w-3 text-[var(--ink-muted)] mr-1.5 shrink-0" />
            <input
              type="text"
              value={draftRailSearch}
              onChange={(e) => setDraftRailSearch(e.target.value)}
              placeholder="Search AL / CL (Enter)..."
              className="w-full bg-transparent focus:outline-none"
            />
            {draftRailSearch && (
              <button
                type="button"
                onClick={() => {
                  setDraftRailSearch("");
                  setRailSearch("");
                }}
                className="text-[var(--ink-muted)] px-1 cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </form>

          <div className="max-h-[580px] overflow-y-auto divide-y divide-[var(--border-soft)] pr-1">
            {filteredRailALs.map((al) => {
              const active = al.al === activeAL;
              return (
                <button
                  key={al.al}
                  type="button"
                  onClick={() => setSelectedAL(al.al)}
                  className={`w-full text-left px-2.5 py-2 rounded transition-colors cursor-pointer ${
                    active ? "bg-[var(--accent-soft)] border border-[var(--accent-border)]" : "hover:bg-[var(--bg-subtle)]/60 border border-transparent"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[12px] font-bold truncate ${active ? "text-[var(--accent)]" : "text-[var(--ink-primary)]"}`}>
                      {al.al}
                    </span>
                    <EiBadge value={al.fwd_task_per_1k} threshold={FWD_EI_THRESHOLD} />
                  </div>
                  <div className="mt-0.5 flex items-center justify-between text-[10.5px] text-[var(--ink-muted)]">
                    <span className="truncate">CL: {al.cl}</span>
                    <span className="font-mono-num shrink-0">
                      {al.source_dc_count} DCs · {fmtInt(al.total_tasks)} tsk
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </ErrorBoundary>

      {/* Right Stage: Selected AL Deep Dive */}
      <div className="lg:col-span-9 space-y-4">
        <ErrorBoundary name="AL Scorecard">
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {selectedAL && (
                  <button
                    type="button"
                    onClick={() => setSelectedAL("")}
                    className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] px-2 py-1 text-[11px] font-semibold hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <ArrowLeft className="h-3 w-3" /> Reset
                  </button>
                )}
                <div>
                  <h2 className="text-[15px] font-extrabold text-[var(--ink-primary)]">
                    {activeAL || "Select an Area Lead"}
                  </h2>
                  {alRecord && (
                    <p className="text-[11px] text-[var(--ink-muted)]">
                      CL: {alRecord.cl} · Regions: {alRecord.regions.join(", ") || "—"} · {alRecord.source_dc_count} Source DCs · {alRecord.dexter_count} Dexters
                    </p>
                  )}
                </div>
              </div>
              {activeAL && (
                <button
                  type="button"
                  disabled={exportingXlsx}
                  onClick={() => exportActiveXlsx("al", { al: activeAL })}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--emerald)]" />
                  Export AL XLSX
                </button>
              )}
            </div>

            {alRecord && (
              <div className="grid grid-cols-2 sm:grid-cols-5 rounded-lg border border-[var(--border-hairline)] overflow-hidden">
                <div className="border-r border-b sm:border-b-0 border-[var(--border-soft)] p-2.5">
                  <div className="text-[10px] font-semibold text-[var(--ink-muted)]">Fwd EI (/1k)</div>
                  <div className="mt-1"><EiBadge value={calcWeightedEI(alRecord.forward_task, alRecord.ofd)} threshold={FWD_EI_THRESHOLD} /></div>
                  <div className="mt-0.5 font-mono-num text-[10px] text-[var(--ink-muted)]">{fmtInt(alRecord.forward_task)} / {fmtInt(alRecord.ofd)}</div>
                </div>
                <div className="sm:border-r border-b sm:border-b-0 border-[var(--border-soft)] p-2.5">
                  <div className="text-[10px] font-semibold text-[var(--ink-muted)]">Rev EI (/1k)</div>
                  <div className="mt-1"><EiBadge value={calcWeightedEI(alRecord.reverse_task, alRecord.ofp)} threshold={REV_EI_THRESHOLD} /></div>
                  <div className="mt-0.5 font-mono-num text-[10px] text-[var(--ink-muted)]">{fmtInt(alRecord.reverse_task)} / {fmtInt(alRecord.ofp)}</div>
                </div>
                <div className="border-r border-[var(--border-soft)] p-2.5">
                  <div className="text-[10px] font-semibold text-[var(--ink-muted)]">Total Tasks</div>
                  <div className="mt-1 font-mono-num text-[16px] font-bold">{fmtInt(alRecord.total_tasks)}</div>
                </div>
                <div className="border-r border-[var(--border-soft)] p-2.5">
                  <div className="text-[10px] font-semibold text-[var(--ink-muted)]">Source DCs</div>
                  <div className="mt-1 font-mono-num text-[16px] font-bold">{fmtInt(childSourceDcs.length)}</div>
                </div>
                <div className="p-2.5">
                  <div className="text-[10px] font-semibold text-[var(--ink-muted)]">Dexter Hubs</div>
                  <div className="mt-1 font-mono-num text-[16px] font-bold">{fmtInt(childDexters.length)}</div>
                </div>
              </div>
            )}
          </div>
        </ErrorBoundary>

        {/* Trend + Cat3 Donut */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <ErrorBoundary name="AL Scoped Trend">
            <div className="relative xl:col-span-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <LoadingOverlay active={scopedTrend.isLoading || scopedTrend.isFetching} message={`Loading ${activeAL} trend...`} />
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 className="text-[13px] font-bold text-[var(--ink-primary)]">
                  Selected AL EI Trend — {activeAL}
                </h3>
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
              </div>
              <div className="h-[235px]">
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

          <ErrorBoundary name="AL Cat3 Donut">
            <div className="relative xl:col-span-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <LoadingOverlay active={scopedTrend.isLoading || scopedTrend.isFetching} message="Loading mix..." />
              <h3 className="text-[13px] font-bold text-[var(--ink-primary)] mb-2">AL Category 3 Split</h3>
              <div className="h-[235px]">
                <DonutChart
                  labels={topCats.map((c) => c.category_3)}
                  data={topCats.map((c) => c.task_count)}
                  centerText={fmtInt(topCats.reduce((a, b) => a + b.task_count, 0))}
                  emptyText="No Category 3 breakdown"
                />
              </div>
            </div>
          </ErrorBoundary>
        </div>

        {/* Source DCs under AL Chart + Comparison Table */}
        <ErrorBoundary name="Source DCs Under AL">
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
            <h3 className="text-[13px] font-bold text-[var(--ink-primary)]">
              All Source DCs Under {activeAL} ({fmtInt(childSourceDcs.length)})
            </h3>
            <HorizontalBarChart
              labels={childSourceDcs.map((d) => d.source_dc)}
              data={childSourceDcs.map((d) => d.fwd_task_per_1k)}
              colors={childSourceDcs.map((d) => ((d.fwd_task_per_1k ?? 0) > FWD_EI_THRESHOLD ? CHART_PALETTE.rose : CHART_PALETTE.cobalt))}
              label="Fwd EI (/1k)"
              decimals={2}
              xRefLines={[{ value: FWD_EI_THRESHOLD, label: "2.49", color: CHART_PALETTE.rose }]}
              onBarClick={(lbl) => setFilter("source_dc", lbl)}
            />
            <DataTable data={childSourceDcs} columns={dcColumns} stickyFirstCol defaultPageSize={15} maxHeightClass="max-h-[340px]" />
          </div>
        </ErrorBoundary>

        {/* Dexters under AL */}
        <ErrorBoundary name="Dexters Under AL">
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-2.5">
            <h3 className="text-[13px] font-bold text-[var(--ink-primary)]">
              All Dexter Hubs Under {activeAL} ({fmtInt(childDexters.length)})
            </h3>
            <DataTable
              data={childDexters}
              columns={dexterColumns}
              stickyFirstCol
              defaultPageSize={15}
              maxHeightClass="max-h-[340px]"
              onRowClick={(r) => openHubDrawer(r.dexter)}
            />
          </div>
        </ErrorBoundary>
      </div>
    </div>
  );
}
