"use client";

import React, { useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowLeft, FileSpreadsheet, Search, X } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useScopedTrend } from "@/lib/api/hooks";
import {
  FWD_EI_THRESHOLD,
  REV_EI_THRESHOLD,
  type ALRow,
  type DexterRow,
  type SourceDCRow,
} from "@/lib/contracts/escalation";
import { calcWeightedEI, fmtInt } from "@/lib/aggregation/math";
import { CHART_PALETTE, ComboTrendChart, DonutChart, HorizontalBarChart } from "@/components/charts/Charts";
import { DataTable } from "@/components/data-table/DataTable";
import { DataStatusBadge, EiBadge, LoadingOverlay, TaskMagCell } from "@/components/ui/Badges";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";

export function ALView({ initialAL = "", lockedScope }: { initialAL?: string; lockedScope?: "al" | "cl" }) {
  const searchParams = useSearchParams();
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

  const paramScope = searchParams.get("scope") === "cl" ? "cl" : undefined;
  const paramCl = searchParams.get("cl") || "";
  const paramAl = searchParams.get("al") || "";

  const als = useMemo(() => filteredModel?.by_al || [], [filteredModel?.by_al]);
  const cls = useMemo(() => filteredModel?.by_cl || [], [filteredModel?.by_cl]);

  const [scopeMode, setScopeMode] = useState<"al" | "cl">(lockedScope || paramScope || "al");
  const effectiveScope = lockedScope || scopeMode;
  const [selectedEntity, setSelectedEntity] = useState<string>(
    effectiveScope === "cl" ? (initialAL || paramCl) : (initialAL || paramAl)
  );
  const [draftRailSearch, setDraftRailSearch] = useState("");
  const [railSearch, setRailSearch] = useState("");
  const [railSort, setRailSort] = useState<"worst_sla" | "fwd_ei" | "rev_ei" | "tasks" | "name">("worst_sla");
  const [trendGrain, setTrendGrain] = useState<"daily" | "weekly">("daily");
  const [chartMetric, setChartMetric] = useState<"fwd_ei" | "rev_ei">("fwd_ei");

  const activeEntity = useMemo(() => {
    if (scopeMode === "cl") {
      if (selectedEntity && cls.some((c) => c.cl === selectedEntity)) return selectedEntity;
      if (filters.cl && cls.some((c) => c.cl === filters.cl)) return filters.cl;
      return cls[0]?.cl || "";
    }
    if (selectedEntity && als.some((a) => a.al === selectedEntity)) return selectedEntity;
    if (filters.al && als.some((a) => a.al === filters.al)) return filters.al;
    return als[0]?.al || "";
  }, [scopeMode, selectedEntity, cls, als, filters.cl, filters.al]);

  const activeRecord = useMemo(() => {
    if (scopeMode === "cl") return cls.find((c) => c.cl === activeEntity);
    return als.find((a) => a.al === activeEntity);
  }, [scopeMode, cls, als, activeEntity]);

  const railItems = useMemo(() => {
    const q = railSearch.trim().toLowerCase();
    const rawList =
      scopeMode === "cl"
        ? cls.map((c) => ({
            name: c.cl,
            subtitle: `${c.al_count} ALs · ${c.regions.join(", ") || "—"}`,
            source_dc_count: c.source_dc_count ?? 0,
            dexter_count: c.dexter_count ?? 0,
            fwdEI: c.fwd_task_per_1k,
            revEI: c.rev_task_per_1k,
            total_tasks: c.total_tasks,
          }))
        : als.map((a) => ({
            name: a.al,
            subtitle: `CL: ${a.cl}`,
            source_dc_count: a.source_dc_count ?? 0,
            dexter_count: a.dexter_count ?? 0,
            fwdEI: a.fwd_task_per_1k,
            revEI: a.rev_task_per_1k,
            total_tasks: a.total_tasks,
          }));

    const filtered = q
      ? rawList.filter((i) => i.name.toLowerCase().includes(q) || i.subtitle.toLowerCase().includes(q))
      : rawList;

    return [...filtered].sort((a, b) => {
      if (railSort === "tasks") return b.total_tasks - a.total_tasks;
      if (railSort === "name") return a.name.localeCompare(b.name);
      if (railSort === "fwd_ei") return (b.fwdEI ?? 0) - (a.fwdEI ?? 0);
      if (railSort === "rev_ei") return (b.revEI ?? 0) - (a.revEI ?? 0);
      const aRatio = Math.max((a.fwdEI ?? 0) / FWD_EI_THRESHOLD, (a.revEI ?? 0) / REV_EI_THRESHOLD);
      const bRatio = Math.max((b.fwdEI ?? 0) / FWD_EI_THRESHOLD, (b.revEI ?? 0) / REV_EI_THRESHOLD);
      return bRatio - aRatio;
    });
  }, [scopeMode, cls, als, railSearch, railSort]);

  const childALs = useMemo(
    () => (scopeMode === "cl" ? als.filter((a) => !activeEntity || a.cl === activeEntity) : []),
    [scopeMode, als, activeEntity]
  );

  const childSourceDcs = useMemo(
    () =>
      (filteredModel?.by_source_dc || []).filter((dc) =>
        !activeEntity ? true : scopeMode === "cl" ? dc.cl === activeEntity : dc.al === activeEntity
      ),
    [filteredModel?.by_source_dc, scopeMode, activeEntity]
  );

  const childDexters = useMemo(
    () =>
      (filteredModel?.by_dexter || []).filter((h) =>
        !activeEntity ? true : scopeMode === "cl" ? h.cl === activeEntity : h.al === activeEntity
      ),
    [filteredModel?.by_dexter, scopeMode, activeEntity]
  );

  const scopedTrend = useScopedTrend(
    {
      start_date: startDate,
      end_date: endDate,
      al: scopeMode === "al" && activeEntity ? activeEntity : undefined,
      cl: scopeMode === "cl" && activeEntity ? activeEntity : filters.cl || undefined,
      region: filters.region || undefined,
    },
    Boolean(activeEntity && startDate && endDate)
  );

  const maxAlTasks = useMemo(() => Math.max(1, ...childALs.map((a) => a.total_tasks)), [childALs]);
  const maxDcTasks = useMemo(() => Math.max(1, ...childSourceDcs.map((d) => d.total_tasks)), [childSourceDcs]);
  const maxDexTasks = useMemo(() => Math.max(1, ...childDexters.map((d) => d.total_tasks)), [childDexters]);

  const alColumns = useMemo<ColumnDef<ALRow, unknown>[]>(
    () => [
      {
        accessorKey: "al",
        header: "Area Lead (AL)",
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() => {
              setScopeMode("al");
              setSelectedEntity(row.original.al);
            }}
            className="font-bold text-[var(--accent)] hover:underline cursor-pointer"
          >
            {row.original.al}
          </button>
        ),
      },
      { accessorKey: "source_dc_count", header: () => <span className="block text-right">Source DCs</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "dexter_count", header: () => <span className="block text-right">Dexters</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: { numeric: true }, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
      { accessorKey: "ofp", header: () => <span className="block text-right">OFP</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: { numeric: true }, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
      {
        accessorKey: "total_tasks",
        header: () => <span className="block text-right">Tasks</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => <TaskMagCell value={getValue() as number} max={maxAlTasks} />,
      },
    ],
    [maxAlTasks]
  );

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
      ...(scopeMode === "cl" ? [{ accessorKey: "al", header: "AL" } as ColumnDef<SourceDCRow, unknown>] : []),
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
    [maxDcTasks, openPivotModal, scopeMode, setFilter]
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
      ...(scopeMode === "cl" ? [{ accessorKey: "al", header: "AL" } as ColumnDef<DexterRow, unknown>] : []),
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
        cell: ({ getValue }) => <TaskMagCell value={getValue() as number} max={maxDexTasks} />,
      },
      { accessorKey: "data_status", header: "Status", cell: ({ getValue }) => <DataStatusBadge status={String(getValue() || "OK")} /> },
    ],
    [maxDexTasks, openHubDrawer, scopeMode]
  );

  const trendRows = trendGrain === "weekly" ? scopedTrend.data?.weekly_trend || [] : scopedTrend.data?.daily_trend || [];
  const topCats = (scopedTrend.data?.by_category_3 || []).slice(0, 6);

  const dcChartRows = useMemo(() => {
    return [...childSourceDcs].sort((a, b) =>
      chartMetric === "rev_ei"
        ? (b.rev_task_per_1k ?? 0) - (a.rev_task_per_1k ?? 0)
        : (b.fwd_task_per_1k ?? 0) - (a.fwd_task_per_1k ?? 0)
    );
  }, [childSourceDcs, chartMetric]);

  const topDexChartRows = useMemo(() => {
    return [...childDexters]
      .sort((a, b) =>
        chartMetric === "rev_ei"
          ? (b.rev_task_per_1k ?? 0) - (a.rev_task_per_1k ?? 0)
          : (b.fwd_task_per_1k ?? 0) - (a.fwd_task_per_1k ?? 0)
      )
      .slice(0, 14);
  }, [childDexters, chartMetric]);

  const activeThreshold = chartMetric === "rev_ei" ? REV_EI_THRESHOLD : FWD_EI_THRESHOLD;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* Left Rail: CL or AL Roster */}
      <ErrorBoundary name="CL / AL Roster Rail">
        <div className="lg:col-span-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3 space-y-2.5 lg:sticky lg:top-16">
          {/* Scope Mode Switcher: AL | CL (hidden when dedicated /cl or /al route locks scope) */}
          {!lockedScope ? (
            <div className="grid grid-cols-2 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11px] font-bold">
              {(["al", "cl"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setScopeMode(m);
                    setSelectedEntity("");
                  }}
                  className={`rounded py-1 uppercase cursor-pointer ${
                    scopeMode === m ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs" : "text-[var(--ink-muted)]"
                  }`}
                >
                  {m === "al" ? `Area Leads (${als.length})` : `Cluster Leads (${cls.length})`}
                </button>
              ))}
            </div>
          ) : (
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--accent)]">
              {lockedScope === "cl" ? `Cluster Leads (${cls.length})` : `Area Leads (${als.length})`}
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
              Showing {fmtInt(railItems.length)} {scopeMode.toUpperCase()}s
            </span>
            <select
              value={railSort}
              onChange={(e) => setRailSort(e.target.value as typeof railSort)}
              className="rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10.5px] font-semibold"
            >
              <option value="worst_sla">Sort: Worst SLA</option>
              <option value="fwd_ei">Sort: Fwd EI</option>
              <option value="rev_ei">Sort: Rev EI</option>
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
              placeholder={`Search ${scopeMode.toUpperCase()} (Enter)...`}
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
            {railItems.map((item) => {
              const active = item.name === activeEntity;
              return (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => setSelectedEntity(item.name)}
                  className={`w-full text-left px-2.5 py-2 rounded transition-colors cursor-pointer ${
                    active ? "bg-[var(--accent-soft)] border border-[var(--accent-border)]" : "hover:bg-[var(--bg-subtle)]/60 border border-transparent"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-[12px] font-bold truncate ${active ? "text-[var(--accent)]" : "text-[var(--ink-primary)]"}`}>
                      {item.name}
                    </span>
                    <span className="font-mono-num text-[10px] text-[var(--ink-muted)] shrink-0">
                      {fmtInt(item.total_tasks)} tsk
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-1 text-[10px]">
                    <span className="text-[var(--ink-muted)] truncate">{item.subtitle}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <EiBadge value={item.fwdEI} threshold={FWD_EI_THRESHOLD} />
                      <EiBadge value={item.revEI} threshold={REV_EI_THRESHOLD} />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </ErrorBoundary>

      {/* Right Stage: Selected CL or AL Deep Dive + All Source DCs + All Dexters */}
      <div className="lg:col-span-9 space-y-4">
        <ErrorBoundary name="CL / AL Scorecard">
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {selectedEntity && (
                  <button
                    type="button"
                    onClick={() => setSelectedEntity("")}
                    className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] px-2 py-1 text-[11px] font-semibold hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <ArrowLeft className="h-3 w-3" /> Reset
                  </button>
                )}
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[var(--accent)]">
                      {scopeMode.toUpperCase()}
                    </span>
                    <h2 className="text-[15px] font-extrabold text-[var(--ink-primary)]">
                      {activeEntity || `Select a ${scopeMode.toUpperCase()}`}
                    </h2>
                  </div>
                  {activeRecord && (
                    <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                      {"cl" in activeRecord && scopeMode === "al" ? `CL: ${activeRecord.cl} · ` : `${childALs.length} ALs · `}
                      Regions: {activeRecord.regions.join(", ") || "—"} · {fmtInt(childSourceDcs.length)} Source DCs ·{" "}
                      {fmtInt(childDexters.length)} Dexters
                    </p>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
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

                {activeEntity && (
                  <button
                    type="button"
                    disabled={exportingXlsx}
                    onClick={() =>
                      exportActiveXlsx(scopeMode === "cl" ? "overview" : "al", scopeMode === "cl" ? { cl: activeEntity } : { al: activeEntity })
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--emerald)]" />
                    Export {scopeMode.toUpperCase()} XLSX
                  </button>
                )}
              </div>
            </div>

            {activeRecord && (
              <div className="grid grid-cols-2 sm:grid-cols-5 rounded-lg border border-[var(--border-hairline)] overflow-hidden">
                <div className="border-r border-b sm:border-b-0 border-[var(--border-soft)] p-2.5">
                  <div className="text-[10px] font-semibold text-[var(--ink-muted)]">Fwd EI (/1k)</div>
                  <div className="mt-1"><EiBadge value={calcWeightedEI(activeRecord.forward_task, activeRecord.ofd)} threshold={FWD_EI_THRESHOLD} /></div>
                  <div className="mt-0.5 font-mono-num text-[10px] text-[var(--ink-muted)]">{fmtInt(activeRecord.forward_task)} / {fmtInt(activeRecord.ofd)}</div>
                </div>
                <div className="sm:border-r border-b sm:border-b-0 border-[var(--border-soft)] p-2.5">
                  <div className="text-[10px] font-semibold text-[var(--ink-muted)]">Rev EI (/1k)</div>
                  <div className="mt-1"><EiBadge value={calcWeightedEI(activeRecord.reverse_task, activeRecord.ofp)} threshold={REV_EI_THRESHOLD} /></div>
                  <div className="mt-0.5 font-mono-num text-[10px] text-[var(--ink-muted)]">{fmtInt(activeRecord.reverse_task)} / {fmtInt(activeRecord.ofp)}</div>
                </div>
                <div className="border-r border-[var(--border-soft)] p-2.5">
                  <div className="text-[10px] font-semibold text-[var(--ink-muted)]">Total Tasks</div>
                  <div className="mt-1 font-mono-num text-[16px] font-bold">{fmtInt(activeRecord.total_tasks)}</div>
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
          <ErrorBoundary name="CL / AL Scoped Trend">
            <div className="relative xl:col-span-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <LoadingOverlay active={scopedTrend.isLoading || scopedTrend.isFetching} message={`Loading ${activeEntity} trend...`} />
              <div className="flex items-center justify-between gap-2 mb-2">
                <h3 className="text-[13px] font-bold text-[var(--ink-primary)]">
                  Selected {scopeMode.toUpperCase()} EI Trend — {activeEntity}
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

          <ErrorBoundary name="CL / AL Cat3 Donut">
            <div className="relative xl:col-span-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
              <LoadingOverlay active={scopedTrend.isLoading || scopedTrend.isFetching} message="Loading mix..." />
              <h3 className="text-[13px] font-bold text-[var(--ink-primary)] mb-2">
                {scopeMode.toUpperCase()} Category 3 Split
              </h3>
              <div className="h-[245px]">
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

        {/* If CL Mode: Child ALs table */}
        {scopeMode === "cl" && (
          <ErrorBoundary name="ALs Under CL">
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-2.5">
              <h3 className="text-[13px] font-bold text-[var(--ink-primary)]">
                Area Leads Under CL {activeEntity} ({fmtInt(childALs.length)})
              </h3>
              <DataTable data={childALs} columns={alColumns} stickyFirstCol defaultPageSize={15} maxHeightClass="max-h-[300px]" />
            </div>
          </ErrorBoundary>
        )}

        {/* All Source DCs under CL / AL */}
        <ErrorBoundary name="Source DCs Under CL/AL">
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
            <h3 className="text-[13px] font-bold text-[var(--ink-primary)]">
              All Source DCs Under {activeEntity} — {chartMetric === "rev_ei" ? "Reverse EI (/1k)" : "Forward EI (/1k)"} ({fmtInt(childSourceDcs.length)})
            </h3>
            <HorizontalBarChart
              labels={dcChartRows.map((d) => d.source_dc)}
              data={dcChartRows.map((d) => (chartMetric === "rev_ei" ? d.rev_task_per_1k : d.fwd_task_per_1k))}
              colors={dcChartRows.map((d) => {
                const v = chartMetric === "rev_ei" ? d.rev_task_per_1k : d.fwd_task_per_1k;
                return (v ?? 0) > activeThreshold ? CHART_PALETTE.rose : CHART_PALETTE.cobalt;
              })}
              label={chartMetric === "rev_ei" ? "Rev EI (/1k)" : "Fwd EI (/1k)"}
              decimals={2}
              xRefLines={[{ value: activeThreshold, label: String(activeThreshold), color: CHART_PALETTE.rose }]}
              onBarClick={(lbl) => setFilter("source_dc", lbl)}
            />
            <DataTable data={childSourceDcs} columns={dcColumns} stickyFirstCol defaultPageSize={15} maxHeightClass="max-h-[360px]" />
          </div>
        </ErrorBoundary>

        {/* All Dexter Hubs under CL / AL */}
        <ErrorBoundary name="Dexters Under CL/AL">
          <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
            <h3 className="text-[13px] font-bold text-[var(--ink-primary)]">
              All Dexter Hubs Under {activeEntity} — Top {topDexChartRows.length} by{" "}
              {chartMetric === "rev_ei" ? "Reverse EI (/1k)" : "Forward EI (/1k)"} ({fmtInt(childDexters.length)} total)
            </h3>
            <HorizontalBarChart
              labels={topDexChartRows.map((d) => d.dexter)}
              data={topDexChartRows.map((d) => (chartMetric === "rev_ei" ? d.rev_task_per_1k : d.fwd_task_per_1k))}
              colors={topDexChartRows.map((d) => {
                const v = chartMetric === "rev_ei" ? d.rev_task_per_1k : d.fwd_task_per_1k;
                return (v ?? 0) > activeThreshold ? CHART_PALETTE.rose : CHART_PALETTE.teal;
              })}
              label={chartMetric === "rev_ei" ? "Rev EI (/1k)" : "Fwd EI (/1k)"}
              decimals={2}
              xRefLines={[{ value: activeThreshold, label: String(activeThreshold), color: CHART_PALETTE.rose }]}
              onBarClick={(lbl) => openHubDrawer(lbl)}
            />
            <DataTable
              data={childDexters}
              columns={dexterColumns}
              stickyFirstCol
              defaultPageSize={15}
              maxHeightClass="max-h-[380px]"
              onRowClick={(r) => openHubDrawer(r.dexter)}
            />
          </div>
        </ErrorBoundary>
      </div>
    </div>
  );
}
