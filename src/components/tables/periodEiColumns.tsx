"use client";

import React from "react";
import type { ColumnDef } from "@tanstack/react-table";
import {
  FWD_EI_THRESHOLD,
  REV_EI_THRESHOLD,
  type PeriodEiCell,
  type PeriodEiEntity,
} from "@/lib/contracts/escalation";
import { EiBadge } from "@/components/ui/Badges";
import { fmtEI, fmtInt, fmtShortYmd } from "@/lib/aggregation/math";
import { useCaseTicketsModal } from "@/components/overlays/CaseTicketsModalProvider";
import type { Cat3ModalLevel, Cat3ModalScope } from "@/components/layout/ProfileSections";

const numMeta = { numeric: true } as const;

export const CASE_TONE_CATEGORY: Record<"imd" | "pndwh" | "delayed", string> = {
  imd: "Incorrectly Marked Delivered",
  pndwh: "Picked Up Not Delivered To WH",
  delayed: "Delayed more than 3 Business days",
};

export interface RowTicketScope {
  profileLevel: Cat3ModalLevel;
  scope: Cat3ModalScope;
  contextLabel: string;
}

export type PeriodKey = "today" | "yesterday" | "this_week";

export const PERIOD_DEFS: Array<{
  key: PeriodKey;
  label: string;
  headerBg: string;
  accentText: string;
}> = [
  {
    key: "today",
    label: "Today",
    headerBg: "bg-indigo-50/90 dark:bg-indigo-950/50",
    accentText: "text-indigo-700 dark:text-indigo-300",
  },
  {
    key: "yesterday",
    label: "Yesterday",
    headerBg: "bg-slate-100/90 dark:bg-slate-800/60",
    accentText: "text-slate-700 dark:text-slate-200",
  },
  {
    key: "this_week",
    label: "This Week",
    headerBg: "bg-blue-50/90 dark:bg-blue-950/50",
    accentText: "text-blue-700 dark:text-blue-300",
  },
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

function normalizeAgentPart(value: string | null | undefined): string {
  return String(value ?? "").trim().replace(/\s+/g, " ").toUpperCase();
}

function mergePeriodEiEntity(
  existing: PeriodEiEntity | undefined,
  incoming: PeriodEiEntity
): PeriodEiEntity {
  if (!existing) return incoming;
  const merged: PeriodEiEntity = { ...existing };
  for (const pk of ["today", "yesterday", "this_week"] as const) {
    const a = existing[pk];
    const b = incoming[pk];
    if (!b) continue;
    if (!a) {
      merged[pk] = b;
      continue;
    }
    const ofd = (a.ofd || 0) + (b.ofd || 0);
    const fwd = (a.fwd || 0) + (b.fwd || 0);
    const ofp = (a.ofp || 0) + (b.ofp || 0);
    const rev = (a.rev || 0) + (b.rev || 0);
    const total =
      (a.total ?? ((a.fwd || 0) + (a.rev || 0))) +
      (b.total ?? ((b.fwd || 0) + (b.rev || 0)));
    merged[pk] = {
      ofd,
      fwd,
      ofp,
      rev,
      total,
      imd_count: (a.imd_count || 0) + (b.imd_count || 0),
      pndwh_count: (a.pndwh_count || 0) + (b.pndwh_count || 0),
      delayed_3bd_count: (a.delayed_3bd_count || 0) + (b.delayed_3bd_count || 0),
      fwd_ei: ofd > 0 ? Number(((fwd / ofd) * 1000).toFixed(2)) : null,
      rev_ei: ofp > 0 ? Number(((rev / ofp) * 1000).toFixed(2)) : null,
    };
  }
  return merged;
}

/** Build a client-side `casper||agent` fallback index (plus normalized case/whitespace keys) from canonical `casper||agent||dc` keys. */
export function buildAgentShortPeriodMap(
  byAgent: Record<string, PeriodEiEntity> | undefined
): Record<string, PeriodEiEntity> | undefined {
  if (!byAgent) return undefined;
  const out: Record<string, PeriodEiEntity> = {};
  for (const [k, entity] of Object.entries(byAgent)) {
    const parts = k.split("||");
    if (parts.length < 2) continue;
    const rawCid = parts[0].trim();
    const rawName = parts[1].trim();
    const rawDc = parts.slice(2).join("||").trim();
    const shortKey = `${rawCid}||${rawName}`;
    out[shortKey] = mergePeriodEiEntity(out[shortKey], entity);

    const normCid = rawCid && rawCid.toUpperCase() !== "NA" ? rawCid.toUpperCase() : "NA";
    const normName = normalizeAgentPart(rawName);
    if (normName) {
      const normShortKey = `__ci__||${normCid}||${normName}`;
      out[normShortKey] = mergePeriodEiEntity(out[normShortKey], entity);
      if (rawDc) {
        const normFullKey = `__ci__||${normCid}||${normName}||${normalizeAgentPart(rawDc)}`;
        out[normFullKey] = mergePeriodEiEntity(out[normFullKey], entity);
      }
    }
  }
  return out;
}

/** O(1) lookup for an agent's period EI/IMD/PNDWH cell matching backend `by_agent` keys, with case/whitespace-insensitive fallback. */
export function lookupAgentPeriodEi(
  byAgent: Record<string, PeriodEiEntity> | undefined,
  row: {
    casper_fhr_id?: string | null;
    agent_name?: string | null;
    dc?: string | null;
    dexter?: string | null;
    source_dc?: string | null;
  },
  shortMap?: Record<string, PeriodEiEntity>
): PeriodEiEntity | undefined {
  if (!byAgent) return undefined;
  const rawCid = String(row.casper_fhr_id ?? "").trim();
  const cid = rawCid && rawCid.toUpperCase() !== "NA" ? rawCid : "NA";
  const name = String(row.agent_name ?? "").trim();
  const dc = String(row.dc ?? row.dexter ?? row.source_dc ?? "").trim();
  if (!name) return undefined;
  const exact =
    (dc ? byAgent[`${cid}||${name}||${dc}`] : undefined) ||
    byAgent[`${cid}||${name}`] ||
    shortMap?.[`${cid}||${name}`] ||
    (rawCid && rawCid !== cid && dc ? byAgent[`${rawCid}||${name}||${dc}`] : undefined) ||
    (rawCid && rawCid !== cid ? shortMap?.[`${rawCid}||${name}`] : undefined);
  if (exact) return exact;
  if (!shortMap) return undefined;
  const normCid = cid.toUpperCase();
  const normName = normalizeAgentPart(name);
  const normDc = normalizeAgentPart(dc);
  return (
    (normDc ? shortMap[`__ci__||${normCid}||${normName}||${normDc}`] : undefined) ||
    shortMap[`__ci__||${normCid}||${normName}`]
  );
}

function PeriodEiBadgeCell({
  val,
  tasks,
  vol,
  volLabel,
  threshold,
}: {
  val: number | null | undefined;
  tasks: number;
  vol: number;
  volLabel: string;
  threshold: number;
}) {
  if (vol <= 0 && tasks <= 0) {
    return <span className="font-mono-num text-[11px] text-[var(--ink-faint)]">—</span>;
  }
  const tip = `${fmtInt(tasks)} / ${fmtInt(vol)} ${volLabel} (EI ${fmtEI(val)})`;
  return (
    <span className="inline-flex justify-end" title={tip}>
      <EiBadge value={vol > 0 ? val ?? null : null} threshold={threshold} />
    </span>
  );
}

function VolCountCell({ value }: { value: number }) {
  return (
    <span
      className={`font-mono-num text-[11px] font-medium ${
        value > 0 ? "text-[var(--ink-secondary)]" : "text-[var(--ink-faint)]"
      }`}
    >
      {fmtInt(value)}
    </span>
  );
}

function TaskCountCell({ value, colorClass }: { value: number; colorClass: string }) {
  return (
    <span
      className={`font-mono-num text-[11px] font-bold ${
        value > 0 ? colorClass : "text-[var(--ink-faint)]"
      }`}
    >
      {fmtInt(value)}
    </span>
  );
}

function CaseCountCell({
  value,
  tone,
  rowScope,
  periodLabel,
  periodMeta,
}: {
  value: number;
  tone: "imd" | "pndwh" | "delayed";
  rowScope?: RowTicketScope;
  periodLabel?: string;
  periodMeta?: { start: string; end: string };
}) {
  const { openCaseTickets } = useCaseTicketsModal();
  if (!value) {
    return <span className="font-mono-num text-[10.5px] font-medium text-[var(--ink-faint)]">0</span>;
  }
  const cls =
    tone === "imd"
      ? "border-amber-300/80 bg-amber-50 text-amber-800 dark:border-amber-500/45 dark:bg-amber-500/15 dark:text-amber-300"
      : tone === "delayed"
        ? "border-orange-300/80 bg-orange-50 text-orange-800 dark:border-orange-500/45 dark:bg-orange-500/15 dark:text-orange-300"
        : "border-teal-300/80 bg-teal-50 text-teal-800 dark:border-teal-500/45 dark:bg-teal-500/15 dark:text-teal-300";
  const pillClasses = `inline-flex min-w-[20px] items-center justify-center rounded-full border px-1.5 py-0.5 font-mono-num text-[10.5px] font-bold leading-none ${cls}`;
  if (!rowScope) {
    return <span className={pillClasses}>{fmtInt(value)}</span>;
  }
  const category3 = CASE_TONE_CATEGORY[tone];
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        openCaseTickets({
          category3,
          startDate: periodMeta?.start,
          endDate: periodMeta?.end,
          periodLabel,
          profileLevel: rowScope.profileLevel,
          scope: rowScope.scope,
          contextLabel: rowScope.contextLabel,
        });
      }}
      title={`View ${fmtInt(value)} ${category3} tracking IDs (${periodLabel || "range"})`}
      className={`${pillClasses} cursor-pointer transition hover:brightness-95 dark:hover:brightness-110 hover:ring-1 hover:ring-current/40`}
    >
      {fmtInt(value)}
    </button>
  );
}

