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

interface DataTableProps<T> {
  data: T[];
  columns: ColumnDef<T, unknown>[];
  initialSorting?: SortingState;
  defaultPageSize?: number;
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
  stickyFirstCol = false,
  maxHeightClass = "max-h-[380px]",
  emptyText = "No records match current filters.",
  onRowClick,
  footerRow,
}: DataTableProps<T>) {
  const [sorting, setSorting] = useState<SortingState>(initialSorting);
  const [pageSize, setPageSize] = useState<number>(defaultPageSize);
  const [pageIndex, setPageIndex] = useState<number>(0);

  const effectiveSize = pageSize === 0 ? Math.max(1, data.length) : pageSize;

  const pagination = useMemo(
    () => ({
      pageIndex: Math.min(pageIndex, Math.max(0, Math.ceil(data.length / effectiveSize) - 1)),
      pageSize: effectiveSize,
    }),
    [pageIndex, effectiveSize, data.length]
  );

  const table = useReactTable({
    data,
    columns,
    state: { sorting, pagination },
    onSortingChange: (updater) => {
      setSorting(updater);
      setPageIndex(0);
    },
    onPaginationChange: (updater) => {
      const next = typeof updater === "function" ? updater(pagination) : updater;
      setPageIndex(next.pageIndex);
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const rows = table.getRowModel().rows;
  const total = data.length;
  const pageCount = Math.max(1, table.getPageCount());
  const startIdx = total ? pagination.pageIndex * effectiveSize + 1 : 0;
  const endIdx = Math.min(total, startIdx + rows.length - 1);

  return (
    <div className="flex flex-col">
      <div className={`w-full overflow-auto ${maxHeightClass}`}>
        <table className="w-full border-collapse text-[11.5px]">
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((header, idx) => {
                  const canSort = header.column.getCanSort();
                  const sorted = header.column.getIsSorted();
                  const meta = header.column.columnDef.meta as { numeric?: boolean } | undefined;
                  const stickyCls =
                    stickyFirstCol && idx === 0
                      ? "sticky left-0 z-20 border-r border-[var(--border-hairline)]"
                      : "";
                  return (
                    <th
                      key={header.id}
                      onClick={canSort ? header.column.getToggleSortingHandler() : undefined}
                      className={`sticky top-0 z-10 h-8 whitespace-nowrap border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 text-[10.5px] font-semibold select-none ${
                        meta?.numeric ? "text-right" : "text-left"
                      } ${canSort ? "cursor-pointer hover:text-[var(--ink-primary)]" : ""} ${
                        sorted ? "text-[var(--accent)]" : "text-[var(--ink-secondary)]"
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
                <td colSpan={columns.length} className="py-8 text-center text-xs text-[var(--ink-muted)]">
                  {emptyText}
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr
                  key={row.id}
                  onClick={onRowClick ? () => onRowClick(row.original) : undefined}
                  className={`border-b border-[var(--border-soft)] last:border-b-0 transition-colors ${
                    onRowClick
                      ? "cursor-pointer hover:bg-[var(--accent-soft)] hover:shadow-[inset_2px_0_0_var(--accent)]"
                      : "hover:bg-[var(--bg-subtle)]/50"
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
                        className={`h-8 whitespace-nowrap px-2.5 text-[var(--ink-primary)] ${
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

      {/* Unified Compact Pagination */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 px-3 py-1.5 font-mono-num text-[10.5px] text-[var(--ink-muted)]">
        <div className="flex items-center gap-3">
          <span>
            {total ? `Showing ${fmtInt(startIdx)}–${fmtInt(endIdx)} of ${fmtInt(total)}` : "Showing 0 of 0"}
          </span>
          <label className="inline-flex items-center gap-1">
            Rows
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPageIndex(0);
              }}
              className="h-5 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1 text-[10.5px] text-[var(--ink-primary)] cursor-pointer"
            >
              {[15, 25, 50, 100, 0].map((v) => (
                <option key={v} value={v}>
                  {v === 0 ? "All" : v}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={pagination.pageIndex <= 0}
            onClick={() => setPageIndex(0)}
            className="inline-flex h-5 w-6 items-center justify-center rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            title="First page"
          >
            <ChevronsLeft className="h-3 w-3" />
          </button>
          <button
            type="button"
            disabled={pagination.pageIndex <= 0}
            onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
            className="inline-flex h-5 items-center gap-0.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 text-[10.5px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronLeft className="h-3 w-3" /> Prev
          </button>
          <span className="px-2 font-bold text-[var(--ink-primary)]">
            {pagination.pageIndex + 1} / {pageCount}
          </span>
          <button
            type="button"
            disabled={pagination.pageIndex >= pageCount - 1}
            onClick={() => setPageIndex((p) => Math.min(pageCount - 1, p + 1))}
            className="inline-flex h-5 items-center gap-0.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 text-[10.5px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            Next <ChevronRight className="h-3 w-3" />
          </button>
          <button
            type="button"
            disabled={pagination.pageIndex >= pageCount - 1}
            onClick={() => setPageIndex(pageCount - 1)}
            className="inline-flex h-5 w-6 items-center justify-center rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            title="Last page"
          >
            <ChevronsRight className="h-3 w-3" />
          </button>
        </div>
      </div>
    </div>
  );
}
