"use client";

import React, { useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowUpRight, FileSpreadsheet, X } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useEscalationMatrix } from "@/lib/api/hooks";
import { fmtDateSpan, fmtInt } from "@/lib/aggregation/math";
import { DataTable } from "@/components/data-table/DataTable";
import { LoadingOverlay, TaskMagCell } from "@/components/ui/Badges";

interface PivotCatItem {
  category_3: string;
  count: number;
  sharePct: number;
}

export function PivotModal() {
  const router = useRouter();
  const { pivotModal, closePivotModal, startDate, endDate, exportActiveXlsx, exportingXlsx, setFilter, resetAllFilters } =
    useWorkspace();

  const dim = pivotModal?.dimension || "dexter";
  const { data, isLoading, error } = useEscalationMatrix(dim, startDate, endDate, Boolean(pivotModal));

  useEffect(() => {
    if (!pivotModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closePivotModal();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pivotModal, closePivotModal]);

  const items = useMemo<PivotCatItem[]>(() => {
    if (!pivotModal || !data?.rows) return [];
    const match = data.rows.find((r) => r.entity === pivotModal.entity);
    if (!match?.counts) return [];
    const total = Number(match.total) || Object.values(match.counts).reduce((a, b) => a + (Number(b) || 0), 0);
    return Object.entries(match.counts)
      .filter(([, cnt]) => Number(cnt) > 0)
      .filter(([cat]) => !pivotModal.focusCat || cat === pivotModal.focusCat)
      .map(([cat, cnt]) => ({
        category_3: cat,
        count: Number(cnt),
        sharePct: total > 0 ? Number(((Number(cnt) / total) * 100).toFixed(2)) : 0,
      }))
      .sort((a, b) => b.count - a.count);
  }, [data, pivotModal]);

  const maxCount = useMemo(() => Math.max(1, ...items.map((i) => i.count)), [items]);
  const totalShown = useMemo(() => items.reduce((a, b) => a + b.count, 0), [items]);

  const columns = useMemo<ColumnDef<PivotCatItem, unknown>[]>(
    () => [
      {
        accessorKey: "category_3",
        header: "Category 3",
        cell: ({ getValue }) => <span className="font-semibold text-[var(--ink-primary)]">{String(getValue())}</span>,
      },
      {
        accessorKey: "count",
        header: () => <span className="block text-right">Tasks</span>,
        cell: ({ getValue }) => <TaskMagCell value={getValue() as number} max={maxCount} />,
      },
      {
        accessorKey: "sharePct",
        header: () => <span className="block text-right">Share %</span>,
        cell: ({ getValue }) => (
          <span className="block text-right font-mono-num text-[11.5px] text-[var(--ink-secondary)]">
            {Number(getValue()).toFixed(1)}%
          </span>
        ),
      },
      {
        id: "action",
        header: "",
        enableSorting: false,
        cell: ({ row }) => (
          <div className="text-right">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (!pivotModal) return;
                resetAllFilters();
                if (pivotModal.dimension === "region") setFilter("region", pivotModal.entity);
                else if (pivotModal.dimension === "cl") setFilter("cl", pivotModal.entity);
                else if (pivotModal.dimension === "al") setFilter("al", pivotModal.entity);
                else if (pivotModal.dimension === "source_dc") setFilter("source_dc", pivotModal.entity);
                else if (pivotModal.dimension === "dexter") setFilter("dexter", pivotModal.entity);
                setFilter("category_3", row.original.category_3);
                closePivotModal();
                router.push("/audit");
              }}
              className="inline-flex items-center gap-0.5 rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--accent)] hover:opacity-90 cursor-pointer"
            >
              Tickets <ArrowUpRight className="h-3 w-3" />
            </button>
          </div>
        ),
      },
    ],
    [maxCount, pivotModal, resetAllFilters, setFilter, closePivotModal, router]
  );

  if (!pivotModal) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]">
      <div className="absolute inset-0" onClick={closePivotModal} />
      <div className="relative z-10 flex max-h-[85vh] w-full max-w-[720px] flex-col rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-3.5 bg-[var(--bg-subtle)]/40">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="rounded bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--accent)] border border-[var(--accent-border)]">
                {pivotModal.dimension.replace("_", " ")}
              </span>
              <h2 className="text-[15px] font-extrabold text-[var(--ink-primary)] truncate">
                {pivotModal.entity}
              </h2>
            </div>
            <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
              {pivotModal.focusCat ? `Category: ${pivotModal.focusCat} · ` : "Full Category 3 breakdown · "}
              {fmtDateSpan(startDate, endDate)} · {fmtInt(totalShown)} tasks
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={exportingXlsx}
              onClick={() => {
                const entityScope: Record<string, string | undefined> = {
                  matrix_dimension: pivotModal.dimension,
                  category_3: pivotModal.focusCat,
                };
                if (
                  pivotModal.dimension === "region" ||
                  pivotModal.dimension === "cl" ||
                  pivotModal.dimension === "al" ||
                  pivotModal.dimension === "source_dc" ||
                  pivotModal.dimension === "dexter"
                ) {
                  entityScope[pivotModal.dimension] = pivotModal.entity;
                }
                exportActiveXlsx("pivot", entityScope);
              }}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--emerald)]" />
              Export XLSX
            </button>
            <button
              type="button"
              onClick={closePivotModal}
              className="rounded-md p-1 text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              aria-label="Close breakdown modal"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="relative flex-1 overflow-y-auto p-4">
          <LoadingOverlay active={isLoading} message="Loading matrix slice..." />
          {error && (
            <div className="rounded border border-[var(--rose-border)] bg-[var(--rose-soft)] p-3 text-[12px] text-[var(--rose)]">
              Failed to load breakdown: {String((error as Error)?.message || error)}
            </div>
          )}
          <DataTable
            data={items}
            columns={columns}
            defaultPageSize={15}
            maxHeightClass="max-h-[400px]"
            emptyText="No Category 3 counts recorded for this entity."
          />
        </div>
      </div>
    </div>
  );
}
