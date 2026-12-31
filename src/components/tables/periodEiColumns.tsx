"use client";

import React from "react";
import type { ColumnDef } from "@tanstack/react-table";
import {
  FWD_EI_THRESHOLD,
  REV_EI_THRESHOLD,
  type PeriodEiCell,
  type PeriodEiEntity,
} from "@/lib/contracts/escalation";
import { fmtEI, fmtInt, fmtShortYmd } from "@/lib/aggregation/math";

const numMeta = { numeric: true } as const;

export type PeriodKey = "today" | "yesterday" | "this_week" | "prev_week";

export const PERIOD_DEFS: Array<{ key: PeriodKey; label: string }> = [
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "this_week", label: "This Week" },
  { key: "prev_week", label: "Prev Week" },
];

/** Clean pill badge for Category 3 share percentage so it never runs into counts. */
export function SharePill({ value }: { value: number | null | undefined }) {
  const num = Number(value || 0);
  return (
    <span className="inline-flex items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono-num text-[10.5px] font-bold leading-none text-[var(--ink-secondary)]">
      {num.toFixed(2)}%
    </span>
  );
}

/** Stacked Fwd / Rev EI cell for a single period window (Today / Yesterday / This Week / Prev Week). */
export function StackedPeriodEiCell({ cell }: { cell?: PeriodEiCell | null }) {
  if (!cell || ((cell.ofd ?? 0) <= 0 && (cell.ofp ?? 0) <= 0 && (cell.fwd ?? 0) <= 0 && (cell.rev ?? 0) <= 0)) {
    return <span className="font-mono-num text-[10.5px] text-[var(--ink-faint)]">—</span>;
  }
  const fwdBreach = cell.fwd_ei !== null && cell.fwd_ei !== undefined && cell.fwd_ei > FWD_EI_THRESHOLD;
  const revBreach = cell.rev_ei !== null && cell.rev_ei !== undefined && cell.rev_ei > REV_EI_THRESHOLD;
  const title = `Fwd: ${fmtInt(cell.fwd)}/${fmtInt(cell.ofd)} (${fmtEI(cell.fwd_ei)}) · Rev: ${fmtInt(cell.rev)}/${fmtInt(cell.ofp)} (${fmtEI(cell.rev_ei)})`;

  return (
    <div className="inline-flex flex-col items-end font-mono-num text-[10.5px] font-extrabold leading-[1.2]" title={title}>
      <span className={fwdBreach ? "text-[var(--rose)]" : "text-[#4F46E5] dark:text-[#818CF8]"}>
        F {cell.ofd > 0 ? fmtEI(cell.fwd_ei) : "—"}
      </span>
      <span className={revBreach ? "text-[var(--rose)]" : "text-[#0F766E] dark:text-[#2DD4BF]"}>
        R {cell.ofp > 0 ? fmtEI(cell.rev_ei) : "—"}
      </span>
    </div>
  );
}

function CaseCountCell({ value, tone }: { value: number; tone: "imd" | "pndwh" }) {
  if (!value) {
    return <span className="font-mono-num text-[10.5px] text-[var(--ink-faint)]">0</span>;
  }
  const cls =
    tone === "imd"
      ? "border-amber-300/70 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300"
      : "border-teal-300/70 bg-teal-50 text-teal-800 dark:border-teal-500/40 dark:bg-teal-500/15 dark:text-teal-300";
  return (
    <span className={`inline-flex items-center rounded border px-1.5 py-0.5 font-mono-num text-[10.5px] font-bold leading-none ${cls}`}>
      {fmtInt(value)}
    </span>
  );
}

function formatPeriodSpan(meta?: { start: string; end: string }): string {
  if (!meta?.start) return "";
  if (!meta.end || meta.start === meta.end) return fmtShortYmd(meta.start);
  return `${fmtShortYmd(meta.start)}–${fmtShortYmd(meta.end)}`;
}

