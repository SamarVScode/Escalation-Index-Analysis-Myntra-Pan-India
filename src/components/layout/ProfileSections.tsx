"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import type { ColumnDef } from "@tanstack/react-table";
import { X } from "lucide-react";
import {
  FWD_EI_THRESHOLD,
  REV_EI_THRESHOLD,
  type Cat3DimRow,
  type Cat3Row,
  type DailyTrendRow,
} from "@/lib/contracts/escalation";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useCategory3Detail, useRawTicketSearch } from "@/lib/api/hooks";
import { calcWeightedEI, fmtInt, isSafetyCat3 } from "@/lib/aggregation/math";
import { CHART_PALETTE, getDistinctCatColor } from "@/components/charts/Charts";
import { DataTable } from "@/components/data-table/DataTable";
import { AppLink } from "@/components/layout/PreserveQueryLink";
import { ProfileTabs, SectionCard } from "@/components/layout/PageChrome";
import { RawTicketsTable } from "@/components/tables/RawTicketsTable";
import { TopAgentsTable } from "@/components/tables/TopAgentsTable";
import { SharePill } from "@/components/tables/periodEiColumns";
import { EiBadge, LegBadge, LoadingOverlay } from "@/components/ui/Badges";

const MultiLineChart = dynamic(
  () => import("@/components/charts/Charts").then((m) => m.MultiLineChart),
  {
    ssr: false,
    loading: () => <div className="h-full w-full animate-pulse rounded-lg bg-[var(--bg-subtle)]/60" />,
  }
);

const DonutChart = dynamic(
  () => import("@/components/charts/Charts").then((m) => m.DonutChart),
  {
    ssr: false,
    loading: () => (
      <div className="flex w-full flex-col items-center gap-3 py-2">
        <div className="h-[176px] w-[176px] animate-pulse rounded-full border-[14px] border-[var(--bg-subtle)]" />
      </div>
    ),
  }
);

