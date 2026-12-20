"use client";

import React, { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { ChevronDown, ChevronRight } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import {
  FWD_EI_THRESHOLD,
  REV_EI_THRESHOLD,
  type ALRow,
  type SourceDCRow,
} from "@/lib/contracts/escalation";
import { calcWeightedEI, fmtEI, fmtInt } from "@/lib/aggregation/math";
import { CHART_PALETTE, GroupedBarChart, HorizontalBarChart } from "@/components/charts/Charts";
import { DataTable } from "@/components/data-table/DataTable";
import { EiBadge, LoadingOverlay, TaskMagCell } from "@/components/ui/Badges";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";

export function HierarchyView() {
  const { filteredModel, summaryLoading, setFilter, openPivotModal } = useWorkspace();

  const [selectedCL, setSelectedCL] = useState<string>("");
  const [compTab, setCompTab] = useState<"al" | "source_dc">("al");
  const [expandedRegions, setExpandedRegions] = useState<Record<string, boolean>>({});
  const [expandedCLs, setExpandedCLs] = useState<Record<string, boolean>>({});

  const regions = useMemo(() => filteredModel?.by_region || [], [filteredModel?.by_region]);
  const cls = useMemo(() => filteredModel?.by_cl || [], [filteredModel?.by_cl]);
  const als = useMemo(() => filteredModel?.by_al || [], [filteredModel?.by_al]);
  const sourceDcs = useMemo(() => filteredModel?.by_source_dc || [], [filteredModel?.by_source_dc]);
  const dexters = useMemo(() => filteredModel?.by_dexter || [], [filteredModel?.by_dexter]);

  const activeCL = useMemo(() => {
    if (selectedCL && cls.some((c) => c.cl === selectedCL)) return selectedCL;
    return cls[0]?.cl || "";
  }, [selectedCL, cls]);

  const alsUnderSelectedCL = useMemo(
    () => als.filter((a) => !activeCL || a.cl === activeCL).sort((a, b) => (b.fwd_task_per_1k ?? 0) - (a.fwd_task_per_1k ?? 0)),
    [als, activeCL]
  );

  const maxAlTasks = useMemo(() => Math.max(1, ...als.map((a) => a.total_tasks)), [als]);
  const maxDcTasks = useMemo(() => Math.max(1, ...sourceDcs.map((s) => s.total_tasks)), [sourceDcs]);

  const alColumns = useMemo<ColumnDef<ALRow, unknown>[]>(
    () => [
      {
        accessorKey: "al",
        header: "Area Lead (AL)",
        cell: ({ row }) => (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setFilter("al", row.original.al);
            }}
            className="font-bold text-[var(--accent)] hover:underline cursor-pointer text-left"
          >
            {row.original.al}
          </button>
        ),
      },
      { accessorKey: "cl", header: "CL" },
      {
        id: "regions",
        header: "Regions",
        accessorFn: (r) => r.regions.join(", "),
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
            max={maxAlTasks}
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
              openPivotModal({ dimension: "al", entity: row.original.al });
            }}
            className="max-w-[200px] truncate text-left text-[11px] hover:text-[var(--accent)] hover:underline cursor-pointer"
          >
            {row.original.top_category_3 ? `${row.original.top_category_3} (${fmtInt(row.original.top_category_count)})` : "—"}
          </button>
        ),
      },
    ],
    [maxAlTasks, openPivotModal, setFilter]
  );

  const dcColumns = useMemo<ColumnDef<SourceDCRow, unknown>[]>(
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
            className="max-w-[200px] truncate text-left text-[11px] hover:text-[var(--accent)] hover:underline cursor-pointer"
          >
            {row.original.top_category_3 ? `${row.original.top_category_3} (${fmtInt(row.original.top_category_count)})` : "—"}
          </button>
        ),
      },
    ],
    [maxDcTasks, openPivotModal, setFilter]
  );

  // Region -> CL -> AL tree derived directly from filtered Dexter/Region rows
  const treeRegions = useMemo(() => {
    return regions.map((r) => {
      const regionDex = dexters.filter((d) => d.region === r.region);
      const clMap = new Map<string, typeof regionDex>();
      for (const d of regionDex) {
        if (!clMap.has(d.cl)) clMap.set(d.cl, []);
        clMap.get(d.cl)!.push(d);
      }
      const clNodes = Array.from(clMap.entries()).map(([clName, clRows]) => {
        const alMap = new Map<string, typeof regionDex>();
        for (const d of clRows) {
          if (!alMap.has(d.al)) alMap.set(d.al, []);
          alMap.get(d.al)!.push(d);
        }
        const alNodes = Array.from(alMap.entries())
          .map(([alName, alRows]) => {
            const ofd = alRows.reduce((a, b) => a + b.ofd, 0);
            const fwd = alRows.reduce((a, b) => a + b.forward_task, 0);
            const ofp = alRows.reduce((a, b) => a + b.ofp, 0);
            const rev = alRows.reduce((a, b) => a + b.reverse_task, 0);
            return {
              al: alName,
              dexters: alRows.length,
              ofd,
              fwd,
              fwdEI: calcWeightedEI(fwd, ofd),
              ofp,
              rev,
              revEI: calcWeightedEI(rev, ofp),
              tasks: fwd + rev,
            };
          })
          .sort((a, b) => (b.fwdEI ?? 0) - (a.fwdEI ?? 0));

        const ofd = clRows.reduce((a, b) => a + b.ofd, 0);
        const fwd = clRows.reduce((a, b) => a + b.forward_task, 0);
        const ofp = clRows.reduce((a, b) => a + b.ofp, 0);
        const rev = clRows.reduce((a, b) => a + b.reverse_task, 0);
        return {
          cl: clName,
          alNodes,
          ofd,
          fwd,
          fwdEI: calcWeightedEI(fwd, ofd),
          ofp,
          rev,
          revEI: calcWeightedEI(rev, ofp),
          tasks: fwd + rev,
        };
      });
      return { ...r, clNodes };
    });
  }, [regions, dexters]);

  return (
    <div className="space-y-4">
      {/* Row 1: 3 Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <ErrorBoundary name="Regional EI Benchmark">
          <div className="relative rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
            <LoadingOverlay active={summaryLoading} message="Loading regions..." />
            <h2 className="text-[13px] font-bold text-[var(--ink-primary)] mb-1">Regional EI Benchmark (/1k)</h2>
            <p className="text-[11px] text-[var(--ink-muted)] mb-3">Weighted Forward vs Reverse EI across Regions</p>
            <div className="h-[250px]">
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

        <ErrorBoundary name="Cluster Lead Ranking">
          <div className="relative rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
            <LoadingOverlay active={summaryLoading} message="Loading CLs..." />
            <h2 className="text-[13px] font-bold text-[var(--ink-primary)] mb-1">Cluster Lead (CL) Fwd EI</h2>
            <p className="text-[11px] text-[var(--ink-muted)] mb-3">Click a CL bar to inspect its Area Leads →</p>
            <HorizontalBarChart
              labels={cls.map((c) => c.cl)}
              data={cls.map((c) => c.fwd_task_per_1k)}
              colors={cls.map((c) => ((c.fwd_task_per_1k ?? 0) > FWD_EI_THRESHOLD ? CHART_PALETTE.rose : CHART_PALETTE.cobalt))}
              label="Fwd EI (/1k)"
              decimals={2}
              xRefLines={[{ value: FWD_EI_THRESHOLD, label: "2.49", color: CHART_PALETTE.rose }]}
              onBarClick={(lbl) => setSelectedCL(lbl)}
            />
          </div>
        </ErrorBoundary>

        <ErrorBoundary name="ALs Under CL">
          <div className="relative rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
            <LoadingOverlay active={summaryLoading} message="Loading ALs..." />
            <div className="flex items-center justify-between gap-2 mb-2">
              <div>
                <h2 className="text-[13px] font-bold text-[var(--ink-primary)]">ALs Under Selected CL</h2>
                <p className="text-[11px] text-[var(--ink-muted)]">Area Leads ranked by Fwd EI (/1k)</p>
              </div>
              <select
                value={activeCL}
                onChange={(e) => setSelectedCL(e.target.value)}
                className="max-w-[140px] rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold"
              >
                {cls.map((c) => (
                  <option key={c.cl} value={c.cl}>
                    {c.cl}
                  </option>
                ))}
              </select>
            </div>
            <HorizontalBarChart
              labels={alsUnderSelectedCL.map((a) => a.al)}
              data={alsUnderSelectedCL.map((a) => a.fwd_task_per_1k)}
              colors={alsUnderSelectedCL.map((a) => ((a.fwd_task_per_1k ?? 0) > FWD_EI_THRESHOLD ? CHART_PALETTE.rose : CHART_PALETTE.emerald))}
              label="Fwd EI (/1k)"
              decimals={2}
              xRefLines={[{ value: FWD_EI_THRESHOLD, label: "2.49", color: CHART_PALETTE.rose }]}
              onBarClick={(lbl) => setFilter("al", lbl)}
            />
          </div>
        </ErrorBoundary>
      </div>

      {/* Row 2: All ALs vs All Source DCs Comparison Table */}
      <ErrorBoundary name="Hierarchy Comparison Tables">
        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11.5px] font-semibold">
              <button
                type="button"
                onClick={() => setCompTab("al")}
                className={`rounded px-3 py-1 cursor-pointer ${compTab === "al" ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs" : "text-[var(--ink-muted)]"}`}
              >
                All Area Leads ({fmtInt(als.length)})
              </button>
              <button
                type="button"
                onClick={() => setCompTab("source_dc")}
                className={`rounded px-3 py-1 cursor-pointer ${compTab === "source_dc" ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs" : "text-[var(--ink-muted)]"}`}
              >
                All Source DCs ({fmtInt(sourceDcs.length)})
              </button>
            </div>
            <span className="text-[11px] text-[var(--ink-muted)]">Click any AL / Source DC name to filter the whole workspace</span>
          </div>

          {compTab === "al" ? (
            <DataTable
              data={als}
              columns={alColumns}
              stickyFirstCol
              defaultPageSize={25}
              maxHeightClass="max-h-[400px]"
              footerRow={(() => {
                const ofd = als.reduce((a, b) => a + b.ofd, 0);
                const fwd = als.reduce((a, b) => a + b.forward_task, 0);
                const ofp = als.reduce((a, b) => a + b.ofp, 0);
                const rev = als.reduce((a, b) => a + b.reverse_task, 0);
                const tot = als.reduce((a, b) => a + b.total_tasks, 0);
                return (
                  <tr className="text-[11px] font-mono-num">
                    <td colSpan={5} className="px-2.5 py-2 text-left font-sans font-bold">
                      Weighted Total ({fmtInt(als.length)} ALs)
                    </td>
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
          ) : (
            <DataTable data={sourceDcs} columns={dcColumns} stickyFirstCol defaultPageSize={25} maxHeightClass="max-h-[400px]" />
          )}
        </div>
      </ErrorBoundary>

      {/* Row 3: Expandable Region -> CL -> AL Tree */}
      <ErrorBoundary name="Expandable Hierarchy Tree">
        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[13px] font-bold text-[var(--ink-primary)]">
              Expandable Organizational Tree (Region → CL → AL)
            </h2>
            <button
              type="button"
              onClick={() => {
                setExpandedRegions({});
                setExpandedCLs({});
              }}
              className="rounded border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              Collapse All
            </button>
          </div>

          <div className="overflow-x-auto rounded-lg border border-[var(--border-hairline)]">
            <table className="w-full text-left text-[12px] border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[10.5px] font-bold uppercase text-[var(--ink-muted)]">
                  <th className="px-3 py-2">Hierarchy Node</th>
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
                {treeRegions.map((reg) => {
                  const isRegOpen = Boolean(expandedRegions[reg.region]);
                  return (
                    <React.Fragment key={reg.region}>
                      <tr
                        onClick={() => setExpandedRegions((p) => ({ ...p, [reg.region]: !isRegOpen }))}
                        className="bg-[var(--bg-subtle)]/35 hover:bg-[var(--bg-subtle)] cursor-pointer font-bold"
                      >
                        <td className="px-3 py-2 flex items-center gap-1.5">
                          {isRegOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                          <span>{reg.region}</span>
                          <span className="text-[10.5px] font-normal text-[var(--ink-muted)]">
                            ({reg.clNodes.length} CLs)
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num">{fmtInt(reg.ofd)}</td>
                        <td className="px-3 py-2 text-right font-mono-num">{fmtInt(reg.forward_task)}</td>
                        <td className="px-3 py-2 text-right"><EiBadge value={reg.fwd_task_per_1k} threshold={FWD_EI_THRESHOLD} /></td>
                        <td className="px-3 py-2 text-right font-mono-num">{fmtInt(reg.ofp)}</td>
                        <td className="px-3 py-2 text-right font-mono-num">{fmtInt(reg.reverse_task)}</td>
                        <td className="px-3 py-2 text-right"><EiBadge value={reg.rev_task_per_1k} threshold={REV_EI_THRESHOLD} /></td>
                        <td className="px-3 py-2 text-right font-mono-num">{fmtInt(reg.total_tasks)}</td>
                      </tr>

                      {isRegOpen &&
                        reg.clNodes.map((cl) => {
                          const clKey = `${reg.region}::${cl.cl}`;
                          const isClOpen = Boolean(expandedCLs[clKey]);
                          return (
                            <React.Fragment key={clKey}>
                              <tr
                                onClick={() => setExpandedCLs((p) => ({ ...p, [clKey]: !isClOpen }))}
                                className="hover:bg-[var(--bg-subtle)]/50 cursor-pointer font-semibold"
                              >
                                <td className="py-2 pr-3 pl-7 flex items-center gap-1.5">
                                  {isClOpen ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                                  <span>CL: {cl.cl}</span>
                                  <span className="text-[10.5px] font-normal text-[var(--ink-muted)]">
                                    ({cl.alNodes.length} ALs)
                                  </span>
                                </td>
                                <td className="px-3 py-2 text-right font-mono-num">{fmtInt(cl.ofd)}</td>
                                <td className="px-3 py-2 text-right font-mono-num">{fmtInt(cl.fwd)}</td>
                                <td className="px-3 py-2 text-right"><EiBadge value={cl.fwdEI} threshold={FWD_EI_THRESHOLD} /></td>
                                <td className="px-3 py-2 text-right font-mono-num">{fmtInt(cl.ofp)}</td>
                                <td className="px-3 py-2 text-right font-mono-num">{fmtInt(cl.rev)}</td>
                                <td className="px-3 py-2 text-right"><EiBadge value={cl.revEI} threshold={REV_EI_THRESHOLD} /></td>
                                <td className="px-3 py-2 text-right font-mono-num">{fmtInt(cl.tasks)}</td>
                              </tr>

                              {isClOpen &&
                                cl.alNodes.map((al) => (
                                  <tr key={`${clKey}::${al.al}`} className="hover:bg-[var(--bg-subtle)]/40 text-[11.5px]">
                                    <td className="py-1.5 pr-3 pl-12">
                                      <button
                                        type="button"
                                        onClick={() => setFilter("al", al.al)}
                                        className="font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                                      >
                                        {al.al}
                                      </button>{" "}
                                      <span className="text-[10px] text-[var(--ink-muted)]">({al.dexters} hubs)</span>
                                    </td>
                                    <td className="px-3 py-1.5 text-right font-mono-num">{fmtInt(al.ofd)}</td>
                                    <td className="px-3 py-1.5 text-right font-mono-num">{fmtInt(al.fwd)}</td>
                                    <td className="px-3 py-1.5 text-right"><EiBadge value={al.fwdEI} threshold={FWD_EI_THRESHOLD} /></td>
                                    <td className="px-3 py-1.5 text-right font-mono-num">{fmtInt(al.ofp)}</td>
                                    <td className="px-3 py-1.5 text-right font-mono-num">{fmtInt(al.rev)}</td>
                                    <td className="px-3 py-1.5 text-right"><EiBadge value={al.revEI} threshold={REV_EI_THRESHOLD} /></td>
                                    <td className="px-3 py-1.5 text-right font-mono-num font-bold">{fmtInt(al.tasks)}</td>
                                  </tr>
                                ))}
                            </React.Fragment>
                          );
                        })}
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
