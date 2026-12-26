"use client";

import React, { useMemo, useState } from "react";
import { AppLink } from "@/components/layout/PreserveQueryLink";
import type { ColumnDef } from "@tanstack/react-table";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useAgentAnalytics } from "@/lib/api/hooks";
import {
  FWD_EI_THRESHOLD,
  REV_EI_THRESHOLD,
  type DexterRow,
} from "@/lib/contracts/escalation";
import { fmtInt } from "@/lib/aggregation/math";
import { DataTable } from "@/components/data-table/DataTable";
import { DirectDcBadge, EiBadge, isDirectParentDc } from "@/components/ui/Badges";
import { PageHeader, RankedNumbersCard, SectionCard, SummaryKpiStrip } from "@/components/layout/PageChrome";
import { PeriodEiStrip } from "@/components/layout/PeriodEiStrip";
import { ProfileTrendCard } from "@/components/layout/ProfileSections";
import { DonutChart, getDistinctCatColor } from "@/components/charts/Charts";
import { agentProfileHref } from "@/components/tables/TopAgentsTable";

interface MiniTopItem {
  key: string;
  name: string;
  sub: string;
  primary: string;
  href: string;
  breach?: boolean;
}

function Top3MiniCard({
  title,
  items,
  loading,
}: {
  title: string;
  items: MiniTopItem[];
  loading?: boolean;
}) {
  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-card">
      <div className="border-b border-[var(--border-soft)] bg-[var(--bg-subtle)]/50 px-2.5 py-1.5 text-[10.5px] font-extrabold uppercase tracking-wide text-[var(--ink-secondary)]">
        {title}
      </div>
      {loading ? (
        <div className="space-y-1.5 p-2.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-6 animate-pulse rounded bg-[var(--bg-subtle)]" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="px-2.5 py-4 text-center text-[11px] text-[var(--ink-faint)]">No data</div>
      ) : (
        <div className="divide-y divide-[var(--border-soft)]">
          {items.map((it, idx) => (
            <AppLink
              key={it.key}
              href={it.href}
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 transition-colors hover:bg-[var(--accent-soft)]"
            >
              <div className="flex min-w-0 items-center gap-1.5">
                <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded bg-[var(--bg-subtle)] font-mono-num text-[9.5px] font-bold text-[var(--ink-secondary)]">
                  {idx + 1}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-[11.5px] font-bold text-[var(--ink-primary)]" title={it.name}>
                    {it.name}
                  </div>
                  <div className="truncate font-mono-num text-[10px] text-[var(--ink-muted)]">{it.sub}</div>
                </div>
              </div>
              <span
                className={`shrink-0 font-mono-num text-[11.5px] font-extrabold ${
                  it.breach ? "text-[var(--rose)]" : "text-[var(--accent)]"
                }`}
              >
                {it.primary}
              </span>
            </AppLink>
          ))}
        </div>
      )}
    </div>
  );
}