export function ProfileTrendCard({
  title = "Daily Trend",
  dailyTrend,
  loading,
}: {
  title?: string;
  dailyTrend: DailyTrendRow[];
  loading?: boolean;
}) {
  const [viewMode, setViewMode] = useState<"chart" | "table">("chart");
  const labels = dailyTrend.map((d) => String(d.report_date).slice(5));
  const fwdEI = dailyTrend.map((d) => Number((d.fwd_task_per_1k ?? calcWeightedEI(d.forward_task, d.ofd)) ?? 0));
  const revEI = dailyTrend.map((d) => Number((d.rev_task_per_1k ?? calcWeightedEI(d.reverse_task, d.ofp)) ?? 0));

  const totals = dailyTrend.reduce(
    (acc, d) => ({
      ofd: acc.ofd + (Number(d.ofd) || 0),
      fwd: acc.fwd + (Number(d.forward_task) || 0),
      ofp: acc.ofp + (Number(d.ofp) || 0),
      rev: acc.rev + (Number(d.reverse_task) || 0),
      imd: acc.imd + (Number(d.imd_count) || 0),
      pndwh: acc.pndwh + (Number(d.pndwh_count) || 0),
    }),
    { ofd: 0, fwd: 0, ofp: 0, rev: 0, imd: 0, pndwh: 0 }
  );

  const dailyCols = useMemo<ColumnDef<DailyTrendRow, unknown>[]>(
    () => [
      { accessorKey: "report_date", header: "Date", cell: ({ getValue }) => <span className="font-mono-num font-semibold">{String(getValue() || "")}</span> },
      { accessorKey: "forward_task", header: () => <span className="block text-right">Fwd</span>, meta: { numeric: true }, cell: ({ getValue }) => <span className="font-semibold text-[#4F46E5] dark:text-[#818CF8]">{fmtInt(getValue() as number)}</span> },
      {
        id: "fwd_ei",
        header: () => <span className="block text-right">Fwd EI</span>,
        accessorFn: (r) => r.fwd_task_per_1k ?? calcWeightedEI(r.forward_task, r.ofd) ?? -1,
        meta: { numeric: true },
        cell: ({ row }) => <EiBadge value={row.original.fwd_task_per_1k ?? calcWeightedEI(row.original.forward_task, row.original.ofd)} threshold={FWD_EI_THRESHOLD} />,
      },
      {
        accessorKey: "imd_count",
        header: () => <span className="block text-right" title="Incorrectly Marked Delivered">IMD</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => {
          const v = Number(getValue() || 0);
          return v > 0 ? (
            <span className="inline-flex items-center rounded border border-amber-300/70 bg-amber-50 px-1.5 py-0.5 font-mono-num text-[10.5px] font-bold text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-300">{fmtInt(v)}</span>
          ) : (
            <span className="text-[var(--ink-faint)]">0</span>
          );
        },
      },
      { accessorKey: "reverse_task", header: () => <span className="block text-right">Rev</span>, meta: { numeric: true }, cell: ({ getValue }) => <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF]">{fmtInt(getValue() as number)}</span> },
      {
        id: "rev_ei",
        header: () => <span className="block text-right">Rev EI</span>,
        accessorFn: (r) => r.rev_task_per_1k ?? calcWeightedEI(r.reverse_task, r.ofp) ?? -1,
        meta: { numeric: true },
        cell: ({ row }) => <EiBadge value={row.original.rev_task_per_1k ?? calcWeightedEI(row.original.reverse_task, row.original.ofp)} threshold={REV_EI_THRESHOLD} />,
      },
      {
        accessorKey: "pndwh_count",
        header: () => <span className="block text-right" title="Picked Up Not Delivered To WH">PNDWH</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => {
          const v = Number(getValue() || 0);
          return v > 0 ? (
            <span className="inline-flex items-center rounded border border-teal-300/70 bg-teal-50 px-1.5 py-0.5 font-mono-num text-[10.5px] font-bold text-teal-800 dark:border-teal-500/40 dark:bg-teal-500/15 dark:text-teal-300">{fmtInt(v)}</span>
          ) : (
            <span className="text-[var(--ink-faint)]">0</span>
          );
        },
      },
      { accessorKey: "total_tasks", header: () => <span className="block text-right">Total</span>, meta: { numeric: true }, cell: ({ row }) => <span className="font-extrabold">{fmtInt(row.original.total_tasks ?? (row.original.forward_task + row.original.reverse_task))}</span> },
    ],
    []
  );

  return (
    <SectionCard
      title={title}
      subtitle="DELAYED_DELIVERY excluded from EI · Includes IMD & PNDWH case counts"
      bodyClassName="p-0 relative"
      actions={
        <div className="inline-flex items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setViewMode("chart")}
            className={`cursor-pointer rounded px-2 py-0.5 ${viewMode === "chart" ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs" : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"}`}
          >
            Chart
          </button>
          <button
            type="button"
            onClick={() => setViewMode("table")}
            className={`cursor-pointer rounded px-2 py-0.5 ${viewMode === "table" ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs" : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"}`}
          >
            Daily Table
          </button>
        </div>
      }
    >
      <div className="grid grid-cols-2 divide-y divide-[var(--border-soft)] border-b border-[var(--border-soft)] bg-[var(--bg-subtle)]/40 sm:grid-cols-3 lg:grid-cols-6 sm:divide-x sm:divide-y-0">
        <div className="border-r border-[var(--border-soft)] px-2.5 py-1.5 sm:border-r-0 sm:px-3">
          <div className="text-[10px] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Fwd / OFD</div>
          <div className="font-mono-num text-[13px] font-extrabold text-[#4F46E5] dark:text-[#818CF8]">
            {fmtInt(totals.fwd)} <span className="text-[10.5px] font-semibold text-[var(--ink-muted)]">/ {fmtInt(totals.ofd)}</span>
          </div>
        </div>
        <div className="px-2.5 py-1.5 sm:px-3">
          <div className="text-[10px] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Fwd EI (/1k)</div>
          <div className="font-mono-num text-[13px] font-extrabold text-[var(--ink-primary)]">
            {(calcWeightedEI(totals.fwd, totals.ofd) ?? 0).toFixed(2)}
            <span className="ml-1 text-[10px] font-semibold text-[var(--ink-muted)]">≤{FWD_EI_THRESHOLD}</span>
          </div>
        </div>
        <div className="border-r border-[var(--border-soft)] px-2.5 py-1.5 sm:border-r-0 sm:px-3" title="Incorrectly Marked Delivered">
          <div className="text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400">IMD Cases</div>
          <div className="font-mono-num text-[13px] font-extrabold text-amber-800 dark:text-amber-300">
            {fmtInt(totals.imd)}
          </div>
        </div>
        <div className="px-2.5 py-1.5 sm:px-3">
          <div className="text-[10px] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Rev / OFP</div>
          <div className="font-mono-num text-[13px] font-extrabold text-[#0F766E] dark:text-[#2DD4BF]">
            {fmtInt(totals.rev)} <span className="text-[10.5px] font-semibold text-[var(--ink-muted)]">/ {fmtInt(totals.ofp)}</span>
          </div>
        </div>
        <div className="border-r border-[var(--border-soft)] px-2.5 py-1.5 sm:border-r-0 sm:px-3">
          <div className="text-[10px] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Rev EI (/1k)</div>
          <div className="font-mono-num text-[13px] font-extrabold text-[var(--ink-primary)]">
            {(calcWeightedEI(totals.rev, totals.ofp) ?? 0).toFixed(2)}
            <span className="ml-1 text-[10px] font-semibold text-[var(--ink-muted)]">≤{REV_EI_THRESHOLD}</span>
          </div>
        </div>
        <div className="px-2.5 py-1.5 sm:px-3" title="Picked Up Not Delivered To WH">
          <div className="text-[10px] font-bold uppercase tracking-wide text-teal-700 dark:text-teal-400">PNDWH Cases</div>
          <div className="font-mono-num text-[13px] font-extrabold text-teal-800 dark:text-teal-300">
            {fmtInt(totals.pndwh)}
          </div>
        </div>
      </div>
      {viewMode === "chart" ? (
        <div className="relative h-[185px] w-full p-2 sm:h-[205px]">
          {loading ? (
            <div className="flex h-full items-center justify-center text-[12.5px] text-[var(--ink-muted)]">Loading trend...</div>
          ) : (
            <MultiLineChart
              labels={labels}
              series={[
                { label: "Fwd EI (/1k OFD)", data: fwdEI, color: "#4F46E5" },
                { label: "Rev EI (/1k OFP)", data: revEI, color: "#0F766E" },
              ]}
            />
          )}
        </div>
      ) : (
        <DataTable
          data={dailyTrend}
          columns={dailyCols}
          initialSorting={[{ id: "report_date", desc: true }]}
          defaultPageSize={15}
          maxHeightClass="max-h-[260px]"
          loading={loading}
          emptyText="No daily rows in current range."
        />
      )}
    </SectionCard>
  );
}