/**
 * Builds the 4 grouped period blocks in exact order:
 * TODAY [EI | IMD | PNDWH] · YESTERDAY [EI | IMD | PNDWH] · THIS WEEK [EI | IMD | PNDWH] · PREV WEEK [EI | IMD | PNDWH]
 */
export function buildPeriodEiColumnGroups<T>(
  getEntityPeriod: (row: T) => PeriodEiEntity | undefined,
  periodsMeta?: Record<string, { start: string; end: string }>
): ColumnDef<T, unknown>[] {
  return PERIOD_DEFS.map(({ key, label }) => {
    const span = formatPeriodSpan(periodsMeta?.[key]);
    return {
      id: `grp_${key}`,
      header: () => (
        <span className="inline-flex items-center gap-1">
          <span>{label}</span>
          {span && <span className="font-mono-num text-[9px] font-semibold text-[var(--ink-faint)] normal-case">{span}</span>}
        </span>
      ),
      meta: { groupHeader: true },
      columns: [
        {
          id: `${key}_ei`,
          header: () => <span className="block text-right">EI</span>,
          accessorFn: (row) => {
            const c = getEntityPeriod(row)?.[key];
            return c?.fwd_ei ?? -1;
          },
          meta: { ...numMeta, groupStart: true },
          cell: ({ row }) => <StackedPeriodEiCell cell={getEntityPeriod(row.original)?.[key]} />,
        },
        {
          id: `${key}_imd`,
          header: () => (
            <span className="block text-right" title="Incorrectly Marked Delivered">
              IMD
            </span>
          ),
          accessorFn: (row) => getEntityPeriod(row)?.[key]?.imd_count ?? 0,
          meta: numMeta,
          cell: ({ getValue }) => <CaseCountCell value={Number(getValue() || 0)} tone="imd" />,
        },
        {
          id: `${key}_pndwh`,
          header: () => (
            <span className="block text-right" title="Picked Up Not Delivered To WH">
              PNDWH
            </span>
          ),
          accessorFn: (row) => getEntityPeriod(row)?.[key]?.pndwh_count ?? 0,
          meta: numMeta,
          cell: ({ getValue }) => <CaseCountCell value={Number(getValue() || 0)} tone="pndwh" />,
        },
      ],
    };
  });
}

/** Trailing TASKS column group: Fwd · Rev · Total */
export function buildTrailingTaskColumns<T>(
  getCounts: (row: T) => { fwd: number; rev: number; total: number; ofd?: number; ofp?: number }
): ColumnDef<T, unknown> {
  return {
    id: "grp_tasks",
    header: () => <span>Tasks (Range)</span>,
    meta: { groupHeader: true },
    columns: [
      {
        id: "forward_task",
        header: () => <span className="block text-right">Fwd</span>,
        accessorFn: (row) => getCounts(row).fwd,
        meta: { ...numMeta, groupStart: true },
        cell: ({ row }) => {
          const c = getCounts(row.original);
          return (
            <span
              className="font-semibold text-[#4F46E5] dark:text-[#818CF8]"
              title={c.ofd !== undefined ? `OFD: ${fmtInt(c.ofd)}` : undefined}
            >
              {fmtInt(c.fwd)}
            </span>
          );
        },
      },
      {
        id: "reverse_task",
        header: () => <span className="block text-right">Rev</span>,
        accessorFn: (row) => getCounts(row).rev,
        meta: numMeta,
        cell: ({ row }) => {
          const c = getCounts(row.original);
          return (
            <span
              className="font-semibold text-[#0F766E] dark:text-[#2DD4BF]"
              title={c.ofp !== undefined ? `OFP: ${fmtInt(c.ofp)}` : undefined}
            >
              {fmtInt(c.rev)}
            </span>
          );
        },
      },
      {
        id: "total_tasks",
        header: () => <span className="block text-right">Total</span>,
        accessorFn: (row) => getCounts(row).total,
        meta: numMeta,
        cell: ({ getValue }) => <span className="font-extrabold">{fmtInt(getValue() as number)}</span>,
      },
    ],
  };
}