export function OverviewView() {
  const { filteredModel, summaryLoading, summaryFetching, startDate, endDate, filters } = useWorkspace();
  const s = filteredModel?.summary;
  const [showZeroDenomParents, setShowZeroDenomParents] = useState(false);

  const agentTopQuery = useAgentAnalytics(
    {
      start_date: startDate,
      end_date: endDate,
      granularity: "daily",
      region: filters.region || undefined,
      cl: filters.cl || undefined,
      al: filters.al || undefined,
      source_dc: filters.source_dc || undefined,
      dexter: filters.dexter || undefined,
      limit: 50,
    },
    Boolean(startDate && endDate)
  );

  const top3 = useMemo(() => {
    const cls = [...(filteredModel?.by_cl || [])]
      .sort((a, b) => (b.total_tasks || 0) - (a.total_tasks || 0))
      .slice(0, 3)
      .map<MiniTopItem>((r) => ({
        key: r.cl,
        name: r.cl,
        sub: `F ${fmtInt(r.forward_task)} · R ${fmtInt(r.reverse_task)}`,
        primary: r.fwd_task_per_1k !== null ? `${Number(r.fwd_task_per_1k).toFixed(2)}` : fmtInt(r.total_tasks),
        href: `/cl/${encodeURIComponent(r.cl)}`,
        breach: r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD,
      }));
    const als = [...(filteredModel?.by_al || [])]
      .sort((a, b) => (b.total_tasks || 0) - (a.total_tasks || 0))
      .slice(0, 3)
      .map<MiniTopItem>((r) => ({
        key: r.al,
        name: r.al,
        sub: `F ${fmtInt(r.forward_task)} · R ${fmtInt(r.reverse_task)}`,
        primary: r.fwd_task_per_1k !== null ? `${Number(r.fwd_task_per_1k).toFixed(2)}` : fmtInt(r.total_tasks),
        href: `/al/${encodeURIComponent(r.al)}`,
        breach: r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD,
      }));
    const dcs = [...(filteredModel?.by_source_dc || [])]
      .sort((a, b) => (b.total_tasks || 0) - (a.total_tasks || 0))
      .slice(0, 3)
      .map<MiniTopItem>((r) => ({
        key: r.source_dc,
        name: r.source_dc,
        sub: `F ${fmtInt(r.forward_task)} · R ${fmtInt(r.reverse_task)}`,
        primary: r.fwd_task_per_1k !== null ? `${Number(r.fwd_task_per_1k).toFixed(2)}` : fmtInt(r.total_tasks),
        href: `/source-dc/${encodeURIComponent(r.source_dc)}`,
        breach: r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD,
      }));
    const dexters = [...(filteredModel?.by_dexter || [])]
      .filter((r) => !(isDirectParentDc(r) && (Number(r.ofd) || 0) === 0))
      .sort((a, b) => (b.total_tasks || 0) - (a.total_tasks || 0))
      .slice(0, 3)
      .map<MiniTopItem>((r) => ({
        key: r.dexter,
        name: r.dexter,
        sub: `${r.source_dc} · F ${fmtInt(r.forward_task)} · R ${fmtInt(r.reverse_task)}`,
        primary: r.fwd_task_per_1k !== null ? `${Number(r.fwd_task_per_1k).toFixed(2)}` : fmtInt(r.total_tasks),
        href: `/dexters/${encodeURIComponent(r.dexter)}`,
        breach: r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD,
      }));
    const agents = [...(agentTopQuery.data?.agents || [])]
      .sort((a, b) => (b.total_task || 0) - (a.total_task || 0))
      .slice(0, 3)
      .map<MiniTopItem>((a) => ({
        key: `${a.casper_fhr_id}-${a.agent_name}`,
        name: a.agent_name,
        sub: `${a.dc} · F ${fmtInt(a.forward_task)} · R ${fmtInt(a.reverse_task)}`,
        primary: fmtInt(a.total_task),
        href: agentProfileHref({
          casper_fhr_id: a.casper_fhr_id,
          agent_name: a.agent_name,
          dexter: a.dc,
          source_dc: a.source_dc,
        }),
      }));
    return { cls, als, dcs, dexters, agents };
  }, [filteredModel, agentTopQuery.data?.agents]);

  const breaching = useMemo(() => {
    const list = (filteredModel?.by_dexter || []).filter((h) => {
      const isParent = isDirectParentDc(h);
      const isZeroDenomParent = isParent && (Number(h.ofd) || 0) === 0 && (Number(h.ofp) || 0) === 0;
      if (isZeroDenomParent && !showZeroDenomParents) return false;
      return (
        (h.fwd_task_per_1k !== null && h.fwd_task_per_1k > FWD_EI_THRESHOLD) ||
        (h.rev_task_per_1k !== null && h.rev_task_per_1k > REV_EI_THRESHOLD)
      );
    });
    return [...list].sort((a, b) => {
      // Never float direct parent rows with OFD === 0 above real child hub breaches
      const aZeroParent = isDirectParentDc(a) && (Number(a.ofd) || 0) === 0 ? 1 : 0;
      const bZeroParent = isDirectParentDc(b) && (Number(b.ofd) || 0) === 0 ? 1 : 0;
      if (aZeroParent !== bZeroParent) return aZeroParent - bZeroParent;
      const ra = Math.max((a.fwd_task_per_1k ?? 0) / FWD_EI_THRESHOLD, (a.rev_task_per_1k ?? 0) / REV_EI_THRESHOLD);
      const rb = Math.max((b.fwd_task_per_1k ?? 0) / FWD_EI_THRESHOLD, (b.rev_task_per_1k ?? 0) / REV_EI_THRESHOLD);
      return rb - ra;
    });
  }, [filteredModel?.by_dexter, showZeroDenomParents]);

  const columns = useMemo<ColumnDef<DexterRow, unknown>[]>(
    () => [
      {
        accessorKey: "dexter",
        header: "Dexter",
        cell: ({ row }) => {
          const isParent = isDirectParentDc(row.original);
          return (
            <span className="inline-flex items-center gap-1.5">
              <AppLink
                href={`/dexters/${encodeURIComponent(row.original.dexter)}`}
                className="font-semibold text-[var(--accent)] hover:underline"
              >
                {row.original.dexter}
              </AppLink>
              {isParent && <DirectDcBadge />}
            </span>
          );
        },
      },
      {
        accessorKey: "source_dc",
        header: "Source DC",
        cell: ({ row }) => (
          <AppLink
            href={`/source-dc/${encodeURIComponent(row.original.source_dc)}`}
            className="hover:text-[var(--accent)] hover:underline"
          >
            {row.original.source_dc}
          </AppLink>
        ),
      },
      { accessorKey: "region", header: "Region" },
      {
        accessorKey: "ofd",
        header: () => <span className="block text-right">OFD</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => fmtInt(getValue() as number),
      },
      {
        accessorKey: "forward_task",
        header: () => <span className="block text-right">Fwd (incl. Delayed)</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => (
          <span className="font-semibold text-[#4F46E5] dark:text-[#818CF8]">
            {fmtInt(getValue() as number)}
          </span>
        ),
      },
      {
        accessorKey: "fwd_task_per_1k",
        header: () => <span className="block text-right">Fwd EI</span>,
        meta: { numeric: true },
        cell: ({ row, getValue }) =>
          isDirectParentDc(row.original) && (Number(row.original.ofd) || 0) === 0 ? (
            <span className="text-[11px] font-medium text-[var(--ink-faint)]">Direct DC</span>
          ) : (
            <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} />
          ),
      },
      {
        accessorKey: "reverse_task",
        header: () => <span className="block text-right">Rev</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => (
          <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF]">
            {fmtInt(getValue() as number)}
          </span>
        ),
      },
      {
        accessorKey: "rev_task_per_1k",
        header: () => <span className="block text-right">Rev EI</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} />,
      },
      {
        accessorKey: "total_tasks",
        header: () => <span className="block text-right">Total</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => <span className="font-extrabold">{fmtInt(getValue() as number)}</span>,
      },
    ],
    []
  );

  const hiddenParentCount = useMemo(
    () =>
      (filteredModel?.by_dexter || []).filter(
        (h) => isDirectParentDc(h) && (Number(h.ofd) || 0) === 0 && (Number(h.ofp) || 0) === 0
      ).length,
    [filteredModel?.by_dexter]
  );

  const topCats = (filteredModel?.by_category_3 || []).slice(0, 8);
  const totalCatTasks = Math.max(
    1,
    (filteredModel?.by_category_3 || []).reduce((a, c) => a + (Number(c.task_count) || 0), 0)
  );
  const fwdTotal = Number(s?.total_forward_task) || 0;
  const revTotal = Number(s?.total_reverse_task) || 0;
  const ofdTotal = Number(s?.total_ofd) || 0;
  const ofpTotal = Number(s?.total_ofp) || 0;
  const fwdShare = fwdTotal + revTotal > 0 ? ((fwdTotal / (fwdTotal + revTotal)) * 100).toFixed(1) : "0.0";
  const revShare = fwdTotal + revTotal > 0 ? ((revTotal / (fwdTotal + revTotal)) * 100).toFixed(1) : "0.0";

  return (
    <div className="space-y-3">
      <PageHeader
        title="Overview"
        subtitle="Network-wide escalation health. Forward counts include DELAYED_DELIVERY tasks."
      />
      <SummaryKpiStrip summary={s} loading={summaryLoading} />

      {/* 5-Period EI Strip: Today · Yesterday · This Week · Prev Week · Prev-Prev Week */}
      <PeriodEiStrip
        scope={{
          region: filters.region || undefined,
          cl: filters.cl || undefined,
          al: filters.al || undefined,
          source_dc: filters.source_dc || undefined,
          dexter: filters.dexter || undefined,
          leg: filters.leg || undefined,
        }}
      />

      {/* Top 3 Hierarchical Snapshot: CL · AL · Source DC · Dexter · Agent */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <Top3MiniCard title="Top 3 CLs (Fwd EI)" items={top3.cls} loading={summaryLoading} />
        <Top3MiniCard title="Top 3 ALs (Fwd EI)" items={top3.als} loading={summaryLoading} />
        <Top3MiniCard title="Top 3 Source DCs (Fwd EI)" items={top3.dcs} loading={summaryLoading} />
        <Top3MiniCard title="Top 3 Dexters (Fwd EI)" items={top3.dexters} loading={summaryLoading} />
        <Top3MiniCard title="Top 3 Agents (Tasks)" items={top3.agents} loading={agentTopQuery.isLoading} />
      </div>

      {/* Row 2: Perfectly balanced Trend + Forward/Reverse Split */}
      <div className="grid grid-cols-1 items-stretch gap-3 xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-8">
          <ProfileTrendCard title="Network Trend" dailyTrend={filteredModel?.daily_trend || []} loading={summaryLoading} />
        </div>
        <div className="min-w-0 xl:col-span-4">
          <SectionCard
            title="Forward vs Reverse Split"
            subtitle="Share of total escalation tasks"
            className="flex h-full flex-col"
            bodyClassName="flex flex-1 flex-col justify-between p-3"
          >
            <div className="flex flex-1 items-center justify-center">
              <DonutChart
                labels={["Forward (incl. Delayed)", "Reverse"]}
                data={[fwdTotal, revTotal]}
                colors={["#4F46E5", "#0F766E"]}
                centerText={fmtInt(s?.total_tasks)}
                centerSubtext="total"
                sizeClassName="h-[140px] w-[140px]"
              />
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2 text-[11.5px]">
              <div className="rounded-md border border-[#c7d2fe] bg-[#eef2ff] px-2.5 py-1.5 dark:border-[#4f46e5]/40 dark:bg-[#4f46e5]/15">
                <div className="flex items-center justify-between font-bold text-[#4F46E5] dark:text-[#A5B4FC]">
                  <span>Forward</span>
                  <span className="font-mono-num">{fwdShare}%</span>
                </div>
                <div className="font-mono-num text-[16px] font-extrabold text-[var(--ink-primary)]">
                  {fmtInt(fwdTotal)}
                </div>
                <div className="font-mono-num text-[10px] font-semibold text-[var(--ink-muted)]">
                  OFD: {fmtInt(ofdTotal)}
                </div>
              </div>
              <div className="rounded-md border border-[#99f6e4] bg-[#f0fdfa] px-2.5 py-1.5 dark:border-[#0f766e]/50 dark:bg-[#0f766e]/20">
                <div className="flex items-center justify-between font-bold text-[#0F766E] dark:text-[#5EEAD4]">
                  <span>Reverse</span>
                  <span className="font-mono-num">{revShare}%</span>
                </div>
                <div className="font-mono-num text-[16px] font-extrabold text-[var(--ink-primary)]">
                  {fmtInt(revTotal)}
                </div>
                <div className="font-mono-num text-[10px] font-semibold text-[var(--ink-muted)]">
                  OFP: {fmtInt(ofpTotal)}
                </div>
              </div>
            </div>
          </SectionCard>
        </div>
      </div>

      {/* Row 3: Perfectly balanced Top Category 3 Drivers + Breaching Dexter Hubs */}
      <div className="grid grid-cols-1 items-start gap-3 xl:grid-cols-12">
        <div className="min-w-0 xl:col-span-4">
          <RankedNumbersCard
            title="Top Category 3 Drivers"
            subtitle="Delayed categories count as Forward"
            valueLabel="Tasks · Share"
            emptyText="No categories."
            items={topCats.map((c, idx) => ({
              key: `${c.category_3}-${c.leg}`,
              label: c.category_3,
              sublabel: c.leg === "REVERSE" ? "Reverse" : c.is_delayed ? "Delayed (Forward)" : "Forward",
              value: c.task_count,
              sharePct: (Number(c.task_count) / totalCatTasks) * 100,
              color: getDistinctCatColor(idx),
            }))}
          />
        </div>
        <div className="min-w-0 xl:col-span-8">
          <SectionCard
            title={`Breaching Dexter Hubs (${fmtInt(breaching.length)})`}
            subtitle={`Forward EI > ${FWD_EI_THRESHOLD} or Reverse EI > ${REV_EI_THRESHOLD}`}
            bodyClassName="p-0"
          >
            <DataTable
              data={breaching}
              columns={columns}
              initialSorting={[{ id: "total_tasks", desc: true }]}
              stickyFirstCol
              searchable
              searchPlaceholder="Search breaching hub, Source DC, region..."
              defaultPageSize={10}
              maxHeightClass="max-h-[440px]"
              loading={summaryLoading}
              fetching={summaryFetching}
              emptyText="No breaches in current scope."
              toolbarExtra={
                hiddenParentCount > 0 ? (
                  <button
                    type="button"
                    onClick={() => setShowZeroDenomParents((v) => !v)}
                    className={`cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      showZeroDenomParents
                        ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    {showZeroDenomParents ? "Hide" : "Show"} zero-OFD Direct DC rows ({fmtInt(hiddenParentCount)})
                  </button>
                ) : undefined
              }
            />
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