export function Category3Card({
  rows,
  title = "Category 3 Breakdown",
  loading,
}: {
  rows: Cat3Row[];
  title?: string;
  loading?: boolean;
}) {
  const top = rows.slice(0, 8);
  const restCount = rows.slice(8).reduce((a, c) => a + (Number(c.task_count) || 0), 0);
  const total = rows.reduce((a, c) => a + (Number(c.task_count) || 0), 0);

  const labels = top.map((c) => c.category_3);
  const data = top.map((c) => Number(c.task_count) || 0);
  if (restCount > 0) {
    labels.push("Other categories");
    data.push(restCount);
  }
  const colors = top.map((_, i) => getDistinctCatColor(i));
  if (restCount > 0) colors.push(CHART_PALETTE.slate);

  return (
    <SectionCard title={title} subtitle="DELAYED_DELIVERY excluded from EI" bodyClassName="p-3">
      {loading ? (
        <div className="flex h-[195px] items-center justify-center text-[12px] text-[var(--ink-muted)]">
          Loading categories...
        </div>
      ) : total <= 0 ? (
        <div className="flex h-[195px] items-center justify-center text-[12px] text-[var(--ink-muted)]">
          No Category 3 tasks.
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <DonutChart
            labels={labels}
            data={data}
            colors={colors}
            centerText={fmtInt(total)}
            centerSubtext="tasks"
            sizeClassName="h-[144px] w-[144px]"
            showLegend
            legendLayout="list"
          />
          {top.some((c) => c.is_delayed) && (
            <div className="border-t border-[var(--border-soft)] pt-2 text-[11px] text-[var(--ink-muted)]">
              Delayed-delivery categories are counted in Forward.
            </div>
          )}
        </div>
      )}
    </SectionCard>
  );
}

export interface MiniTopItem {
  key: string;
  name: string;
  sub?: string;
  taskCount?: string | number;
  meta?: string;
  primary: string;
  primaryLabel?: string;
  secondary?: string;
  secondaryLabel?: string;
  href?: string;
  onClick?: () => void;
  breach?: boolean;
  secondaryBreach?: boolean;
}

function Top3MetricPill({
  label,
  value,
  tone,
  breach,
}: {
  label?: string;
  value: string;
  tone: "fwd" | "rev" | "neutral";
  breach?: boolean;
}) {
  const pillClass = breach
    ? "border-[var(--rose-border)] bg-[var(--rose-soft)] text-[var(--rose)]"
    : tone === "fwd"
      ? "border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-500/35 dark:bg-indigo-500/15 dark:text-indigo-200"
      : tone === "rev"
        ? "border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-500/35 dark:bg-teal-500/15 dark:text-teal-200"
        : "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]";

  const labelClass = breach
    ? "bg-[var(--rose)]/15 text-[var(--rose)]"
    : tone === "fwd"
      ? "bg-indigo-600/15 text-indigo-700 dark:bg-indigo-400/20 dark:text-indigo-200"
      : tone === "rev"
        ? "bg-teal-600/15 text-teal-700 dark:bg-teal-400/20 dark:text-teal-200"
        : "bg-[var(--accent)]/15 text-[var(--accent)]";

  return (
    <span
      className={`inline-flex max-w-full min-w-0 items-center gap-1.5 overflow-hidden rounded-full border py-0.5 font-mono-num text-[11px] font-bold leading-tight ${
        label ? "pl-1 pr-2" : "px-2"
      } ${pillClass}`}
      title={label === "F" ? `Forward: ${value}` : label === "R" ? `Reverse: ${value}` : value}
    >
      {label ? (
        <span
          className={`inline-flex h-4 min-w-[16px] shrink-0 items-center justify-center rounded-full px-1 text-[10px] font-extrabold uppercase ${labelClass}`}
        >
          {label}
        </span>
      ) : null}
      <span className="min-w-0 truncate tabular-nums">{value}</span>
    </span>
  );
}

