"use client";

import React, { useDeferredValue, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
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
import { AppLink } from "@/components/layout/PreserveQueryLink";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useNavigationProgress } from "@/components/shell/NavigationProgress";
import { useCategory3Detail, useEscalationMatrix, useRawTicketSearch } from "@/lib/api/hooks";
import {
  FWD_EI_THRESHOLD,
  REV_EI_THRESHOLD,
  type Cat3DimRow,
  type Cat3Row,
} from "@/lib/contracts/escalation";
import { fmtEI, fmtInt, isSafetyCat3 } from "@/lib/aggregation/math";
import { MultiLineChart, getDistinctCatColor } from "@/components/charts/Charts";
import { DataTable } from "@/components/data-table/DataTable";
import { MetricKpiStrip, PageHeader, ProfileTabs, RankedNumbersCard, SectionCard } from "@/components/layout/PageChrome";
import { Top3MiniCard } from "@/components/layout/ProfileSections";
import { TopAgentsTable, agentProfileHref } from "@/components/tables/TopAgentsTable";
import { RawTicketsTable } from "@/components/tables/RawTicketsTable";
import { EiBadge, LegBadge, LoadingOverlay } from "@/components/ui/Badges";
import { SharePill } from "@/components/tables/periodEiColumns";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";

export function Cat3View() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { filteredModel, summaryLoading, summaryFetching, startDate, endDate, setFilter, openPivotModal } = useWorkspace();
  const { startTransition } = useNavigationProgress();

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
            <AppLink
              href={`/cat3/${encodeURIComponent(row.original.category_3)}`}
              className="font-semibold text-[var(--accent)] hover:underline"
            >
              {row.original.category_3}
            </AppLink>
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
        cell: ({ getValue }) => <SharePill value={getValue() as number} />,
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
            <AppLink
              href={`/cat3/${encodeURIComponent(row.original.category_3)}`}
              className="inline-flex items-center gap-0.5 rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--accent)] hover:opacity-90"
            >
              Detail <ArrowUpRight className="h-3 w-3" />
            </AppLink>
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
                startTransition(`Loading tickets for ${row.original.category_3}`, "nav");
                const sp = new URLSearchParams(searchParams.toString());
                sp.delete("category_3");
                sp.set("tab", "tickets");
                router.push(`/cat3/${encodeURIComponent(row.original.category_3)}?${sp.toString()}`);
              }}
              className="inline-flex cursor-pointer items-center gap-0.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10.5px] font-semibold hover:bg-[var(--bg-subtle)]"
            >
              Tickets
            </button>
          </div>
        ),
      },
    ],
    [router, searchParams, setFilter, startTransition]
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
    <div className="space-y-3">
      <PageHeader
        title="Category 3"
        subtitle="Category mix, pareto ranking, daily trajectory and paginated entity cross-pivot. Delayed categories count as Forward."
      />
      {/* Row 1: Ranked Numbers + Top 5 Daily Trend */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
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
                sublabel: `${c.leg === "REVERSE" ? "Reverse" : "Forward"} · ${fmtInt(c.dexter_count)} hubs`,
                value: c.task_count,
                sharePct: Number(c.share_pct || 0),
                color: getDistinctCatColor(idx),
                href: `/cat3/${encodeURIComponent(c.category_3)}`,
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

const catNumMeta = { numeric: true } as const;
const CAT3_DETAIL_TABS = ["overview", "regions", "cls", "als", "dcs", "dexters", "agents", "tickets"] as const;
type Cat3DetailTab = (typeof CAT3_DETAIL_TABS)[number];

export function Cat3DetailView({ category3 }: { category3: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { startDate, endDate, anchorYmd } = useWorkspace();
  const rawTab = searchParams.get("tab");
  const tab: Cat3DetailTab = CAT3_DETAIL_TABS.includes(rawTab as Cat3DetailTab)
    ? (rawTab as Cat3DetailTab)
    : "overview";
  const setTab = (next: Cat3DetailTab) => {
    const sp = new URLSearchParams(searchParams.toString());
    if (next === "overview") sp.delete("tab");
    else sp.set("tab", next);
    const qs = sp.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };
  const { data, isLoading, isFetching, isError, error, refetch } = useCategory3Detail(category3, {
    start_date: startDate,
    end_date: endDate,
    anchor_date: anchorYmd || undefined,
    raw_limit: 0,
  });
  const ticketsQuery = useRawTicketSearch(
    { start_date: startDate, end_date: endDate, category_3: category3, exclude_delayed: false, limit: 500 },
    tab === "tickets"
  );

  const leg = (data?.leg || "FORWARD").toUpperCase();
  const threshold = leg === "REVERSE" ? REV_EI_THRESHOLD : FWD_EI_THRESHOLD;
  const volLabel = leg === "REVERSE" ? "OFP" : "OFD";
  const s = data?.summary;

  const makeDimCols = (
    dim: "region" | "cl" | "al" | "source_dc" | "dexter"
  ): ColumnDef<Cat3DimRow, unknown>[] => {
    const base: ColumnDef<Cat3DimRow, unknown>[] = [];
    if (dim === "region") {
      base.push({
        accessorKey: "region",
        header: "Region",
        cell: ({ row }) => (
          <AppLink href={`/regions/${encodeURIComponent(row.original.region || "")}`} className="font-semibold text-[var(--accent)] hover:underline">
            {row.original.region}
          </AppLink>
        ),
      });
    } else if (dim === "cl") {
      base.push(
        {
          accessorKey: "cl",
          header: "CL",
          cell: ({ row }) => (
            <AppLink href={`/cl/${encodeURIComponent(row.original.cl || "")}`} className="font-semibold text-[var(--accent)] hover:underline">
              {row.original.cl}
            </AppLink>
          ),
        },
        { accessorKey: "regions", header: "Regions", cell: ({ getValue }) => <span className="text-[11.5px] text-[var(--ink-secondary)]">{((getValue() as string[]) || []).join(", ") || "—"}</span> }
      );
    } else if (dim === "al") {
      base.push(
        {
          accessorKey: "al",
          header: "AL",
          cell: ({ row }) => (
            <AppLink href={`/al/${encodeURIComponent(row.original.al || "")}`} className="font-semibold text-[var(--accent)] hover:underline">
              {row.original.al}
            </AppLink>
          ),
        },
        {
          accessorKey: "cl",
          header: "CL",
          cell: ({ getValue }) => {
            const v = String(getValue() || "");
            return v && v !== "Unassigned" ? (
              <AppLink href={`/cl/${encodeURIComponent(v)}`} className="hover:text-[var(--accent)] hover:underline">{v}</AppLink>
            ) : "—";
          },
        }
      );
    } else if (dim === "source_dc") {
      base.push(
        {
          accessorKey: "source_dc",
          header: "Source DC",
          cell: ({ row }) => (
            <AppLink href={`/source-dc/${encodeURIComponent(row.original.source_dc || "")}`} className="font-semibold text-[var(--accent)] hover:underline">
              {row.original.source_dc}
            </AppLink>
          ),
        },
        { accessorKey: "region", header: "Region" },
        { accessorKey: "al", header: "AL" },
        { accessorKey: "cl", header: "CL" }
      );
    } else {
      base.push(
        {
          accessorKey: "dexter",
          header: "Dexter",
          cell: ({ row }) => (
            <AppLink href={`/dexters/${encodeURIComponent(row.original.dexter || "")}`} className="font-semibold text-[var(--accent)] hover:underline">
              {row.original.dexter}
            </AppLink>
          ),
        },
        {
          accessorKey: "source_dc",
          header: "Source DC",
          cell: ({ row }) => (
            <AppLink href={`/source-dc/${encodeURIComponent(row.original.source_dc || "")}`} className="hover:text-[var(--accent)] hover:underline">
              {row.original.source_dc}
            </AppLink>
          ),
        },
        { accessorKey: "al", header: "AL" },
        { accessorKey: "cl", header: "CL" }
      );
    }

    base.push(
      { accessorKey: "task_count", header: () => <span className="block text-right">Tasks</span>, meta: catNumMeta, cell: ({ getValue }) => <span className="font-mono-num font-extrabold">{fmtInt(getValue() as number)}</span> },
      { accessorKey: "share_pct", header: () => <span className="block text-right">Share %</span>, meta: catNumMeta, cell: ({ getValue }) => <SharePill value={getValue() as number} /> },
      { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: catNumMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "ofp", header: () => <span className="block text-right">OFP</span>, meta: catNumMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "ei_per_1k", header: () => <span className="block text-right">EI (/1k {volLabel})</span>, meta: catNumMeta, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={threshold} /> }
    );
    return base;
  };

  const regionCols = useMemo(() => makeDimCols("region"), [leg, threshold, volLabel]);
  const clCols = useMemo(() => makeDimCols("cl"), [leg, threshold, volLabel]);
  const alCols = useMemo(() => makeDimCols("al"), [leg, threshold, volLabel]);
  const dcCols = useMemo(() => makeDimCols("source_dc"), [leg, threshold, volLabel]);
  const dexCols = useMemo(() => makeDimCols("dexter"), [leg, threshold, volLabel]);

  const trendLabels = (data?.daily_trend || []).map((d) => String(d.report_date).slice(5));
  const trendTasks = (data?.daily_trend || []).map((d) => Number(d.task_count) || 0);
  const trendEi = (data?.daily_trend || []).map((d) => Number(d.ei_per_1k ?? 0));

  const rawCount = ticketsQuery.data ? ticketsQuery.data.total_count : (s?.task_count ?? 0);

  return (
    <div className="space-y-3">
      <PageHeader
        title={data?.category_3 || category3}
        profileType="Category 3 Profile"
        subtitle={`Complete hierarchy breakdown (Region → CL → AL → Source DC → Dexter → Agent) · ${startDate} to ${endDate}`}
        breadcrumbs={[{ label: "Category 3", href: "/cat3" }, { label: data?.category_3 || category3 }]}
        metaRow={
          <>
            <LegBadge leg={data?.is_delayed ? "DELAYED_DELIVERY" : leg} />
            {isSafetyCat3(category3) && (
              <span className="inline-flex items-center rounded-full border border-[var(--rose-border)] bg-[var(--rose-soft)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--rose)]">
                SAFETY / CRITICAL
              </span>
            )}
          </>
        }
      />

      {isError && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--rose-border)] bg-[var(--rose-soft)] px-3 py-2 text-[12px] text-[var(--rose)]">
          <span>Failed to load Category 3 detail: {error instanceof Error ? error.message : String(error)}</span>
          <button
            type="button"
            onClick={() => void refetch()}
            className="cursor-pointer rounded border border-[var(--rose-border)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-bold"
          >
            Retry
          </button>
        </div>
      )}

      <MetricKpiStrip
        ariaLabel={`${category3} KPIs`}
        loading={isLoading}
        items={[
          {
            label: "Category 3 Tasks",
            value: fmtInt(s?.task_count),
            accentClass: leg === "REVERSE" ? "text-[#0F766E] dark:text-[#2DD4BF]" : "text-[#4F46E5] dark:text-[#818CF8]",
            sub: `${Number(s?.share_pct || 0).toFixed(2)}% of ${fmtInt(s?.total_all_tasks)} total tasks`,
          },
          {
            label: `EI (/1k ${volLabel})`,
            value: fmtEI(s?.ei_per_1k),
            badge: <EiBadge value={s?.ei_per_1k} threshold={threshold} />,
            sub: `OFD ${fmtInt(s?.total_ofd)} · OFP ${fmtInt(s?.total_ofp)}`,
          },
          {
            label: "Leadership Footprint",
            value: `${fmtInt(s?.cl_count)} CL · ${fmtInt(s?.al_count)} AL`,
            sub: `${fmtInt(s?.region_count)} regions affected`,
          },
          {
            label: "Hub & Agent Footprint",
            value: `${fmtInt(s?.source_dc_count)} DC · ${fmtInt(s?.dexter_count)} Hub`,
            sub: `${fmtInt(s?.agent_count)} attributed agents`,
          },
        ]}
      />

      <ProfileTabs
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "overview", label: "Overview" },
          { id: "regions", label: "Regions", count: isLoading ? "…" : data?.by_region?.length || 0 },
          { id: "cls", label: "CLs", count: isLoading ? "…" : data?.by_cl?.length || 0 },
          { id: "als", label: "ALs", count: isLoading ? "…" : data?.by_al?.length || 0 },
          { id: "dcs", label: "Source DCs", count: isLoading ? "…" : data?.by_source_dc?.length || 0 },
          { id: "dexters", label: "Dexters", count: isLoading ? "…" : data?.by_dexter?.length || 0 },
          { id: "agents", label: "Agents", count: isLoading ? "…" : data?.top_agents?.length || 0 },
          { id: "tickets", label: "Tickets", count: (isLoading && !ticketsQuery.data && rawCount === 0) ? "…" : rawCount },
        ]}
      />

      {tab === "overview" && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <Top3MiniCard
              title="Top 3 Regions"
              loading={isLoading}
              items={(data?.by_region || []).slice(0, 3).map((r) => ({
                key: r.region || "",
                name: r.region || "Unassigned",
                sub: `${Number(r.share_pct || 0).toFixed(1)}% · ${volLabel} ${fmtInt(leg === "REVERSE" ? r.ofp : r.ofd)}`,
                primary: fmtInt(r.task_count),
                href: `/regions/${encodeURIComponent(r.region || "")}`,
              }))}
            />
            <Top3MiniCard
              title="Top 3 CLs"
              loading={isLoading}
              items={(data?.by_cl || []).slice(0, 3).map((r) => ({
                key: r.cl || "",
                name: r.cl || "Unassigned",
                sub: `${Number(r.share_pct || 0).toFixed(1)}% · ${volLabel} ${fmtInt(leg === "REVERSE" ? r.ofp : r.ofd)}`,
                primary: fmtInt(r.task_count),
                href: `/cl/${encodeURIComponent(r.cl || "")}`,
              }))}
            />
            <Top3MiniCard
              title="Top 3 ALs"
              loading={isLoading}
              items={(data?.by_al || []).slice(0, 3).map((r) => ({
                key: r.al || "",
                name: r.al || "Unassigned",
                sub: `${Number(r.share_pct || 0).toFixed(1)}% · ${volLabel} ${fmtInt(leg === "REVERSE" ? r.ofp : r.ofd)}`,
                primary: fmtInt(r.task_count),
                href: `/al/${encodeURIComponent(r.al || "")}`,
              }))}
            />
            <Top3MiniCard
              title="Top 3 Source DCs"
              loading={isLoading}
              items={(data?.by_source_dc || []).slice(0, 3).map((r) => ({
                key: r.source_dc || "",
                name: r.source_dc || "Unassigned",
                sub: `${Number(r.share_pct || 0).toFixed(1)}% · ${volLabel} ${fmtInt(leg === "REVERSE" ? r.ofp : r.ofd)}`,
                primary: fmtInt(r.task_count),
                href: `/source-dc/${encodeURIComponent(r.source_dc || "")}`,
              }))}
            />
            <Top3MiniCard
              title="Top 3 Dexters"
              loading={isLoading}
              items={(data?.by_dexter || []).slice(0, 3).map((r) => ({
                key: r.dexter || "",
                name: r.dexter || "Unassigned",
                sub: `${r.source_dc} · ${volLabel} ${fmtInt(leg === "REVERSE" ? r.ofp : r.ofd)}`,
                primary: fmtInt(r.task_count),
                href: `/dexters/${encodeURIComponent(r.dexter || "")}`,
              }))}
            />
            <Top3MiniCard
              title="Top 3 Agents"
              loading={isLoading}
              items={(data?.top_agents || []).slice(0, 3).map((a) => ({
                key: `${a.casper_fhr_id}-${a.agent_name}`,
                name: a.agent_name,
                sub: `${a.dexter} · F ${fmtInt(a.forward_task)}${(a.ofd ?? 0) > 0 ? `/${fmtInt(a.ofd)}` : ""}`,
                primary: fmtInt(a.total_task),
                href: agentProfileHref(a),
              }))}
            />
          </div>
          <SectionCard title="Daily Trend" subtitle={`Daily task volume and EI (/1k ${volLabel}) for this Category 3`} className="relative">
            <LoadingOverlay active={isLoading} message="Loading trend..." />
            <div className="h-[220px] sm:h-[250px]">
              <MultiLineChart
                labels={trendLabels}
                series={[
                  { label: "Tasks", data: trendTasks, color: "#4F46E5" },
                  { label: `EI (/1k ${volLabel})`, data: trendEi, color: "#0F766E" },
                ]}
              />
            </div>
          </SectionCard>
        </div>
      )}

      {tab === "regions" && (
        <SectionCard title={`Region-wise Breakdown (${fmtInt(data?.by_region?.length)})`} bodyClassName="p-0">
          <DataTable data={data?.by_region || []} columns={regionCols} initialSorting={[{ id: "task_count", desc: true }]} stickyFirstCol searchable defaultPageSize={20} loading={isLoading} fetching={isFetching} />
        </SectionCard>
      )}
      {tab === "cls" && (
        <SectionCard title={`CL-wise Breakdown (${fmtInt(data?.by_cl?.length)})`} bodyClassName="p-0">
          <DataTable data={data?.by_cl || []} columns={clCols} initialSorting={[{ id: "task_count", desc: true }]} stickyFirstCol searchable defaultPageSize={20} loading={isLoading} fetching={isFetching} />
        </SectionCard>
      )}
      {tab === "als" && (
        <SectionCard title={`AL-wise Breakdown (${fmtInt(data?.by_al?.length)})`} bodyClassName="p-0">
          <DataTable data={data?.by_al || []} columns={alCols} initialSorting={[{ id: "task_count", desc: true }]} stickyFirstCol searchable defaultPageSize={20} loading={isLoading} fetching={isFetching} />
        </SectionCard>
      )}
      {tab === "dcs" && (
        <SectionCard title={`Source DC (Hub-wise) Breakdown (${fmtInt(data?.by_source_dc?.length)})`} bodyClassName="p-0">
          <DataTable data={data?.by_source_dc || []} columns={dcCols} initialSorting={[{ id: "task_count", desc: true }]} stickyFirstCol searchable defaultPageSize={25} loading={isLoading} fetching={isFetching} />
        </SectionCard>
      )}
      {tab === "dexters" && (
        <SectionCard title={`Dexter-wise Breakdown (${fmtInt(data?.by_dexter?.length)})`} bodyClassName="p-0">
          <DataTable data={data?.by_dexter || []} columns={dexCols} initialSorting={[{ id: "task_count", desc: true }]} stickyFirstCol searchable defaultPageSize={25} loading={isLoading} fetching={isFetching} />
        </SectionCard>
      )}
      {tab === "agents" && (
        <SectionCard title={`Agent-wise Breakdown (${fmtInt(data?.top_agents?.length)})`} subtitle="Attributed agent task counts (no individual agent EI)" bodyClassName="p-0">
          <TopAgentsTable agents={data?.top_agents || []} showSourceDc showDexter defaultPageSize={25} loading={isLoading} fetching={isFetching} />
        </SectionCard>
      )}
      {tab === "tickets" && (
        <SectionCard title={`Tickets (${ticketsQuery.isLoading && !ticketsQuery.data ? "…" : fmtInt(rawCount)})`} subtitle="Recent tickets for this Category 3" bodyClassName="p-0">
          <RawTicketsTable
            rows={ticketsQuery.data?.rows || []}
            defaultPageSize={20}
            maxHeightClass="max-h-[540px]"
            loading={ticketsQuery.isLoading}
            fetching={ticketsQuery.isFetching}
          />
        </SectionCard>
      )}
    </div>
  );
}
