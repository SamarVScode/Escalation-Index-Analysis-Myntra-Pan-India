"use client";

import React, { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowUpRight, Filter, Search, ShieldAlert, X } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useEscalationMatrix } from "@/lib/api/hooks";
import type { Cat3Row } from "@/lib/contracts/escalation";
import { fmtInt, isSafetyCat3 } from "@/lib/aggregation/math";
import { MultiLineChart, getDistinctCatColor } from "@/components/charts/Charts";
import { DataTable } from "@/components/data-table/DataTable";
import { PageHeader, RankedNumbersCard, SectionCard } from "@/components/layout/PageChrome";
import { LegBadge, LoadingOverlay } from "@/components/ui/Badges";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";

export function Cat3View() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { filteredModel, summaryLoading, startDate, endDate, setFilter, openPivotModal } = useWorkspace();

  const [safetyOnly, setSafetyOnly] = useState(false);
  const [draftQuery, setDraftQuery] = useState("");
  const [query, setQuery] = useState("");
  const [matrixDim, setMatrixDim] = useState<"region" | "cl" | "al" | "source_dc" | "dexter">("al");

  const matrix = useEscalationMatrix(matrixDim, startDate, endDate, true);

  const allCats = useMemo(() => filteredModel?.by_category_3 || [], [filteredModel?.by_category_3]);

  const filteredCats = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allCats.filter((c) => {
      if (safetyOnly && !isSafetyCat3(c.category_3)) return false;
      if (q && !c.category_3.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allCats, safetyOnly, query]);

  const top10Cats = useMemo(() => filteredCats.slice(0, 12), [filteredCats]);
  const top5CatNames = useMemo(() => allCats.slice(0, 5).map((c) => c.category_3), [allCats]);

  const cat3TrendData = useMemo(() => {
    const rows = filteredModel?.cat3_daily_trend || [];
    const labels = rows.map((r) => r.report_date);
    const series = top5CatNames.map((name, idx) => ({
      label: name,
      data: rows.map((r) => Number(r.counts?.[name] ?? 0)),
      color: getDistinctCatColor(idx),
    }));
    return { labels, series };
  }, [filteredModel?.cat3_daily_trend, top5CatNames]);

  const catColumns = useMemo<ColumnDef<Cat3Row, unknown>[]>(
    () => [
      {
        accessorKey: "category_3",
        header: "Category 3",
        cell: ({ row }) => (
          <div className="flex items-center gap-1.5">
            {isSafetyCat3(row.original.category_3) && (
              <span className="inline-flex items-center rounded bg-[var(--rose-soft)] px-1.5 py-0.5 text-[9.5px] font-bold text-[var(--rose)] border border-[var(--rose-border)]">
                SAFETY
              </span>
            )}
            <span className="font-semibold text-[var(--ink-primary)]">{row.original.category_3}</span>
          </div>
        ),
      },
      {
        accessorKey: "leg",
        header: "Leg",
        cell: ({ getValue }) => <LegBadge leg={String(getValue() || "FORWARD")} />,
      },
      {
        accessorKey: "task_count",
        header: () => <span className="block text-right">Tasks</span>,
        meta: { numeric: true },
        cell: ({ row }) => (
          <span className={`font-mono-num font-extrabold ${isSafetyCat3(row.original.category_3) ? "text-[var(--rose)]" : "text-[var(--ink-primary)]"}`}>
            {fmtInt(row.original.task_count)}
          </span>
        ),
      },
      {
        accessorKey: "share_pct",
        header: () => <span className="block text-right">Share %</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => `${Number(getValue() || 0).toFixed(2)}%`,
      },
      {
        accessorKey: "dexter_count",
        header: () => <span className="block text-right">Hubs</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => fmtInt(getValue() as number),
      },
      {
        id: "actions",
        header: "",
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setFilter("category_3", row.original.category_3);
              }}
              className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10.5px] font-semibold hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              <Filter className="h-3 w-3" /> Filter
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const sp = new URLSearchParams(searchParams.toString());
                sp.set("category_3", row.original.category_3);
                router.push(`/tickets?${sp.toString()}`);
              }}
              className="inline-flex items-center gap-0.5 rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--accent)] hover:opacity-90 cursor-pointer"
            >
              Tickets <ArrowUpRight className="h-3 w-3" />
            </button>
          </div>
        ),
      },
    ],
    [router, searchParams, setFilter]
  );

  // Pivot Matrix top 10 Category columns
  const allMatrixCols = matrix.data?.columns || [];
  const allMatrixRows = matrix.data?.rows || [];
  const matrixCols = useMemo(() => allMatrixCols.slice(0, 10), [allMatrixCols]);
  const matrixRows = useMemo(() => allMatrixRows.slice(0, 80), [allMatrixRows]);
  const matrixTruncatedNote =
    allMatrixRows.length > matrixRows.length || allMatrixCols.length > matrixCols.length
      ? `Showing top ${fmtInt(matrixRows.length)} of ${fmtInt(allMatrixRows.length)} entities · top ${fmtInt(matrixCols.length)} of ${fmtInt(allMatrixCols.length)} categories`
      : "";
  const maxCellVal = useMemo(() => {
    let m = 1;
    for (const r of matrixRows) {
      for (const c of matrixCols) {
        const v = Number(r.counts?.[c] || 0);
        if (v > m) m = v;
      }
    }
    return m;
  }, [matrixRows, matrixCols]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Category 3"
        subtitle="Category mix, pareto ranking, daily trajectory and entity cross-pivot. Delayed categories count as Forward."
      />
      {/* Row 1: Pareto + Top 5 Daily Trend */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <ErrorBoundary name="Cat3 Summary">
          <div className="lg:col-span-6">
            <RankedNumbersCard
              title="Top Category 3 Breakdown"
              subtitle="Click any category to filter workspace · distinct color per category"
              valueLabel="Tasks · Share"
              emptyText="No categories."
              items={top10Cats.map((c, idx) => ({
                key: `${c.category_3}-${c.leg}`,
                label: c.category_3,
                sublabel: `${c.leg === "REVERSE" ? "Reverse" : c.is_delayed ? "Delayed (Forward)" : "Forward"} · ${fmtInt(c.dexter_count)} hubs`,
                value: c.task_count,
                sharePct: Number(c.share_pct || 0),
                color: getDistinctCatColor(idx),
                onClick: () => setFilter("category_3", c.category_3),
              }))}
            />
          </div>
        </ErrorBoundary>

        <ErrorBoundary name="Top 5 Cat3 Daily Trend">
          <SectionCard
            title="Top 5 Category 3 Daily Trend"
            subtitle="Daily ticket trajectory for dominant escalation drivers"
            className="relative lg:col-span-6"
          >
            <LoadingOverlay active={summaryLoading} message="Loading daily trend..." />
            <div className="h-[275px]">
              <MultiLineChart labels={cat3TrendData.labels} series={cat3TrendData.series} />
            </div>
          </SectionCard>
        </ErrorBoundary>
      </div>

      {/* Row 2: Full Category 3 Ledger */}
      <ErrorBoundary name="Category 3 Master Table">
        <SectionCard
          title={`Complete Category 3 Ledger (${fmtInt(filteredCats.length)})`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSafetyOnly((s) => !s)}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                  safetyOnly
                    ? "border-[var(--rose-border)] bg-[var(--rose-soft)] text-[var(--rose)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)]"
                }`}
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                Safety / Critical Only
              </button>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setQuery(draftQuery);
                }}
                className="flex items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-[12px]"
              >
                <Search className="mr-1.5 h-3.5 w-3.5 text-[var(--ink-muted)]" />
                <input
                  type="text"
                  value={draftQuery}
                  onChange={(e) => setDraftQuery(e.target.value)}
                  placeholder="Search Category 3..."
                  className="w-[175px] bg-transparent focus:outline-none"
                />
                {draftQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftQuery("");
                      setQuery("");
                    }}
                    className="cursor-pointer px-1 text-[var(--ink-muted)]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
                <button type="submit" className="ml-1 cursor-pointer rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10.5px] font-bold text-[var(--accent)]">
                  Search
                </button>
              </form>
            </div>
          }
          bodyClassName="p-0"
        >
          <DataTable data={filteredCats} columns={catColumns} defaultPageSize={25} maxHeightClass="max-h-[420px]" />
        </SectionCard>
      </ErrorBoundary>

      {/* Row 3: Cross-Pivot Matrix */}
      <ErrorBoundary name="Cross-Pivot Heatmap">
        <SectionCard
          title="Entity × Category 3 Cross-Pivot Heatmap"
          subtitle={
            matrixTruncatedNote
              ? `Click any entity or count for breakdown · ${matrixTruncatedNote}`
              : "Click any entity name or cell count to open detailed breakdown modal"
          }
          actions={
            <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11.5px] font-semibold">
              {[
                { id: "region", label: "Region" },
                { id: "cl", label: "CL" },
                { id: "al", label: "AL" },
                { id: "source_dc", label: "Source DC" },
                { id: "dexter", label: "Dexter" },
              ].map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setMatrixDim(d.id as typeof matrixDim)}
                  className={`cursor-pointer rounded px-2.5 py-1 ${
                    matrixDim === d.id ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs" : "text-[var(--ink-muted)]"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          }
          className="relative"
          bodyClassName="p-0"
        >
          <LoadingOverlay active={matrix.isLoading || matrix.isFetching} message="Building cross-pivot matrix..." />
          <div className="max-h-[460px] overflow-auto">
            <table className="w-full border-collapse text-left text-[12px]">
              <thead className="sticky top-0 z-10 bg-[var(--bg-subtle)]">
                <tr className="border-b border-[var(--border-hairline)] text-[10.5px] font-bold uppercase text-[var(--ink-muted)]">
                  <th className="sticky left-0 z-20 border-r border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2">
                    {matrixDim.replace("_", " ")}
                  </th>
                  {matrixCols.map((c) => (
                    <th key={c} className="max-w-[130px] truncate px-2.5 py-2 text-right" title={c}>
                      {c}
                    </th>
                  ))}
                  <th className="px-3 py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-soft)]">
                {matrixRows.map((r) => (
                  <tr key={r.entity} className="hover:bg-[var(--bg-subtle)]/40">
                    <td className="sticky left-0 z-[5] whitespace-nowrap border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 font-bold">
                      <button
                        type="button"
                        onClick={() => openPivotModal({ dimension: matrixDim, entity: r.entity })}
                        className="cursor-pointer text-[var(--accent)] hover:underline"
                      >
                        {r.entity}
                      </button>
                    </td>
                    {matrixCols.map((c) => {
                      const val = Number(r.counts?.[c] || 0);
                      const intensity = val > 0 ? Math.max(0.08, Math.min(0.42, (val / maxCellVal) * 0.42)) : 0;
                      return (
                        <td
                          key={c}
                          className="px-2.5 py-2 text-right font-mono-num"
                          style={val > 0 ? { backgroundColor: `rgba(37, 99, 235, ${intensity})` } : undefined}
                        >
                          {val > 0 ? (
                            <button
                              type="button"
                              onClick={() => openPivotModal({ dimension: matrixDim, entity: r.entity, focusCat: c })}
                              className="cursor-pointer font-semibold hover:underline"
                            >
                              {fmtInt(val)}
                            </button>
                          ) : (
                            <span className="text-[var(--ink-faint)]">0</span>
                          )}
                        </td>
                      );
                    })}
                    <td className="px-3 py-2 text-right font-mono-num font-bold">{fmtInt(r.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </ErrorBoundary>
    </div>
  );
}