function formatPeriodSpan(meta?: { start: string; end: string }): string {
  if (!meta?.start) return "";
  if (!meta.end || meta.start === meta.end) return fmtShortYmd(meta.start);
  return `${fmtShortYmd(meta.start)}–${fmtShortYmd(meta.end)}`;
}

/**
 * Builds 3 grouped period blocks in exact order:
 * TODAY · YESTERDAY · THIS WEEK
 * Each period has 10 columns:
 * [F EI | OFD | Fwd | IMD | R EI | OFP | Rev | PNDWH | D>3BD | Total]
 */
export function buildPeriodEiColumnGroups<T>(
  getEntityPeriod: (row: T) => PeriodEiEntity | undefined,
  periodsMeta?: Record<string, { start: string; end: string }>,
  getRowScope?: (row: T) => RowTicketScope | undefined
): ColumnDef<T, unknown>[] {
  return PERIOD_DEFS.map(({ key, label, headerBg, accentText }) => {
    const pMeta = periodsMeta?.[key];
    const span = formatPeriodSpan(pMeta);
    return {
      id: `grp_${key}`,
      header: () => (
        <span className={`inline-flex items-center gap-1.5 ${accentText}`}>
          <span>{label}</span>
          {span && (
            <span className="font-mono-num text-[10px] font-semibold opacity-75 normal-case">
              {span}
            </span>
          )}
        </span>
      ),
      meta: { groupHeader: true, groupBg: headerBg },
      columns: [
        {
          id: `${key}_fwd_ei`,
          header: () => (
            <span className="block text-right text-[#4F46E5] dark:text-[#818CF8]" title="Forward EI (/1k OFD)">
              F EI
            </span>
          ),
          accessorFn: (row) => {
            const c = getEntityPeriod(row)?.[key];
            return c && (c.ofd ?? 0) > 0 ? (c.fwd_ei ?? 0) : -1;
          },
          meta: { ...numMeta, groupStart: true },
          cell: ({ row }) => {
            const c: PeriodEiCell | undefined = getEntityPeriod(row.original)?.[key];
            return (
              <PeriodEiBadgeCell
                val={c?.fwd_ei}
                tasks={c?.fwd ?? 0}
                vol={c?.ofd ?? 0}
                volLabel="OFD"
                threshold={FWD_EI_THRESHOLD}
              />
            );
          },
        },
        {
          id: `${key}_ofd`,
          header: () => (
            <span className="block text-right text-[var(--ink-muted)]" title="Out For Delivery">
              OFD
            </span>
          ),
          accessorFn: (row) => getEntityPeriod(row)?.[key]?.ofd ?? 0,
          meta: numMeta,
          cell: ({ getValue }) => <VolCountCell value={Number(getValue() || 0)} />,
        },
        {
          id: `${key}_fwd`,
          header: () => (
            <span className="block text-right text-[#4F46E5] dark:text-[#818CF8]" title="Forward Tasks">
              Fwd
            </span>
          ),
          accessorFn: (row) => getEntityPeriod(row)?.[key]?.fwd ?? 0,
          meta: numMeta,
          cell: ({ getValue }) => (
            <TaskCountCell
              value={Number(getValue() || 0)}
              colorClass="text-[#4F46E5] dark:text-[#818CF8]"
            />
          ),
        },
        {
          id: `${key}_imd`,
          header: () => (
            <span className="block text-right text-amber-700 dark:text-amber-400" title="Incorrectly Marked Delivered">
              IMD
            </span>
          ),
          accessorFn: (row) => getEntityPeriod(row)?.[key]?.imd_count ?? 0,
          meta: numMeta,
          cell: ({ row, getValue }) => (
            <CaseCountCell
              value={Number(getValue() || 0)}
              tone="imd"
              rowScope={getRowScope?.(row.original)}
              periodLabel={label}
              periodMeta={pMeta}
            />
          ),
        },
        {
          id: `${key}_rev_ei`,
          header: () => (
            <span className="block text-right text-[#0F766E] dark:text-[#2DD4BF]" title="Reverse EI (/1k OFP)">
              R EI
            </span>
          ),
          accessorFn: (row) => {
            const c = getEntityPeriod(row)?.[key];
            return c && (c.ofp ?? 0) > 0 ? (c.rev_ei ?? 0) : -1;
          },
          meta: numMeta,
          cell: ({ row }) => {
            const c: PeriodEiCell | undefined = getEntityPeriod(row.original)?.[key];
            return (
              <PeriodEiBadgeCell
                val={c?.rev_ei}
                tasks={c?.rev ?? 0}
                vol={c?.ofp ?? 0}
                volLabel="OFP"
                threshold={REV_EI_THRESHOLD}
              />
            );
          },
        },
        {
          id: `${key}_ofp`,
          header: () => (
            <span className="block text-right text-[var(--ink-muted)]" title="Out For Pickup">
              OFP
            </span>
          ),
          accessorFn: (row) => getEntityPeriod(row)?.[key]?.ofp ?? 0,
          meta: numMeta,
          cell: ({ getValue }) => <VolCountCell value={Number(getValue() || 0)} />,
        },
        {
          id: `${key}_rev`,
          header: () => (
            <span className="block text-right text-[#0F766E] dark:text-[#2DD4BF]" title="Reverse Tasks">
              Rev
            </span>
          ),
          accessorFn: (row) => getEntityPeriod(row)?.[key]?.rev ?? 0,
          meta: numMeta,
          cell: ({ getValue }) => (
            <TaskCountCell
              value={Number(getValue() || 0)}
              colorClass="text-[#0F766E] dark:text-[#2DD4BF]"
            />
          ),
        },
        {
          id: `${key}_pndwh`,
          header: () => (
            <span className="block text-right text-teal-700 dark:text-teal-400" title="Picked Up Not Delivered To WH">
              PNDWH
            </span>
          ),
          accessorFn: (row) => getEntityPeriod(row)?.[key]?.pndwh_count ?? 0,
          meta: numMeta,
          cell: ({ row, getValue }) => (
            <CaseCountCell
              value={Number(getValue() || 0)}
              tone="pndwh"
              rowScope={getRowScope?.(row.original)}
              periodLabel={label}
              periodMeta={pMeta}
            />
          ),
        },
        {
          id: `${key}_delayed_3bd`,
          header: () => (
            <span className="block text-right text-orange-700 dark:text-orange-400" title="Delayed more than 3 Business days">
              D&gt;3BD
            </span>
          ),
          accessorFn: (row) => getEntityPeriod(row)?.[key]?.delayed_3bd_count ?? 0,
          meta: numMeta,
          cell: ({ row, getValue }) => (
            <CaseCountCell
              value={Number(getValue() || 0)}
              tone="delayed"
              rowScope={getRowScope?.(row.original)}
              periodLabel={label}
              periodMeta={pMeta}
            />
          ),
        },
        {
          id: `${key}_total`,
          header: () => <span className="block text-right" title="Total Tasks">Total</span>,
          accessorFn: (row) => {
            const c = getEntityPeriod(row)?.[key];
            return c ? (c.total ?? ((c.fwd ?? 0) + (c.rev ?? 0))) : 0;
          },
          meta: numMeta,
          cell: ({ getValue }) => (
            <span className="font-mono-num text-[11.5px] font-extrabold text-[var(--ink-primary)]">
              {fmtInt(getValue() as number)}
            </span>
          ),
        },
      ],
    };
  });
}

