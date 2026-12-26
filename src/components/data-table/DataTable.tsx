"use client";

import React, { useMemo, useState } from "react";
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { fmtInt } from "@/lib/aggregation/math";

export interface ServerPaginationState {
  totalCount: number;
  pageIndex: number;
  pageSize: number;
  onPageChange: (pageIndex: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}

interface DataTableProps<T> {
  data: T[];
  columns: ColumnDef<T, unknown>[];
  initialSorting?: SortingState;
  defaultPageSize?: number;
  pageSizeOptions?: number[];
  serverPagination?: ServerPaginationState;
  disableSorting?: boolean;
  stickyFirstCol?: boolean;
  maxHeightClass?: string;
  emptyText?: string;
  onRowClick?: (row: T) => void;
  footerRow?: React.ReactNode;
}

export function DataTable<T>({
  data,
  columns,
  initialSorting = [],
  defaultPageSize = 25,
  pageSizeOptions,
  serverPagination,
  disableSorting = false,
  stickyFirstCol = false,
  maxHeightClass = "max-h-[420px]",
  emptyText = "No records match current filters.",
  onRowClick,
  footerRow,
}: DataTableProps<T>) {
  const [sorting, setSorting] = useState<SortingState>(initialSorting);
  const [clientPageSize, setClientPageSize] = useState<number>(defaultPageSize);
  const [clientPageIndex, setClientPageIndex] = useState<number>(0);

  const isServer = Boolean(serverPagination);
  const sortingEnabled = !disableSorting && !isServer;
  const pageSize = serverPagination ? serverPagination.pageSize : clientPageSize;
  const effectiveSize = Math.max(1, pageSize || defaultPageSize);
  const total = serverPagination ? serverPagination.totalCount : data.length;
  const pageCount = Math.max(1, Math.ceil(total / effectiveSize));
  const rawPageIndex = serverPagination ? serverPagination.pageIndex : clientPageIndex;
  const safePageIndex = Math.max(0, Math.min(rawPageIndex, pageCount - 1));

  const sizeOptions = useMemo(() => {
    const base = pageSizeOptions || (isServer ? [25, 50, 100, 200] : [15, 25, 50, 100, 200]);
    return Array.from(new Set([...base, effectiveSize])).sort((a, b) => a - b);
  }, [pageSizeOptions, isServer, effectiveSize]);

  const pagination = useMemo(
    () => ({
      pageIndex: isServer ? 0 : safePageIndex,
      pageSize: isServer ? Math.max(1, data.length) : effectiveSize,
    }),
    [isServer, safePageIndex, effectiveSize, data.length]
  );

  const table = useReactTable({
    data,
    columns,
    state: { sorting: sortingEnabled ? sorting : [], pagination },
    enableSorting: sortingEnabled,
    onSortingChange: (updater) => {
      if (!sortingEnabled) return;
      setSorting(updater);
      setClientPageIndex(0);
    },
    onPaginationChange: (updater) => {
      if (isServer) return;
      const next = typeof updater === "function" ? updater(pagination) : updater;
      setClientPageIndex(next.pageIndex);
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: sortingEnabled ? getSortedRowModel() : undefined,
    getPaginationRowModel: isServer ? undefined : getPaginationRowModel(),
  });

  const rows = table.getRowModel().rows;
  const startIdx = total && rows.length > 0 ? safePageIndex * effectiveSize + 1 : 0;
  const endIdx = total && rows.length > 0 ? Math.min(total, startIdx + rows.length - 1) : 0;

  const goToPage = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(nextIdx, pageCount - 1));
    if (serverPagination) serverPagination.onPageChange(clamped);
    else setClientPageIndex(clamped);
  };

  const changePageSize = (nextSize: number) => {
    if (serverPagination) {
      serverPagination.onPageSizeChange(nextSize);
      serverPagination.onPageChange(0);
    } else {
      setClientPageSize(nextSize);
      setClientPageIndex(0);
    }
  };

