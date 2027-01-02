"use client";

import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Loader2,
  Search,
  X,
} from "lucide-react";
import { fmtInt } from "@/lib/aggregation/math";

export interface ServerPaginationState {
  totalCount: number;
  pageIndex: number;
  pageSize: number;
  onPageChange: (pageIndex: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}

export interface ServerInfiniteState {
  totalCount: number;
  hasMore: boolean;
  isLoadingMore: boolean;
  onLoadMore: () => void;
}

interface DataTableProps<T> {
  data: T[];
  columns: ColumnDef<T, unknown>[];
  initialSorting?: SortingState;
  defaultPageSize?: number;
  pageSizeOptions?: number[];
  serverPagination?: ServerPaginationState;
  serverInfinite?: ServerInfiniteState;
  initialVisibleRows?: number;
  loadMoreStep?: number;
  disableSorting?: boolean;
  stickyFirstCol?: boolean;
  stickyLeftCount?: 1 | 2;
  stickyLastCol?: boolean;
  maxHeightClass?: string;
  emptyText?: string;
  onRowClick?: (row: T) => void;
  footerRow?: React.ReactNode;
  searchable?: boolean;
  searchPlaceholder?: string;
  toolbarExtra?: React.ReactNode;
  loading?: boolean;
  fetching?: boolean;
  skeletonRows?: number;
}

function rowMatchesQuery<T>(row: T, needle: string): boolean {
  if (!row || typeof row !== "object") return String(row ?? "").toLowerCase().includes(needle);
  const values = Object.values(row as Record<string, unknown>);
  for (let i = 0; i < values.length; i += 1) {
    const v = values[i];
    if (v === null || v === undefined) continue;
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
      if (String(v).toLowerCase().includes(needle)) return true;
    } else if (Array.isArray(v)) {
      if (v.some((item) => typeof item === "string" && item.toLowerCase().includes(needle))) return true;
    }
  }
  return false;
}

const STICKY_COL0_SINGLE_CLS =
  "sticky left-0 z-30 border-r border-r-[var(--border-hairline)] shadow-[3px_0_8px_-3px_rgba(15,23,42,0.12)]";
const STICKY_COL0_DUAL_SIZE_CLS =
  "w-[116px] min-w-[116px] max-w-[116px] sm:w-[138px] sm:min-w-[138px] sm:max-w-[138px]";
const STICKY_COL1_DUAL_SIZE_CLS =
  "w-[86px] min-w-[86px] max-w-[86px] sm:w-[104px] sm:min-w-[104px] sm:max-w-[104px]";
const STICKY_COL0_DUAL_CLS = `sticky left-0 ${STICKY_COL0_DUAL_SIZE_CLS} border-r border-r-[var(--border-hairline)]`;
const STICKY_COL1_DUAL_CLS = `sticky left-[116px] sm:left-[138px] ${STICKY_COL1_DUAL_SIZE_CLS} border-r-2 border-r-[var(--border-strong)] shadow-[3px_0_8px_-3px_rgba(15,23,42,0.12)]`;