/**
 * Builds 3 grouped period blocks for Agent tables (NO individual EI):
 * TODAY · YESTERDAY · THIS WEEK
 * Each period has 8 columns:
 * [OFD | Fwd | IMD | OFP | Rev | D>3BD | PNDWH | Total]
 */
export function buildAgentPeriodColumnGroups<T>(
  getEntityPeriod: (row: T) => PeriodEiEntity | undefined,
  periodsMeta?: Record<string, { start: string; end: string }>,
  getRowScope?: (row: T) => RowTicketScope | undefined
): ColumnDef<T, unknown>[] {
  return PERIOD_DEFS.map(({ key, label, headerBg, accentText }) => {
    const pMeta = periodsMeta?.[key];
    const span = formatPeriodSpan(pMeta);
    return {
      id: `grp_${key}`,
      header: () => (
        <span className={`inline-flex items-center gap-1.5 ${accentText}`}>
          <span>{label}</span>
          {span && (
            <span className="font-mono-num text-[10px] font-semibold opacity-75 normal-case">
              {span}
            </span>
          )}
        </span>
      ),
      meta: { groupHeader: true, groupBg: headerBg },
      columns: [
        {
          id: `${key}_ofd`,
          header: () => (
            <span className="block text-right text-[var(--ink-muted)]" title="Out For Delivery">
              OFD
            </span>
          ),
          accessorFn: (row) => getEntityPeriod(row)?.[key]?.ofd ?? 0,
          meta: { ...numMeta, groupStart: true },
          cell: ({ getValue }) => <VolCountCell value={Number(getValue() || 0)} />,
        },
        {
          id: `${key}_fwd`,
          header: () => (
            <span className="block text-right text-[#4F46E5] dark:text-[#818CF8]" title="Forward Tasks">
              Fwd
            </span>
          ),
          accessorFn: (row) => getEntityPeriod(row)?.[key]?.fwd ?? 0,
          meta: numMeta,
          cell: ({ getValue }) => (
            <TaskCountCell
              value={Number(getValue() || 0)}
              colorClass="text-[#4F46E5] dark:text-[#818CF8]"
            />
          ),
        },
        {
          id: `${key}_imd`,
          header: () => (
            <span className="block text-right text-amber-700 dark:text-amber-400" title="Incorrectly Marked Delivered">
              IMD
            </span>
          ),
          accessorFn: (row) => getEntityPeriod(row)?.[key]?.imd_count ?? 0,
          meta: numMeta,
          cell: ({ row, getValue }) => (
            <CaseCountCell
              value={Number(getValue() || 0)}
              tone="imd"
              rowScope={getRowScope?.(row.original)}
              periodLabel={label}
              periodMeta={pMeta}
            />
          ),
        },
        {
          id: `${key}_ofp`,
          header: () => (
            <span className="block text-right text-[var(--ink-muted)]" title="Out For Pickup">
              OFP
            </span>
          ),
          accessorFn: (row) => getEntityPeriod(row)?.[key]?.ofp ?? 0,
          meta: numMeta,
          cell: ({ getValue }) => <VolCountCell value={Number(getValue() || 0)} />,
        },
        {
          id: `${key}_rev`,
          header: () => (
            <span className="block text-right text-[#0F766E] dark:text-[#2DD4BF]" title="Reverse Tasks">
              Rev
            </span>
          ),
          accessorFn: (row) => getEntityPeriod(row)?.[key]?.rev ?? 0,
          meta: numMeta,
          cell: ({ getValue }) => (
            <TaskCountCell
              value={Number(getValue() || 0)}
              colorClass="text-[#0F766E] dark:text-[#2DD4BF]"
            />
          ),
        },
        {
          id: `${key}_delayed_3bd`,
          header: () => (
            <span className="block text-right text-orange-700 dark:text-orange-400" title="Delayed more than 3 Business days">
              D&gt;3BD
            </span>
          ),
          accessorFn: (row) => getEntityPeriod(row)?.[key]?.delayed_3bd_count ?? 0,
          meta: numMeta,
          cell: ({ row, getValue }) => (
            <CaseCountCell
              value={Number(getValue() || 0)}
              tone="delayed"
              rowScope={getRowScope?.(row.original)}
              periodLabel={label}
              periodMeta={pMeta}
            />
          ),
        },
        {
          id: `${key}_pndwh`,
          header: () => (
            <span className="block text-right text-teal-700 dark:text-teal-400" title="Picked Up Not Delivered To WH">
              PNDWH
            </span>
          ),
          accessorFn: (row) => getEntityPeriod(row)?.[key]?.pndwh_count ?? 0,
          meta: numMeta,
          cell: ({ row, getValue }) => (
            <CaseCountCell
              value={Number(getValue() || 0)}
              tone="pndwh"
              rowScope={getRowScope?.(row.original)}
              periodLabel={label}
              periodMeta={pMeta}
            />
          ),
        },
        {
          id: `${key}_total`,
          header: () => <span className="block text-right" title="Total Tasks">Total</span>,
          accessorFn: (row) => {
            const c = getEntityPeriod(row)?.[key];
            return c ? (c.total ?? ((c.fwd ?? 0) + (c.rev ?? 0))) : 0;
          },
          meta: numMeta,
          cell: ({ getValue }) => (
            <span className="font-mono-num text-[11.5px] font-extrabold text-[var(--ink-primary)]">
              {fmtInt(getValue() as number)}
            </span>
          ),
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
    header: () => <span className="text-[var(--ink-primary)]">Tasks (Range)</span>,
    meta: { groupHeader: true, groupBg: "bg-emerald-50/80 dark:bg-emerald-950/40" },
    columns: [
      {
        id: "forward_task",
        header: () => <span className="block text-right text-[#4F46E5] dark:text-[#818CF8]" title="Forward Tasks">Fwd</span>,
        accessorFn: (row) => getCounts(row).fwd,
        meta: { ...numMeta, groupStart: true },
        cell: ({ getValue }) => (
          <TaskCountCell
            value={Number(getValue() || 0)}
            colorClass="text-[#4F46E5] dark:text-[#818CF8]"
          />
        ),
      },
      {
        id: "reverse_task",
        header: () => <span className="block text-right text-[#0F766E] dark:text-[#2DD4BF]" title="Reverse Tasks">Rev</span>,
        accessorFn: (row) => getCounts(row).rev,
        meta: numMeta,
        cell: ({ getValue }) => (
          <TaskCountCell
            value={Number(getValue() || 0)}
            colorClass="text-[#0F766E] dark:text-[#2DD4BF]"
          />
        ),
      },
      {
        id: "total_tasks",
        header: () => <span className="block text-right" title="Total Tasks">Total</span>,
        accessorFn: (row) => getCounts(row).total,
        meta: numMeta,
        cell: ({ getValue }) => (
          <span className="font-mono-num text-[11.5px] font-extrabold text-[var(--ink-primary)]">
            {fmtInt(getValue() as number)}
          </span>
        ),
      },
    ],
  };
}