/** Compact ranked Top-3 card used on Overview and every profile Overview tab. */
export function Top3MiniCard({
  title,
  items,
  loading,
  errorText,
}: {
  title: string;
  items: MiniTopItem[];
  loading?: boolean;
  errorText?: string | null;
}) {
  return (
    <div className="flex w-full min-w-0 max-w-full flex-col overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-card">
      <div className="truncate border-b border-[var(--border-soft)] bg-[var(--bg-subtle)]/50 px-3 py-1.5 text-[10.5px] font-extrabold uppercase tracking-wide text-[var(--ink-secondary)]" title={title}>
        {title}
      </div>
      {loading ? (
        <div className="space-y-1.5 p-2.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-8 animate-pulse rounded bg-[var(--bg-subtle)]" />
          ))}
        </div>
      ) : errorText ? (
        <div className="px-3 py-4 text-center text-[11px] font-medium text-[var(--rose)]">{errorText}</div>
      ) : items.length === 0 ? (
        <div className="px-3 py-4 text-center text-[11px] text-[var(--ink-faint)]">No data</div>
      ) : (
        <div className="divide-y divide-[var(--border-soft)]">
          {items.map((it, idx) => {
            const hasDual = it.secondary !== undefined;
            const inner = hasDual ? (
              <div className="flex min-w-0 max-w-full items-center justify-between gap-2 overflow-hidden">
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded bg-[var(--bg-subtle)] font-mono-num text-[10px] font-bold text-[var(--ink-secondary)]">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1 truncate text-[12px] font-bold leading-snug text-[var(--ink-primary)]" title={it.name}>
                      {it.name}
                    </div>
                  </div>
                  <div className="mt-0.5 flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0 pl-[22px]">
                    {it.taskCount !== undefined ? (
                      <span className="inline-flex shrink-0 items-baseline gap-1 font-mono-num">
                        <span className="text-[13.5px] font-extrabold leading-tight tabular-nums text-[var(--ink-primary)]">
                          {it.taskCount}
                        </span>
                        <span className="text-[10px] font-semibold leading-tight text-[var(--ink-muted)]">
                          tasks
                        </span>
                      </span>
                    ) : null}
                    {it.meta ? (
                      <span className="min-w-0 max-w-full truncate text-[10px] font-medium leading-tight text-[var(--ink-muted)]" title={it.meta}>
                        {it.meta}
                      </span>
                    ) : null}
                    {it.taskCount === undefined && !it.meta && it.sub ? (
                      <span className="min-w-0 max-w-full truncate font-mono-num text-[10.5px] leading-tight text-[var(--ink-muted)]" title={it.sub}>
                        {it.sub}
                      </span>
                    ) : null}
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <Top3MetricPill
                    label={it.primaryLabel}
                    value={it.primary}
                    tone="fwd"
                    breach={it.breach}
                  />
                  <Top3MetricPill
                    label={it.secondaryLabel}
                    value={it.secondary ?? "—"}
                    tone="rev"
                    breach={it.secondaryBreach}
                  />
                </div>
              </div>
            ) : (
              <div className="flex min-w-0 max-w-full items-center justify-between gap-2 overflow-hidden">
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded bg-[var(--bg-subtle)] font-mono-num text-[10px] font-bold text-[var(--ink-secondary)]">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 flex-1 truncate text-[12px] font-bold leading-snug text-[var(--ink-primary)]" title={it.name}>
                      {it.name}
                    </div>
                  </div>
                  <div className="mt-0.5 flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0 pl-[22px]">
                    {it.taskCount !== undefined ? (
                      <span className="inline-flex shrink-0 items-baseline gap-1 font-mono-num">
                        <span className="text-[13.5px] font-extrabold leading-tight tabular-nums text-[var(--ink-primary)]">
                          {it.taskCount}
                        </span>
                        <span className="text-[10px] font-semibold leading-tight text-[var(--ink-muted)]">
                          tasks
                        </span>
                      </span>
                    ) : null}
                    {it.meta ? (
                      <span className="min-w-0 max-w-full truncate text-[10px] font-medium leading-tight text-[var(--ink-muted)]" title={it.meta}>
                        {it.meta}
                      </span>
                    ) : null}
                    {it.taskCount === undefined && !it.meta && it.sub ? (
                      <span className="min-w-0 max-w-full truncate font-mono-num text-[10.5px] leading-tight text-[var(--ink-muted)]" title={it.sub}>
                        {it.sub}
                      </span>
                    ) : null}
                  </div>
                </div>
                <div className="shrink-0 max-w-[45%]">
                  <Top3MetricPill
                    label={it.primaryLabel}
                    value={it.primary}
                    tone="neutral"
                    breach={it.breach}
                  />
                </div>
              </div>
            );
            if (it.onClick) {
              return (
                <button
                  key={it.key}
                  type="button"
                  onClick={it.onClick}
                  className="block w-full min-w-0 max-w-full cursor-pointer overflow-hidden px-3 py-2 text-left transition-colors hover:bg-[var(--accent-soft)]"
                >
                  {inner}
                </button>
              );
            }
            if (it.href) {
              return (
                <AppLink
                  key={it.key}
                  href={it.href}
                  className="block min-w-0 max-w-full overflow-hidden px-3 py-2 transition-colors hover:bg-[var(--accent-soft)]"
                >
                  {inner}
                </AppLink>
              );
            }
            return (
              <div key={it.key} className="min-w-0 max-w-full overflow-hidden px-3 py-2">
                {inner}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export type ProfileLevel = "region" | "cl" | "al" | "source_dc" | "dexter" | "agent";
export type Cat3ModalLevel = ProfileLevel | "overview";
export type Cat3ModalTab = "tickets" | "cls" | "als" | "dcs" | "dexters" | "agents";

export interface Cat3ModalScope {
  region?: string;
  cl?: string;
  al?: string;
  source_dc?: string;
  dexter?: string;
  casper_fhr_id?: string;
  agent_name?: string;
  leg?: string;
}

const MODAL_TABS_BY_LEVEL: Record<Cat3ModalLevel, { id: Cat3ModalTab; label: string }[]> = {
  overview: [
    { id: "tickets", label: "Tickets" },
    { id: "cls", label: "CLs" },
    { id: "als", label: "ALs" },
    { id: "dcs", label: "Source DCs" },
    { id: "dexters", label: "Dexters" },
  ],
  region: [
    { id: "tickets", label: "Tickets" },
    { id: "cls", label: "CLs" },
    { id: "als", label: "ALs" },
  ],
  cl: [
    { id: "tickets", label: "Tickets" },
    { id: "als", label: "ALs" },
  ],
  al: [
    { id: "tickets", label: "Tickets" },
    { id: "dcs", label: "Source DCs" },
    { id: "dexters", label: "Dexters" },
  ],
  source_dc: [
    { id: "tickets", label: "Tickets" },
    { id: "dexters", label: "Dexters" },
    { id: "agents", label: "Agents" },
  ],
  dexter: [
    { id: "tickets", label: "Tickets" },
    { id: "agents", label: "Agents" },
  ],
  agent: [{ id: "tickets", label: "Tickets" }],
};

export function ProfileCat3BreakdownModal({
  category3,
  profileLevel,
  scope,
  contextLabel,
  initialTab,
  simpleTicketsOnly = false,
  overrideStartDate,
  overrideEndDate,
  subtitleNote,
  onClose,
}: {
  category3: string;
  profileLevel: Cat3ModalLevel;
  scope?: Cat3ModalScope;
  contextLabel: string;
  initialTab?: Cat3ModalTab;
  simpleTicketsOnly?: boolean;
  overrideStartDate?: string;
  overrideEndDate?: string;
  subtitleNote?: string;
  onClose: () => void;
}) {
  const { startDate, endDate, anchorYmd, periodEiMatrix } = useWorkspace();
  const effStart = overrideStartDate || startDate;
  const effEnd = overrideEndDate || endDate;
  const dateRangeLabel = effStart === effEnd ? effStart : `${effStart} to ${effEnd}`;
  const allowedTabs = MODAL_TABS_BY_LEVEL[profileLevel];
  const resolvedInitialTab: Cat3ModalTab = simpleTicketsOnly
    ? "tickets"
    : initialTab && allowedTabs.some((t) => t.id === initialTab)
    ? initialTab
    : allowedTabs[0].id;
  const [activeTab, setActiveTab] = useState<Cat3ModalTab>(resolvedInitialTab);

  useEffect(() => {
    setActiveTab(resolvedInitialTab);
  }, [resolvedInitialTab, category3]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const hasValidCasper = Boolean(
    scope?.casper_fhr_id && scope.casper_fhr_id.toUpperCase() !== "NA"
  );
  const rawAgentName = scope?.agent_name?.trim();
  const hasValidAgentName = Boolean(
    rawAgentName && rawAgentName.toUpperCase() !== "NA"
  );
  const effectiveTab: Cat3ModalTab = simpleTicketsOnly ? "tickets" : activeTab;
  const needsTickets = effectiveTab === "tickets";
  const needsDetail = !simpleTicketsOnly && profileLevel !== "agent" && effectiveTab !== "tickets";

  const ticketsQuery = useRawTicketSearch(
    {
      start_date: effStart,
      end_date: effEnd,
      category_3: category3,
      region: scope?.region || undefined,
      cl: scope?.cl || undefined,
      al: scope?.al || undefined,
      source_dc: scope?.source_dc || undefined,
      dexter: scope?.dexter || undefined,
      casper_fhr_id: hasValidCasper ? scope?.casper_fhr_id : undefined,
      agent_name: hasValidAgentName ? rawAgentName : undefined,
      leg_flag: scope?.leg || undefined,
      exclude_delayed: false,
      limit: 200,
    },
    Boolean(needsTickets && category3 && effStart && effEnd)
  );

  const query = useCategory3Detail(
    category3,
    {
      start_date: effStart,
      end_date: effEnd,
      region: scope?.region || undefined,
      cl: scope?.cl || undefined,
      al: scope?.al || undefined,
      source_dc: scope?.source_dc || undefined,
      dexter: scope?.dexter || undefined,
      anchor_date: anchorYmd || undefined,
      raw_limit: 0,
    },
    Boolean(needsDetail && category3 && effStart && effEnd)
  );

  const data = query.data;
  const ticketsRows = ticketsQuery.data?.rows || [];
  const ticketsTotalCount = ticketsQuery.data?.total_count ?? ticketsQuery.data?.count ?? 0;
  const rawLeg = data?.leg || ticketsRows[0]?.leg_flag || scope?.leg || "FORWARD";
  const leg = String(rawLeg).toUpperCase();
  const isDelayed = Boolean(
    data?.is_delayed || leg === "DELAYED_DELIVERY" || leg === "DELAYED DELIVERY"
  );
  const threshold = leg === "REVERSE" ? REV_EI_THRESHOLD : FWD_EI_THRESHOLD;
  const volLabel = leg === "REVERSE" ? "OFP" : "OFD";
  const numMeta = { numeric: true } as const;

  const makeCols = useCallback(
    (dim: "cl" | "al" | "source_dc" | "dexter"): ColumnDef<Cat3DimRow, unknown>[] => {
      const first: ColumnDef<Cat3DimRow, unknown>[] = [];
      if (dim === "cl") {
        first.push({
          accessorKey: "cl",
          header: "CL",
          cell: ({ row }) => (
            <AppLink href={`/cl/${encodeURIComponent(row.original.cl || "")}`} onClick={onClose} className="font-semibold text-[var(--accent)] hover:underline">
              {row.original.cl}
            </AppLink>
          ),
        });
      } else if (dim === "al") {
        first.push({
          accessorKey: "al",
          header: "AL",
          cell: ({ row }) => (
            <AppLink href={`/al/${encodeURIComponent(row.original.al || "")}`} onClick={onClose} className="font-semibold text-[var(--accent)] hover:underline">
              {row.original.al}
            </AppLink>
          ),
        });
      } else if (dim === "source_dc") {
        first.push({
          accessorKey: "source_dc",
          header: "Source DC",
          cell: ({ row }) => (
            <AppLink href={`/source-dc/${encodeURIComponent(row.original.source_dc || "")}`} onClick={onClose} className="font-semibold text-[var(--accent)] hover:underline">
              {row.original.source_dc}
            </AppLink>
          ),
        });
      } else {
        first.push(
          {
            accessorKey: "dexter",
            header: "Dexter",
            cell: ({ row }) => (
              <AppLink href={`/dexters/${encodeURIComponent(row.original.dexter || "")}`} onClick={onClose} className="font-semibold text-[var(--accent)] hover:underline">
                {row.original.dexter}
              </AppLink>
            ),
          },
          {
            accessorKey: "source_dc",
            header: "Source DC",
            cell: ({ row }) => (
              <AppLink href={`/source-dc/${encodeURIComponent(row.original.source_dc || "")}`} onClick={onClose} className="hover:text-[var(--accent)] hover:underline">
                {row.original.source_dc}
              </AppLink>
            ),
          }
        );
      }

      return [
        ...first,
        { accessorKey: "task_count", header: () => <span className="block text-right">Tasks</span>, meta: numMeta, cell: ({ getValue }) => <span className="font-mono-num font-extrabold">{fmtInt(getValue() as number)}</span> },
        { accessorKey: "share_pct", header: () => <span className="block text-right">Share %</span>, meta: numMeta, cell: ({ getValue }) => <SharePill value={getValue() as number} /> },
        { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: numMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
        { accessorKey: "ofp", header: () => <span className="block text-right">OFP</span>, meta: numMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
        { accessorKey: "ei_per_1k", header: () => <span className="block text-right">EI (/1k {volLabel})</span>, meta: numMeta, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={threshold} /> },
      ];
    },
    [onClose, threshold, volLabel]
  );

  const clCols = useMemo(() => makeCols("cl"), [makeCols]);
  const alCols = useMemo(() => makeCols("al"), [makeCols]);
  const dcCols = useMemo(() => makeCols("source_dc"), [makeCols]);
  const dexCols = useMemo(() => makeCols("dexter"), [makeCols]);

  const tabCount = (id: Cat3ModalTab): number | string | undefined => {
    if (id === "tickets") {
      if (ticketsQuery.isLoading && !ticketsQuery.data) return "…";
      return ticketsQuery.data ? ticketsTotalCount : undefined;
    }
    if (query.isLoading) return "…";
    if (!data) return undefined;
    if (id === "cls") return data.by_cl?.length || 0;
    if (id === "als") return data.by_al?.length || 0;
    if (id === "dcs") return data.by_source_dc?.length || 0;
    if (id === "dexters") return data.by_dexter?.length || 0;
    return data.top_agents?.length || 0;
  };

  const isTicketsTab = effectiveTab === "tickets";

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-[1px] sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${category3} breakdown`}
    >
      <div className="absolute inset-0" onClick={onClose} />
      <div className="animate-modal-in relative z-10 flex max-h-[88vh] w-full max-w-[960px] flex-col overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 px-4 py-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--accent)]">
                {contextLabel}
              </span>
              <LegBadge leg={isDelayed ? "DELAYED_DELIVERY" : leg} />
              <h3 className="truncate text-[14.5px] font-extrabold text-[var(--ink-primary)]">{category3}</h3>
            </div>
            <p className="mt-0.5 text-[11.5px] text-[var(--ink-muted)]">
              {subtitleNote ? `${subtitleNote} · ` : ""}
              {dateRangeLabel} ·{" "}
              {isTicketsTab
                ? ticketsQuery.isLoading && !ticketsQuery.data
                  ? "Loading…"
                  : `${fmtInt(ticketsTotalCount)} tracking IDs`
                : query.isLoading
                ? "Loading…"
                : `${fmtInt(data?.summary?.task_count)} tasks`}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {!simpleTicketsOnly && (
              <AppLink
                href={`/cat3/${encodeURIComponent(category3)}`}
                onClick={onClose}
                className="inline-flex shrink-0 items-center rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--accent)] transition-opacity hover:opacity-90"
              >
                Full Cat 3 →
              </AppLink>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Category 3 breakdown"
              className="shrink-0 cursor-pointer rounded-md p-1 text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {!simpleTicketsOnly && allowedTabs.length > 1 && (
          <div className="border-b border-[var(--border-soft)] px-4 py-2">
            <ProfileTabs
              active={activeTab}
              onChange={setActiveTab}
              tabs={allowedTabs.map((t) => ({ id: t.id, label: t.label, count: tabCount(t.id) }))}
            />
          </div>
        )}

        <div className="relative flex-1 overflow-y-auto p-3 sm:p-4">
          {isTicketsTab ? (
            <>
              <LoadingOverlay active={ticketsQuery.isLoading} message="Loading tracking IDs..." />
              {ticketsQuery.isError ? (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--rose-border)] bg-[var(--rose-soft)] p-3 text-[12px] text-[var(--rose)]">
                  <span>Failed to load raw tracking IDs.</span>
                  <button
                    type="button"
                    onClick={() => void ticketsQuery.refetch()}
                    className="cursor-pointer rounded border border-[var(--rose-border)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-bold"
                  >
                    Retry
                  </button>
                </div>
              ) : (
                <>
                  <RawTicketsTable
                    rows={ticketsRows}
                    simpleTicketsOnly={simpleTicketsOnly}
                    defaultPageSize={15}
                    maxHeightClass="max-h-[440px]"
                    loading={ticketsQuery.isLoading}
                    fetching={ticketsQuery.isFetching}
                    emptyText="No raw tracking IDs found for this range (raw tickets are retained for the current week)."
                  />
                  {ticketsTotalCount > ticketsRows.length && (
                    <p className="mt-2 text-right text-[11px] font-medium text-[var(--ink-muted)]">
                      Showing first {fmtInt(ticketsRows.length)} of {fmtInt(ticketsTotalCount)} tracking IDs
                    </p>
                  )}
                </>
              )}
            </>
          ) : (
            <>
              <LoadingOverlay active={query.isLoading} message="Loading breakdown..." />
              {query.isError ? (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--rose-border)] bg-[var(--rose-soft)] p-3 text-[12px] text-[var(--rose)]">
                  <span>Failed to load breakdown.</span>
                  <button
                    type="button"
                    onClick={() => void query.refetch()}
                    className="cursor-pointer rounded border border-[var(--rose-border)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-bold"
                  >
                    Retry
                  </button>
                </div>
              ) : activeTab === "cls" ? (
                <DataTable
                  data={data?.by_cl || []}
                  columns={clCols}
                  initialSorting={[{ id: "task_count", desc: true }]}
                  searchable
                  searchPlaceholder="Search CL..."
                  defaultPageSize={15}
                  maxHeightClass="max-h-[440px]"
                  loading={query.isLoading}
                  emptyText="No CLs recorded for this Category 3."
                />
              ) : activeTab === "als" ? (
                <DataTable
                  data={data?.by_al || []}
                  columns={alCols}
                  initialSorting={[{ id: "task_count", desc: true }]}
                  searchable
                  searchPlaceholder="Search AL..."
                  defaultPageSize={15}
                  maxHeightClass="max-h-[440px]"
                  loading={query.isLoading}
                  emptyText="No ALs recorded for this Category 3."
                />
              ) : activeTab === "dcs" ? (
                <DataTable
                  data={data?.by_source_dc || []}
                  columns={dcCols}
                  initialSorting={[{ id: "task_count", desc: true }]}
                  searchable
                  searchPlaceholder="Search Source DC..."
                  defaultPageSize={15}
                  maxHeightClass="max-h-[440px]"
                  loading={query.isLoading}
                  emptyText="No Source DCs recorded for this Category 3."
                />
              ) : activeTab === "dexters" ? (
                <DataTable
                  data={data?.by_dexter || []}
                  columns={dexCols}
                  initialSorting={[{ id: "task_count", desc: true }]}
                  searchable
                  searchPlaceholder="Search Dexter, Source DC..."
                  defaultPageSize={15}
                  maxHeightClass="max-h-[440px]"
                  loading={query.isLoading}
                  emptyText="No Dexters recorded for this Category 3."
                />
              ) : (
                <TopAgentsTable
                  agents={data?.top_agents || []}
                  showDexter={profileLevel === "source_dc"}
                  scopeSourceDc={scope?.source_dc}
                  scopeDexter={scope?.dexter}
                  periodsMeta={periodEiMatrix?.periods}
                  defaultPageSize={15}
                  loading={query.isLoading}
                  fetching={query.isFetching}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** Rich detailed Category 3 panel for the `Cat 3` mini-nav tab inside every profile. */
export function ProfileCat3Detail({
  rows,
  title = "Category 3 Detailed View",
  contextLabel = "this profile",
  profileLevel = "agent",
  scope,
  loading,
}: {
  rows: Cat3Row[];
  title?: string;
  contextLabel?: string;
  profileLevel?: ProfileLevel;
  scope?: {
    region?: string;
    cl?: string;
    al?: string;
    source_dc?: string;
    dexter?: string;
  };
  loading?: boolean;
}) {
  const [selectedCat, setSelectedCat] = useState<string | null>(null);
  const canDrill = profileLevel !== "agent";
  const total = useMemo(() => rows.reduce((a, r) => a + (Number(r.task_count) || 0), 0), [rows]);
  const colorByCat = useMemo(() => {
    const map = new Map<string, string>();
    rows.forEach((r, idx) => map.set(r.category_3, getDistinctCatColor(idx)));
    return map;
  }, [rows]);

  const drillHint =
    profileLevel === "region"
      ? "Click any category to view CLs & ALs."
      : profileLevel === "cl"
      ? "Click any category to view ALs."
      : profileLevel === "al"
      ? "Click any category to view Source DCs & Dexters."
      : profileLevel === "source_dc"
      ? "Click any category to view Dexters & Agents."
      : profileLevel === "dexter"
      ? "Click any category to view defaulting Agents."
      : "Category 3 breakdown for this agent.";

  const cols = useMemo<ColumnDef<Cat3Row, unknown>[]>(
    () => [
      {
        accessorKey: "category_3",
        header: "Category 3",
        cell: ({ row }) => {
          const cat = row.original.category_3;
          const color = colorByCat.get(cat) || CHART_PALETTE.slate;
          return (
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
              {isSafetyCat3(cat) && (
                <span className="inline-flex items-center rounded border border-[var(--rose-border)] bg-[var(--rose-soft)] px-1 py-0.5 text-[10px] font-bold text-[var(--rose)]">
                  SAFETY
                </span>
              )}
              {canDrill ? (
                <button
                  type="button"
                  onClick={() => setSelectedCat(cat)}
                  className="cursor-pointer text-left font-semibold text-[var(--accent)] hover:underline"
                >
                  {cat}
                </button>
              ) : (
                <span className="font-semibold text-[var(--ink-primary)]">{cat}</span>
              )}
            </div>
          );
        },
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
        cell: ({ getValue }) => <span className="font-mono-num font-extrabold">{fmtInt(getValue() as number)}</span>,
      },
      {
        accessorKey: "share_pct",
        header: () => <span className="block text-right">Share %</span>,
        meta: { numeric: true },
        cell: ({ row }) => {
          const pct = total > 0 ? ((Number(row.original.task_count) || 0) / total) * 100 : Number(row.original.share_pct || 0);
          return <SharePill value={pct} />;
        },
      },
      {
        accessorKey: "dexter_count",
        header: () => <span className="block text-right">Hubs</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => fmtInt(getValue() as number),
      },
    ],
    [colorByCat, total, canDrill]
  );

  return (
    <>
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-4">
          <Category3Card rows={rows} title="Category 3 Distribution" loading={loading} />
        </div>
        <div className="min-w-0 xl:col-span-8">
          <SectionCard
            title={`${title} (${fmtInt(rows.length)})`}
            subtitle={`All Category 3 drivers for ${contextLabel}. ${drillHint}`}
            bodyClassName="p-0"
          >
            <DataTable
              data={rows}
              columns={cols}
              initialSorting={[{ id: "task_count", desc: true }]}
              searchable
              searchPlaceholder="Search Category 3..."
              defaultPageSize={20}
              maxHeightClass="max-h-[520px]"
              loading={loading}
              emptyText="No Category 3 tasks recorded for this profile."
            />
          </SectionCard>
        </div>
      </div>

      {canDrill && selectedCat && (
        <ProfileCat3BreakdownModal
          category3={selectedCat}
          profileLevel={profileLevel}
          scope={scope}
          contextLabel={contextLabel}
          onClose={() => setSelectedCat(null)}
        />
      )}
    </>
  );
}