export function DataTable<T>({
  data,
  columns,
  initialSorting = [],
  defaultPageSize = 25,
  pageSizeOptions,
  serverPagination,
  serverInfinite,
  initialVisibleRows = 15,
  loadMoreStep = 30,
  disableSorting = false,
  stickyFirstCol = false,
  stickyLeftCount,
  stickyLastCol = false,
  maxHeightClass = "max-h-[460px]",
  emptyText = "No records match current filters.",
  onRowClick,
  footerRow,
  searchable = false,
  searchPlaceholder = "Search rows...",
  toolbarExtra,
  loading = false,
  fetching = false,
  skeletonRows = 8,
}: DataTableProps<T>) {
  const [sorting, setSorting] = useState<SortingState>(initialSorting);
  const [visibleCount, setVisibleCount] = useState<number>(initialVisibleRows);
  const [isLoadingMoreLocal, setIsLoadingMoreLocal] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const deferredSearchQuery = useDeferredValue(searchQuery);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const loadMoreTimerRef = useRef<number | null>(null);

  const isServerPaginated = Boolean(serverPagination);
  const isServerInfinite = Boolean(serverInfinite);
  const isServer = isServerPaginated || isServerInfinite;
  const isInfinite = !isServerPaginated;
  const resolvedStickyLeftCount = stickyLeftCount ?? (stickyFirstCol ? 1 : 0);

  const filteredData = useMemo(() => {
    if (!searchable || isServer) return data;
    const needle = deferredSearchQuery.trim().toLowerCase();
    if (!needle) return data;
    return data.filter((r) => rowMatchesQuery(r, needle));
  }, [data, searchable, isServer, deferredSearchQuery]);

  const sortingEnabled = !disableSorting && !isServer;

  // Reset visible chunk cleanly on search, sorting, or initialVisibleRows changes
  useEffect(() => {
    if (loadMoreTimerRef.current !== null) {
      window.clearTimeout(loadMoreTimerRef.current);
      loadMoreTimerRef.current = null;
    }
    setIsLoadingMoreLocal(false);
    setVisibleCount(initialVisibleRows);
  }, [deferredSearchQuery, sorting, initialVisibleRows]);

  // Cleanup pending local load-more timeout on unmount
  useEffect(() => {
    return () => {
      if (loadMoreTimerRef.current !== null) {
        window.clearTimeout(loadMoreTimerRef.current);
        loadMoreTimerRef.current = null;
      }
    };
  }, []);

  const table = useReactTable({
    data: filteredData,
    columns,
    state: { sorting: sortingEnabled ? sorting : [] },
    enableSorting: sortingEnabled,
    onSortingChange: (updater) => {
      if (!sortingEnabled) return;
      setSorting(updater);
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: sortingEnabled ? getSortedRowModel() : undefined,
  });

  const allRows = table.getRowModel().rows;
  const clampedVisibleCount = Math.min(visibleCount, allRows.length);
  const rows = isServerPaginated || isServerInfinite ? allRows : allRows.slice(0, clampedVisibleCount);

  const total = isServerPaginated
    ? serverPagination!.totalCount
    : isServerInfinite
      ? serverInfinite!.totalCount
      : filteredData.length;
  const displayedCount = rows.length;
  const hasMore = isServerInfinite
    ? serverInfinite!.hasMore
    : !isServerPaginated
      ? displayedCount < allRows.length
      : false;
  const isLoadingMore = isServerInfinite ? serverInfinite!.isLoadingMore : isLoadingMoreLocal;

  const triggerLoadMore = useCallback(() => {
    if (loading || fetching) return;
    if (isServerInfinite && serverInfinite) {
      if (serverInfinite.hasMore && !serverInfinite.isLoadingMore) {
        serverInfinite.onLoadMore();
      }
      return;
    }
    if (!isServerPaginated && !isLoadingMoreLocal && clampedVisibleCount < allRows.length) {
      setIsLoadingMoreLocal(true);
      if (loadMoreTimerRef.current !== null) {
        window.clearTimeout(loadMoreTimerRef.current);
      }
      loadMoreTimerRef.current = window.setTimeout(() => {
        setVisibleCount((prev) => prev + loadMoreStep);
        setIsLoadingMoreLocal(false);
        loadMoreTimerRef.current = null;
      }, 150);
    }
  }, [
    loading,
    fetching,
    isServerInfinite,
    serverInfinite,
    isServerPaginated,
    isLoadingMoreLocal,
    clampedVisibleCount,
    allRows.length,
    loadMoreStep,
  ]);

  useEffect(() => {
    if (!isInfinite || !hasMore || total <= 0) return;
    const root = scrollContainerRef.current;
    const sentinel = sentinelRef.current;
    if (!root || !sentinel) return;
    if (typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return;
        triggerLoadMore();
      },
      { root, rootMargin: "160px" }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [isInfinite, hasMore, total, displayedCount, triggerLoadMore]);

  // Legacy serverPagination computed values
  const pageSize = serverPagination ? serverPagination.pageSize : defaultPageSize;
  const effectiveSize = Math.max(1, pageSize || defaultPageSize);
  const pageCount = Math.max(1, Math.ceil(total / effectiveSize));
  const safePageIndex = Math.max(0, Math.min(serverPagination ? serverPagination.pageIndex : 0, pageCount - 1));
  const sizeOptions = useMemo(() => {
    const base = pageSizeOptions || [25, 50, 100, 200];
    return Array.from(new Set([...base, effectiveSize])).sort((a, b) => a - b);
  }, [pageSizeOptions, effectiveSize]);
  const startIdx = total && rows.length > 0 ? safePageIndex * effectiveSize + 1 : 0;
  const endIdx = total && rows.length > 0 ? Math.min(total, startIdx + rows.length - 1) : 0;

  const goToPage = (nextIdx: number) => {
    if (!serverPagination) return;
    serverPagination.onPageChange(Math.max(0, Math.min(nextIdx, pageCount - 1)));
  };

  const changePageSize = (nextSize: number) => {
    if (!serverPagination) return;
    serverPagination.onPageSizeChange(nextSize);
    serverPagination.onPageChange(0);
  };

  return (
    <div className="relative flex w-full min-w-0 max-w-full flex-col overflow-hidden">
      {(loading || fetching) && (
        <div
          role="status"
          aria-live="polite"
          aria-label="Loading table data"
          className="pointer-events-none h-[2.5px] w-full overflow-hidden bg-[var(--accent-soft)]"
        >
          <div className="h-full w-1/3 animate-[navSlide_1.1s_ease-in-out_infinite] rounded-full bg-[var(--accent)]" />
        </div>
      )}
      {(searchable || toolbarExtra) && (
        <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-[var(--border-soft)] bg-[var(--bg-subtle)]/30 px-2.5 py-1.5 sm:px-3">
          <div className="flex flex-wrap items-center gap-1.5">{toolbarExtra}</div>
          {searchable && !isServer && (
            <label className="relative flex w-full items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-[11.5px] focus-within:border-[var(--accent)] sm:w-auto sm:min-w-[200px]">
              <Search className="mr-1.5 h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                }}
                placeholder={searchPlaceholder}
                className="w-full bg-transparent text-[12px] text-[var(--ink-primary)] placeholder:text-[var(--ink-faint)] focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                  }}
                  aria-label="Clear table search"
                  className="ml-1 cursor-pointer text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </label>
          )}
        </div>
      )}

      <div className="relative w-full min-w-0 overflow-hidden">
        {(loading || fetching) && rows.length > 0 && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[var(--bg-surface)]/75 backdrop-blur-[1.5px]"
          >
            <div className="flex items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2 text-[12px] font-bold text-[var(--ink-primary)] shadow-md">
              <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
              <span>Loading records...</span>
            </div>
          </div>
        )}
        <div ref={scrollContainerRef} className={`w-full max-w-full overflow-auto overscroll-x-contain ${maxHeightClass}`}>
        <table className="w-full border-collapse text-[12px]">
          <thead>
            {table.getHeaderGroups().map((hg, hgIdx, hgArr) => {
              const isGrouped = hgArr.length > 1;
              const isGroupRow = isGrouped && hgIdx < hgArr.length - 1;
              return (
                <tr key={hg.id}>
                  {hg.headers.map((header, idx, arr) => {
                    const isLastCol = idx === arr.length - 1;
                    if (header.isPlaceholder) {
                      const isStickyFirst = resolvedStickyLeftCount >= 1 && idx === 0 && header.colSpan === 1;
                      const isStickySecond = resolvedStickyLeftCount === 2 && idx === 1 && header.colSpan === 1;
                      const stickyCls = isStickyFirst
                        ? resolvedStickyLeftCount === 2
                          ? `z-30 ${STICKY_COL0_DUAL_CLS}`
                          : STICKY_COL0_SINGLE_CLS
                        : isStickySecond
                          ? `z-30 ${STICKY_COL1_DUAL_CLS}`
                          : stickyLastCol && isLastCol && header.colSpan === 1
                            ? "sticky right-0 z-30 border-l-2 border-l-[var(--border-strong)] shadow-[-3px_0_8px_-3px_rgba(15,23,42,0.12)]"
                            : "border-r border-r-[var(--border-hairline)]/70 last:border-r-0";
                      return (
                        <th
                          key={header.id}
                          colSpan={header.colSpan}
                          className={`sticky top-0 ${stickyCls.includes("z-30") ? "" : "z-10"} h-7 border-b border-b-[var(--border-hairline)] bg-[var(--bg-subtle)] ${stickyCls.includes("sticky ") ? "px-2.5" : "px-1.5"} ${stickyCls}`}
                        />
                      );
                    }
                    const canSort = !isGroupRow && sortingEnabled && header.column.getCanSort();
                    const sorted = !isGroupRow && sortingEnabled ? header.column.getIsSorted() : false;
                    const meta = header.column.columnDef.meta as {
                      numeric?: boolean;
                      groupStart?: boolean;
                      groupHeader?: boolean;
                      groupBg?: string;
                    } | undefined;
                    const isStickyFirst = resolvedStickyLeftCount >= 1 && idx === 0 && !isGroupRow;
                    const isStickySecond = resolvedStickyLeftCount === 2 && idx === 1 && !isGroupRow;
                    const isStickyLast = stickyLastCol && isLastCol && !isGroupRow;
                    const stickyCls = isStickyFirst
                      ? resolvedStickyLeftCount === 2
                        ? `z-30 ${STICKY_COL0_DUAL_CLS}`
                        : STICKY_COL0_SINGLE_CLS
                      : isStickySecond
                        ? `z-30 ${STICKY_COL1_DUAL_CLS}`
                        : isStickyLast
                          ? "sticky right-0 z-30 border-l-2 border-l-[var(--border-strong)] shadow-[-3px_0_8px_-3px_rgba(15,23,42,0.12)]"
                          : "";
                    const colDividerCls =
                      !isGroupRow && !isStickyFirst && !isStickySecond
                        ? "border-r border-r-[var(--border-hairline)]/70 last:border-r-0"
                        : "";
                    const isGroupBoundary = Boolean(
                      meta?.groupStart || (isGroupRow && (meta?.groupHeader || idx > 0))
                    );
                    const groupBorderCls = isGroupBoundary
                      ? "border-l-2 border-l-[var(--border-strong)]"
                      : "";
                    const topCls = isGrouped && !isGroupRow ? "top-[28px]" : "top-0";
                    const bgCls = isGroupRow
                      ? (meta?.groupBg || "bg-[var(--bg-canvas)]")
                      : "bg-[var(--bg-subtle)]";
                    const padCls = stickyCls ? "px-2.5" : "px-1.5";
                    return (
                      <th
                        key={header.id}
                        colSpan={header.colSpan}
                        onClick={canSort ? header.column.getToggleSortingHandler() : undefined}
                        className={`group/th sticky ${topCls} ${stickyCls ? "" : "z-10"} ${isGroupRow ? "h-7 text-[10.5px] tracking-wide" : "h-8 text-[10px] tracking-normal"} whitespace-nowrap ${
                          isGroupRow
                            ? "border-b border-b-[var(--border-hairline)]"
                            : "border-b-2 border-b-[var(--border-strong)]"
                        } ${bgCls} ${padCls} font-bold uppercase select-none text-center ${
                          canSort ? "cursor-pointer hover:text-[var(--accent)]" : ""
                        } ${
                          sorted ? "text-[var(--accent)]" : "text-[var(--ink-secondary)]"
                        } ${colDividerCls} ${groupBorderCls} ${stickyCls}`}
                      >
                        <span className="inline-flex items-center justify-center gap-0.5">
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {canSort && sorted && (
                            <span className="inline-flex shrink-0 opacity-95">
                              {sorted === "asc" ? (
                                <ArrowUp className="h-2.5 w-2.5 text-[var(--accent)]" />
                              ) : (
                                <ArrowDown className="h-2.5 w-2.5 text-[var(--accent)]" />
                              )}
                            </span>
                          )}
                        </span>
                        {canSort && !sorted && (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute right-0.5 top-0.5 inline-flex rounded-sm bg-[var(--bg-subtle)] p-px text-[var(--accent)] opacity-0 transition-opacity group-hover/th:opacity-75"
                          >
                            <ArrowUpDown className="h-2.5 w-2.5" />
                          </span>
                        )}
                      </th>
                    );
                  })}
                </tr>
              );
            })}
          </thead>
          <tbody className={fetching && !loading && rows.length > 0 ? "opacity-65 transition-opacity" : "transition-opacity"}>
            {loading && rows.length === 0 ? (
              Array.from({ length: skeletonRows }).map((_, rIdx) => (
                <tr key={`sk-${rIdx}`} className="group/row border-b border-b-[var(--border-hairline)] last:border-b-0 odd:bg-[var(--bg-surface)] even:bg-[var(--bg-subtle)]/45">
                  {table.getAllLeafColumns().map((col, cIdx) => {
                    const meta = col.columnDef.meta as { numeric?: boolean; groupStart?: boolean } | undefined;
                    const isSkDualFirst = resolvedStickyLeftCount === 2 && cIdx === 0;
                    const isSkDualSecond = resolvedStickyLeftCount === 2 && cIdx === 1;
                    const skStickyBgCls =
                      "group-odd/row:bg-[var(--bg-surface)] group-even/row:bg-[color-mix(in_srgb,var(--bg-subtle)_45%,var(--bg-surface))]";
                    const skStickyCls = isSkDualFirst
                      ? `z-[5] ${skStickyBgCls} ${STICKY_COL0_DUAL_CLS}`
                      : isSkDualSecond
                        ? `z-[5] ${skStickyBgCls} ${STICKY_COL1_DUAL_CLS}`
                        : "";
                    const skDividerCls = !isSkDualFirst && !isSkDualSecond
                      ? "border-r border-r-[var(--border-hairline)]/70 last:border-r-0"
                      : "";
                    const skPadCls = skStickyCls ? "px-2.5" : "px-1.5";
                    return (
                      <td
                        key={`sk-${rIdx}-${cIdx}`}
                        className={`h-8 ${skPadCls} ${skDividerCls} ${
                          meta?.groupStart ? "border-l-2 border-l-[var(--border-strong)]" : ""
                        } ${skStickyCls}`}
                      >
                        <div
                          className={`h-3.5 animate-pulse rounded bg-[var(--bg-subtle)] ${
                            meta?.numeric
                              ? "mx-auto w-12"
                              : isSkDualFirst
                                ? "w-20 sm:w-24"
                                : isSkDualSecond
                                  ? "w-14 sm:w-16"
                                  : cIdx === 0
                                    ? "w-28"
                                    : "w-20"
                          }`}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={table.getAllLeafColumns().length} className="px-4 py-10 text-center text-[12.5px] text-[var(--ink-muted)]">
                  {searchQuery.trim() ? `No matches for "${searchQuery.trim()}".` : emptyText}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr
                  key={row.id}
                  onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                  className={`group/row border-b border-b-[var(--border-hairline)] last:border-b-0 odd:bg-[var(--bg-surface)] even:bg-[var(--bg-subtle)]/45 transition-colors hover:bg-[color-mix(in_srgb,var(--accent)_12%,var(--bg-surface))] ${
                    onRowClick
                      ? "cursor-pointer hover:shadow-[inset_2px_0_0_var(--accent)]"
                      : ""
                  }`}
                >
                  {row.getVisibleCells().map((cell, idx, arr) => {
                    const isLastCol = idx === arr.length - 1;
                    const meta = cell.column.columnDef.meta as { numeric?: boolean; groupStart?: boolean } | undefined;
                    const isStickyFirst = resolvedStickyLeftCount >= 1 && idx === 0;
                    const isStickySecond = resolvedStickyLeftCount === 2 && idx === 1;
                    const isStickyLast = stickyLastCol && isLastCol;
                    const stickyBgCls =
                      "group-odd/row:bg-[var(--bg-surface)] group-even/row:bg-[color-mix(in_srgb,var(--bg-subtle)_45%,var(--bg-surface))] group-hover/row:bg-[color-mix(in_srgb,var(--accent)_12%,var(--bg-surface))] transition-colors";
                    const stickyCls = isStickyFirst
                      ? resolvedStickyLeftCount === 2
                        ? `z-[5] ${stickyBgCls} ${STICKY_COL0_DUAL_CLS}`
                        : `sticky left-0 z-[5] ${stickyBgCls} border-r border-r-[var(--border-hairline)] shadow-[3px_0_8px_-3px_rgba(15,23,42,0.12)]`
                      : isStickySecond
                        ? `z-[5] ${stickyBgCls} ${STICKY_COL1_DUAL_CLS}`
                        : isStickyLast
                          ? `sticky right-0 z-[5] ${stickyBgCls} border-l-2 border-l-[var(--border-strong)] shadow-[-3px_0_8px_-3px_rgba(15,23,42,0.12)]`
                          : "";
                    const colDividerCls = !isStickyFirst && !isStickySecond
                      ? "border-r border-r-[var(--border-hairline)]/70 last:border-r-0"
                      : "";
                    const groupBorderCls = meta?.groupStart ? "border-l-2 border-l-[var(--border-strong)]" : "";
                    const padCls = stickyCls ? "px-2.5" : "px-1.5";
                    return (
                      <td
                        key={cell.id}
                        className={`h-8 whitespace-nowrap border-b border-b-[var(--border-hairline)] group-last/row:border-b-0 ${padCls} text-[var(--ink-primary)] ${
                          meta?.numeric ? "text-center font-mono-num" : "text-left"
                        } ${colDividerCls} ${groupBorderCls} ${stickyCls}`}
                      >
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
          {footerRow && total > 0 && (
            <tfoot className="sticky bottom-0 z-10 border-t border-[var(--border-strong)] bg-[var(--bg-subtle)] font-bold">
              {footerRow}
            </tfoot>
          )}
        </table>
        {isInfinite && total > 0 && (
          <div
            ref={sentinelRef}
            className="flex min-h-[1px] w-full items-center justify-center"
            aria-hidden={!isLoadingMore}
          >
            {isLoadingMore && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center gap-1.5 py-2 text-[11px] font-semibold text-[var(--ink-muted)]"
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" />
                <span>Loading more…</span>
              </div>
            )}
          </div>
        )}
      </div>
      </div>

      {/* Footer: Legacy serverPagination OR sleek infinite-scroll status bar */}
      {isServerPaginated ? (
        <div className="flex flex-col gap-1.5 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 px-2.5 py-1.5 text-[11px] text-[var(--ink-muted)] sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-start">
            <span className="font-mono-num text-[11.5px] sm:text-[12px]">
              {total && endIdx > 0
                ? `Showing ${fmtInt(startIdx)}–${fmtInt(endIdx)} of ${fmtInt(total)}`
                : "Showing 0 of 0"}
            </span>
            <label className="inline-flex items-center gap-1.5 text-[11.5px] sm:text-[12px]">
              <span>Rows</span>
              <select
                value={effectiveSize}
                onChange={(e) => changePageSize(Number(e.target.value))}
                className="h-7 cursor-pointer rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 font-mono-num text-[12px] text-[var(--ink-primary)] focus:border-[var(--accent)] focus:outline-none"
              >
                {sizeOptions.map((v) => (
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
              disabled={safePageIndex <= 0}
              onClick={() => goToPage(0)}
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-55"
              title="First page"
              aria-label="First page"
            >
              <ChevronsLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={safePageIndex <= 0}
              onClick={() => goToPage(safePageIndex - 1)}
              className="inline-flex h-7 cursor-pointer items-center gap-0.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-[12px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-55"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Prev</span>
            </button>
            <span className="min-w-[54px] px-2 text-center font-mono-num text-[12px] font-bold text-[var(--ink-primary)]">
              {safePageIndex + 1} / {pageCount}
            </span>
            <button
              type="button"
              disabled={safePageIndex >= pageCount - 1}
              onClick={() => goToPage(safePageIndex + 1)}
              className="inline-flex h-7 cursor-pointer items-center gap-0.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-[12px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-55"
            >
              <span className="hidden sm:inline">Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={safePageIndex >= pageCount - 1}
              onClick={() => goToPage(pageCount - 1)}
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-55"
              title="Last page"
              aria-label="Last page"
            >
              <ChevronsRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 px-2.5 py-1.5 text-[11px] text-[var(--ink-muted)] sm:px-3">
          <span className="font-mono-num text-[11.5px]">
            Showing {fmtInt(displayedCount)} of {fmtInt(total)}
          </span>
          <div className="flex items-center gap-2">
            {isLoadingMore ? (
              <span
                role="status"
                aria-live="polite"
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--accent)]"
              >
                <Loader2 className="h-3 w-3 animate-spin" />
                <span>Loading more…</span>
              </span>
            ) : hasMore ? (
              <button
                type="button"
                disabled={loading || fetching}
                onClick={triggerLoadMore}
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-secondary)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-55"
              >
                Scroll for more
              </button>
            ) : total > 0 ? (
              <span className="text-[11px] font-medium text-[var(--ink-faint)]">All loaded</span>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
