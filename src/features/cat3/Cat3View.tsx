"use client";

import React, { useDeferredValue, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Filter,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";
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
  const { filteredModel, summaryLoading, summaryFetching, startDate, endDate, setFilter, openPivotModal } = useWorkspace();

  const [safetyOnly, setSafetyOnly] = useState(false);
  const [matrixDim, setMatrixDim] = useState<"region" | "cl" | "al" | "source_dc" | "dexter">("al");
  const [matrixSearch, setMatrixSearch] = useState("");
  const deferredMatrixSearch = useDeferredValue(matrixSearch);
  const [matrixPage, setMatrixPage] = useState(0);
  const [matrixPageSize, setMatrixPageSize] = useState(25);
  const [matrixColLimit, setMatrixColLimit] = useState<10 | 20>(10);

  const matrix = useEscalationMatrix(matrixDim, startDate, endDate, true);

  const allCats = useMemo(() => filteredModel?.by_category_3 || [], [filteredModel?.by_category_3]);

  const filteredCats = useMemo(() => {
    return allCats.filter((c) => (safetyOnly ? isSafetyCat3(c.category_3) : true));
  }, [allCats, safetyOnly]);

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
              <span className="inline-flex items-center rounded border border-[var(--rose-border)] bg-[var(--rose-soft)] px-1.5 py-0.5 text-[9.5px] font-bold text-[var(--rose)]">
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
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10.5px] font-semibold hover:bg-[var(--bg-subtle)]"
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
              className="inline-flex cursor-pointer items-center gap-0.5 rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--accent)] hover:opacity-90"
            >
              Tickets <ArrowUpRight className="h-3 w-3" />
            </button>
          </div>
        ),
      },
    ],
    [router, searchParams, setFilter]
  );

  // Full paginated + searchable Cross-Pivot Matrix (no hardcoded .slice(0, 80)!)
  const allMatrixCols = matrix.data?.columns || [];
  const allMatrixRows = matrix.data?.rows || [];
  const matrixCols = useMemo(() => allMatrixCols.slice(0, matrixColLimit), [allMatrixCols, matrixColLimit]);

  const filteredMatrixRows = useMemo(() => {
    const q = deferredMatrixSearch.trim().toLowerCase();
    if (!q) return allMatrixRows;
    return allMatrixRows.filter((r) => r.entity.toLowerCase().includes(q));
  }, [allMatrixRows, deferredMatrixSearch]);

  const matrixTotal = filteredMatrixRows.length;
  const matrixPageCount = Math.max(1, Math.ceil(matrixTotal / matrixPageSize));
  const safeMatrixPage = Math.max(0, Math.min(matrixPage, matrixPageCount - 1));
  const pagedMatrixRows = useMemo(
    () => filteredMatrixRows.slice(safeMatrixPage * matrixPageSize, (safeMatrixPage + 1) * matrixPageSize),
    [filteredMatrixRows, safeMatrixPage, matrixPageSize]
  );

  const matrixStartIdx = matrixTotal && pagedMatrixRows.length > 0 ? safeMatrixPage * matrixPageSize + 1 : 0;
  const matrixEndIdx = matrixTotal && pagedMatrixRows.length > 0 ? matrixStartIdx + pagedMatrixRows.length - 1 : 0;

  const maxCellVal = useMemo(() => {
    let m = 1;
    for (const r of pagedMatrixRows) {
      for (const c of matrixCols) {
        const v = Number(r.counts?.[c] || 0);
        if (v > m) m = v;
      }
    }
    return m;
  }, [pagedMatrixRows, matrixCols]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Category 3"
        subtitle="Category mix, pareto ranking, daily trajectory and paginated entity cross-pivot. Delayed categories count as Forward."
      />
      {/* Row 1: Ranked Numbers + Top 5 Daily Trend */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <ErrorBoundary name="Cat3 Summary">
          <div className="min-w-0 lg:col-span-6">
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
            className="relative min-w-0 lg:col-span-6"
          >
            <LoadingOverlay active={summaryLoading} message="Loading daily trend..." />
            <div className="h-[260px] sm:h-[290px]">
              <MultiLineChart labels={cat3TrendData.labels} series={cat3TrendData.series} />
            </div>
          </SectionCard>
        </ErrorBoundary>
      </div>

      {/* Row 2: Full Category 3 Ledger */}
      <ErrorBoundary name="Category 3 Master Table">
        <SectionCard
          title={`Complete Category 3 Ledger (${fmtInt(filteredCats.length)})`}
          bodyClassName="p-0"
        >
          <DataTable
            data={filteredCats}
            columns={catColumns}
            initialSorting={[{ id: "task_count", desc: true }]}
            searchable
            searchPlaceholder="Search Category 3..."
            defaultPageSize={25}
            maxHeightClass="max-h-[460px]"
            loading={summaryLoading}
            fetching={summaryFetching}
            toolbarExtra={
              <button
                type="button"
                onClick={() => setSafetyOnly((s) => !s)}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                  safetyOnly
                    ? "border-[var(--rose-border)] bg-[var(--rose-soft)] text-[var(--rose)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                }`}
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                Safety / Critical Only
              </button>
            }
          />
        </SectionCard>
      </ErrorBoundary>

      {/* Row 3: Paginated Cross-Pivot Heatmap Matrix */}
      <ErrorBoundary name="Cross-Pivot Heatmap">
        <SectionCard
          title={`Entity × Category 3 Cross-Pivot (${fmtInt(matrixTotal)})`}
          subtitle={`Click any entity or count for breakdown · Showing top ${fmtInt(matrixCols.length)} of ${fmtInt(allMatrixCols.length)} categories`}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11px] font-semibold">
                {([10, 20] as const).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setMatrixColLimit(n)}
                    className={`cursor-pointer rounded px-2 py-1 ${
                      matrixColLimit === n ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs" : "text-[var(--ink-muted)]"
                    }`}
                  >
                    Top {n} cats
                  </button>
                ))}
              </div>
              <div className="inline-flex flex-wrap rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11.5px] font-semibold">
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
                    onClick={() => {
                      setMatrixDim(d.id as typeof matrixDim);
                      setMatrixPage(0);
                    }}
                    className={`cursor-pointer rounded px-2.5 py-1 ${
                      matrixDim === d.id ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs" : "text-[var(--ink-muted)]"
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
          }
          className="relative"
          bodyClassName="p-0"
        >
          <LoadingOverlay active={matrix.isLoading} message="Building cross-pivot matrix..." />
          {matrix.isFetching && !matrix.isLoading && (
            <div className="h-0.5 w-full overflow-hidden bg-[var(--accent-soft)]">
              <div className="h-full w-1/3 animate-[navSlide_1s_ease-in-out_infinite] bg-[var(--accent)]" />
            </div>
          )}

          {/* Search toolbar */}
          <div className="flex flex-wrap items-center justify-end gap-2 border-b border-[var(--border-soft)] bg-[var(--bg-subtle)]/30 px-3 py-2 sm:px-4">
            <label className="relative flex w-full items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[12px] focus-within:border-[var(--accent)] sm:w-auto sm:min-w-[230px]">
              <Search className="mr-1.5 h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
              <input
                type="text"
                value={matrixSearch}
                onChange={(e) => {
                  setMatrixSearch(e.target.value);
                  setMatrixPage(0);
                }}
                placeholder={`Search ${matrixDim.replace("_", " ")}...`}
                className="w-full bg-transparent text-[12px] focus:outline-none"
              />
              {matrixSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setMatrixSearch("");
                    setMatrixPage(0);
                  }}
                  aria-label="Clear matrix search"
                  className="ml-1 cursor-pointer text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </label>
          </div>

          <div className="max-h-[480px] overflow-auto">
            <table className="w-full border-collapse text-left text-[12px]">
              <thead className="sticky top-0 z-10 bg-[var(--bg-subtle)]">
                <tr className="border-b border-[var(--border-strong)] text-[10.5px] font-bold uppercase text-[var(--ink-secondary)]">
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
                {pagedMatrixRows.length === 0 ? (
                  <tr>
                    <td colSpan={matrixCols.length + 2} className="px-4 py-10 text-center text-[12.5px] text-[var(--ink-muted)]">
                      {matrix.isLoading ? "Loading matrix..." : "No matching entities."}
                    </td>
                  </tr>
                ) : (
                  pagedMatrixRows.map((r) => (
                    <tr key={r.entity} className="group hover:bg-[var(--accent-soft)]/50">
                      <td className="sticky left-0 z-[5] whitespace-nowrap border-r border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 font-bold group-hover:bg-[var(--accent-soft)]">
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
                            style={val > 0 ? { backgroundColor: `rgba(79, 70, 229, ${intensity})` } : undefined}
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
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Responsive Matrix Pagination Footer */}
          <div className="flex flex-col gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 px-3 py-2.5 text-[12px] text-[var(--ink-muted)] sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-start">
              <span className="font-mono-num text-[11.5px] sm:text-[12px]">
                {matrixTotal && matrixEndIdx > 0
                  ? `Showing ${fmtInt(matrixStartIdx)}–${fmtInt(matrixEndIdx)} of ${fmtInt(matrixTotal)}`
                  : "Showing 0 of 0"}
              </span>
              <label className="inline-flex items-center gap-1.5 text-[11.5px] sm:text-[12px]">
                <span>Rows</span>
                <select
                  value={matrixPageSize}
                  onChange={(e) => {
                    setMatrixPageSize(Number(e.target.value));
                    setMatrixPage(0);
                  }}
                  className="h-7 cursor-pointer rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono-num text-[12px] text-[var(--ink-primary)] focus:border-[var(--accent)] focus:outline-none"
                >
                  {[15, 25, 50, 100].map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex items-center justify-between gap-1 sm:justify-end">
              <button
                type="button"
                disabled={safeMatrixPage <= 0}
                onClick={() => setMatrixPage(0)}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-40"
                aria-label="First page"
              >
                <ChevronsLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={safeMatrixPage <= 0}
                onClick={() => setMatrixPage((p) => Math.max(0, p - 1))}
                className="inline-flex h-7 cursor-pointer items-center gap-0.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-[12px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Prev</span>
              </button>
              <span className="min-w-[54px] px-2 text-center font-mono-num text-[12px] font-bold text-[var(--ink-primary)]">
                {safeMatrixPage + 1} / {matrixPageCount}
              </span>
              <button
                type="button"
                disabled={safeMatrixPage >= matrixPageCount - 1}
                onClick={() => setMatrixPage((p) => Math.min(matrixPageCount - 1, p + 1))}
                className="inline-flex h-7 cursor-pointer items-center gap-0.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-[12px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span className="hidden sm:inline">Next</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={safeMatrixPage >= matrixPageCount - 1}
                onClick={() => setMatrixPage(matrixPageCount - 1)}
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-40"
                aria-label="Last page"
              >
                <ChevronsRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </SectionCard>
      </ErrorBoundary>
    </div>
  );
}