  return (
    <div className="flex flex-col">
      <div className={`w-full overflow-auto ${maxHeightClass}`}>
        <table className="w-full border-collapse text-[12.5px]">
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((header, idx) => {
                  const canSort = sortingEnabled && header.column.getCanSort();
                  const sorted = sortingEnabled ? header.column.getIsSorted() : false;
                  const meta = header.column.columnDef.meta as { numeric?: boolean } | undefined;
                  const stickyCls =
                    stickyFirstCol && idx === 0
                      ? "sticky left-0 z-20 border-r border-[var(--border-hairline)]"
                      : "";
                  return (
                    <th
                      key={header.id}
                      onClick={canSort ? header.column.getToggleSortingHandler() : undefined}
                      className={`sticky top-0 z-10 h-9 whitespace-nowrap border-b border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-[11.5px] font-bold select-none ${
                        meta?.numeric ? "text-right" : "text-left"
                      } ${canSort ? "cursor-pointer hover:text-[var(--accent)]" : ""} ${
                        sorted ? "text-[var(--accent)]" : "text-[var(--ink-primary)]"
                      } ${stickyCls}`}
                    >
                      <span className="inline-flex items-center gap-1">
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {canSort && (
                          <span className="opacity-60">
                            {sorted === "asc" ? (
                              <ArrowUp className="h-3 w-3 text-[var(--accent)]" />
                            ) : sorted === "desc" ? (
                              <ArrowDown className="h-3 w-3 text-[var(--accent)]" />
                            ) : (
                              <ArrowUpDown className="h-2.5 w-2.5" />
                            )}
                          </span>
                        )}
                      </span>
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="py-10 text-center text-[12.5px] text-[var(--ink-muted)]">
                  {emptyText}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr
                  key={row.id}
                  onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                  className={`border-b border-[var(--border-soft)] last:border-b-0 even:bg-[var(--bg-subtle)]/30 transition-colors ${
                    onRowClick
                      ? "cursor-pointer hover:bg-[var(--accent-soft)] hover:shadow-[inset_2px_0_0_var(--accent)]"
                      : "hover:bg-[var(--accent-soft)]/50"
                  }`}
                >
                  {row.getVisibleCells().map((cell, idx) => {
                    const meta = cell.column.columnDef.meta as { numeric?: boolean } | undefined;
                    const stickyCls =
                      stickyFirstCol && idx === 0
                        ? "sticky left-0 z-[5] bg-[var(--bg-surface)] border-r border-[var(--border-hairline)]"
                        : "";
                    return (
                      <td
                        key={cell.id}
                        className={`h-9 whitespace-nowrap px-3 text-[var(--ink-primary)] ${
                          meta?.numeric ? "text-right font-mono-num" : "text-left"
                        } ${stickyCls}`}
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
      </div>

      {/* Unified Pagination Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 px-3 py-2 text-[12px] text-[var(--ink-muted)]">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono-num">
            {total && endIdx > 0
              ? `Showing ${fmtInt(startIdx)}–${fmtInt(endIdx)} of ${fmtInt(total)}`
              : "Showing 0 of 0"}
          </span>
          <label className="inline-flex items-center gap-1.5">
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

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={safePageIndex <= 0}
            onClick={() => goToPage(0)}
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-40"
            title="First page"
            aria-label="First page"
          >
            <ChevronsLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={safePageIndex <= 0}
            onClick={() => goToPage(safePageIndex - 1)}
            className="inline-flex h-7 cursor-pointer items-center gap-0.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-[12px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Prev
          </button>
          <span className="px-2.5 font-mono-num text-[12px] font-bold text-[var(--ink-primary)]">
            {safePageIndex + 1} / {pageCount}
          </span>
          <button
            type="button"
            disabled={safePageIndex >= pageCount - 1}
            onClick={() => goToPage(safePageIndex + 1)}
            className="inline-flex h-7 cursor-pointer items-center gap-0.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 text-[12px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            Next <ChevronRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={safePageIndex >= pageCount - 1}
            onClick={() => goToPage(pageCount - 1)}
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-40"
            title="Last page"
            aria-label="Last page"
          >
            <ChevronsRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
