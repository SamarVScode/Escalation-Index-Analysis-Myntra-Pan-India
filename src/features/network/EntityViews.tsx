"use client";

import React, { useMemo, useState } from "react";
import { AppLink } from "@/components/layout/PreserveQueryLink";
import type { ColumnDef } from "@tanstack/react-table";
import { Building2, MapPin, User, Users, Warehouse } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useHubDetail, useRawTicketSearch, useSourceDcDetail } from "@/lib/api/hooks";
import {
  FWD_EI_THRESHOLD,
  REV_EI_THRESHOLD,
  type DexterRow,
  type SourceDCRow,
  type SourceDCDetailResponse,
} from "@/lib/contracts/escalation";
import { fmtInt } from "@/lib/aggregation/math";
import { DataTable } from "@/components/data-table/DataTable";
import { DataStatusBadge, DirectDcBadge, EiBadge, isDirectParentDc } from "@/components/ui/Badges";
import { MetricKpiStrip, PageHeader, ProfileTabs, SectionCard, SummaryKpiStrip } from "@/components/layout/PageChrome";
import { PeriodEiStrip } from "@/components/layout/PeriodEiStrip";
import { Category3Card, ProfileCat3Detail, ProfileTrendCard, Top3MiniCard } from "@/components/layout/ProfileSections";
import { TopAgentsTable, agentProfileHref } from "@/components/tables/TopAgentsTable";
import { RawTicketsTable } from "@/components/tables/RawTicketsTable";

const numMeta = { numeric: true } as const;

function sourceDcColumns(): ColumnDef<SourceDCRow, unknown>[] {
  return [
    {
      accessorKey: "source_dc",
      header: "Source DC",
      cell: ({ row }) => (
        <AppLink
          href={`/source-dc/${encodeURIComponent(row.original.source_dc)}`}
          className="font-semibold text-[var(--accent)] hover:underline"
        >
          {row.original.source_dc}
        </AppLink>
      ),
    },
    { accessorKey: "region", header: "Region" },
    {
      accessorKey: "al",
      header: "AL",
      cell: ({ getValue }) => {
        const al = String(getValue() || "");
        return al && al !== "Unassigned" ? (
          <AppLink href={`/al/${encodeURIComponent(al)}`} className="hover:text-[var(--accent)] hover:underline">
            {al}
          </AppLink>
        ) : (
          <span className="text-[var(--ink-faint)]">—</span>
        );
      },
    },
    {
      accessorKey: "cl",
      header: "CL",
      cell: ({ getValue }) => {
        const cl = String(getValue() || "");
        return cl && cl !== "Unassigned" ? (
          <AppLink href={`/cl/${encodeURIComponent(cl)}`} className="hover:text-[var(--accent)] hover:underline">
            {cl}
          </AppLink>
        ) : (
          <span className="text-[var(--ink-faint)]">—</span>
        );
      },
    },
    {
      id: "child_dexters",
      header: () => <span className="block text-right">Hubs</span>,
      accessorFn: (r) => r.dexter_count ?? r.child_dexter_count ?? 0,
      meta: numMeta,
      cell: ({ row }) => {
        const totalHubs = Number(row.original.dexter_count ?? 0);
        const childHubs = Number(row.original.child_dexter_count ?? 0);
        const title =
          childHubs > 0 && totalHubs > childHubs
            ? `${childHubs} child hubs + ${totalHubs - childHubs} direct DC row`
            : `${totalHubs} mapped hub${totalHubs === 1 ? "" : "s"}`;
        return (
          <span
            title={title}
            className="inline-flex items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono-num text-[10.5px] font-bold text-[var(--ink-secondary)]"
          >
            {fmtInt(totalHubs)}
          </span>
        );
      },
    },
    { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: numMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
    {
      accessorKey: "forward_task",
      header: () => <span className="block text-right">Fwd</span>,
      meta: numMeta,
      cell: ({ getValue }) => (
        <span className="font-semibold text-[#4F46E5] dark:text-[#818CF8]">{fmtInt(getValue() as number)}</span>
      ),
    },
    { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: numMeta, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
    { accessorKey: "ofp", header: () => <span className="block text-right">OFP</span>, meta: numMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
    {
      accessorKey: "reverse_task",
      header: () => <span className="block text-right">Rev</span>,
      meta: numMeta,
      cell: ({ getValue }) => (
        <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF]">{fmtInt(getValue() as number)}</span>
      ),
    },
    { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: numMeta, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
    { accessorKey: "total_tasks", header: () => <span className="block text-right">Total</span>, meta: numMeta, cell: ({ getValue }) => <span className="font-extrabold">{fmtInt(getValue() as number)}</span> },
  ];
}

function dexterDirectoryColumns(): ColumnDef<DexterRow, unknown>[] {
  return [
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
          className="font-medium hover:text-[var(--accent)] hover:underline"
        >
          {row.original.source_dc}
        </AppLink>
      ),
    },
    { accessorKey: "al", header: "AL" },
    { accessorKey: "cl", header: "CL" },
    { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: numMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
    {
      accessorKey: "forward_task",
      header: () => <span className="block text-right">Fwd</span>,
      meta: numMeta,
      cell: ({ getValue }) => (
        <span className="font-semibold text-[#4F46E5] dark:text-[#818CF8]">{fmtInt(getValue() as number)}</span>
      ),
    },
    { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: numMeta, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
    { accessorKey: "ofp", header: () => <span className="block text-right">OFP</span>, meta: numMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
    {
      accessorKey: "reverse_task",
      header: () => <span className="block text-right">Rev</span>,
      meta: numMeta,
      cell: ({ getValue }) => (
        <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF]">{fmtInt(getValue() as number)}</span>
      ),
    },
    { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: numMeta, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
    { accessorKey: "total_tasks", header: () => <span className="block text-right">Total</span>, meta: numMeta, cell: ({ getValue }) => <span className="font-extrabold">{fmtInt(getValue() as number)}</span> },
    { accessorKey: "data_status", header: "Status", cell: ({ getValue }) => <DataStatusBadge status={String(getValue() || "OK")} /> },
  ];
}

export function SourceDCListView() {
  const { filteredModel, summaryLoading, summaryFetching } = useWorkspace();
  const rows = filteredModel?.by_source_dc || [];
  const columns = useMemo(() => sourceDcColumns(), []);
  const stats = useMemo(() => {
    const breaching = rows.filter(
      (r) =>
        (r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD) ||
        (r.rev_task_per_1k !== null && r.rev_task_per_1k > REV_EI_THRESHOLD)
    ).length;
    const totalHubs = rows.reduce((a, r) => a + (Number(r.dexter_count ?? r.child_dexter_count) || 0), 0);
    const childHubs = rows.reduce((a, r) => a + (Number(r.child_dexter_count) || 0), 0);
    const directHubs = Math.max(0, totalHubs - childHubs);
    const worst = [...rows]
      .filter((r) => (Number(r.ofd) || 0) > 0)
      .sort((a, b) => (b.fwd_task_per_1k ?? 0) - (a.fwd_task_per_1k ?? 0))[0];
    return { breaching, totalHubs, childHubs, directHubs, worst };
  }, [rows]);
  return (
    <div className="space-y-3">
      <PageHeader
        title="Source DC"
        subtitle="Source DC directory and child hub count. Click any Source DC to open its focused profile."
      />
      <MetricKpiStrip
        ariaLabel="Source DC directory KPIs"
        loading={summaryLoading}
        items={[
          {
            label: "Total Source DCs",
            value: fmtInt(rows.length),
            sub: "Parent DCs per dc_mapping",
          },
          {
            label: "Breaching Source DCs",
            value: fmtInt(stats.breaching),
            accentClass: stats.breaching > 0 ? "text-[var(--rose)]" : "text-[var(--emerald)]",
            sub: `Fwd > ${FWD_EI_THRESHOLD} or Rev > ${REV_EI_THRESHOLD}`,
          },
          {
            label: "Highest Fwd EI Source DC",
            value: stats.worst ? stats.worst.source_dc : "—",
            accentClass: "text-[#4F46E5] dark:text-[#818CF8]",
            badge: stats.worst ? <EiBadge value={stats.worst.fwd_task_per_1k} threshold={FWD_EI_THRESHOLD} /> : undefined,
            sub: stats.worst ? `Fwd ${fmtInt(stats.worst.forward_task)} / ${fmtInt(stats.worst.ofd)} OFD` : "No OFD volume",
          },
          {
            label: "Total Mapped Hubs",
            value: fmtInt(stats.totalHubs),
            sub: `${fmtInt(stats.childHubs)} sub-hubs · ${fmtInt(stats.directHubs)} direct/standalone`,
          },
        ]}
      />
      <SectionCard title={`All Source DCs (${fmtInt(rows.length)})`} bodyClassName="p-0" className="min-w-0">
        <DataTable
          data={rows}
          columns={columns}
          initialSorting={[{ id: "total_tasks", desc: true }]}
          stickyFirstCol
          searchable
          searchPlaceholder="Search Source DC, region, AL, CL..."
          defaultPageSize={25}
          maxHeightClass="max-h-[620px]"
          loading={summaryLoading}
          fetching={summaryFetching}
        />
      </SectionCard>
    </div>
  );
}

export function SourceDCProfileView({ sourceDc }: { sourceDc: string }) {
  const { startDate, endDate } = useWorkspace();
  const [tab, setTab] = useState<"overview" | "dexters" | "agents" | "cat3" | "tickets">("overview");
  const { data, isLoading, isFetching } = useSourceDcDetail(sourceDc, startDate, endDate, 0);
  const ticketsQuery = useRawTicketSearch(
    { start_date: startDate, end_date: endDate, source_dc: sourceDc, exclude_delayed: false, limit: 500 },
    tab === "tickets"
  );

  const dexterRows = data?.dexters || [];
  const childHubCount = useMemo(
    () => dexterRows.filter((d) => !isDirectParentDc({ ...d, source_dc: d.source_dc || sourceDc })).length,
    [dexterRows, sourceDc]
  );

  const childColumns = useMemo<ColumnDef<SourceDCDetailResponse["dexters"][number], unknown>[]>(
    () => [
      {
        accessorKey: "dexter",
        header: "Dexter Hub",
        cell: ({ row }) => {
          const isParent = isDirectParentDc({
            is_parent_dc: row.original.is_parent_dc,
            dexter: row.original.dexter,
            source_dc: row.original.source_dc || sourceDc,
          });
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
      { accessorKey: "city", header: "City", cell: ({ getValue }) => <span className="text-[var(--ink-secondary)]">{String(getValue() || "—")}</span> },
      { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: numMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
      {
        accessorKey: "forward_task",
        header: () => <span className="block text-right">Fwd</span>,
        meta: numMeta,
        cell: ({ getValue }) => (
          <span className="font-semibold text-[#4F46E5] dark:text-[#818CF8]">{fmtInt(getValue() as number)}</span>
        ),
      },
      { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: numMeta, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
      { accessorKey: "ofp", header: () => <span className="block text-right">OFP</span>, meta: numMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
      {
        accessorKey: "reverse_task",
        header: () => <span className="block text-right">Rev</span>,
        meta: numMeta,
        cell: ({ getValue }) => (
          <span className="font-semibold text-[#0F766E] dark:text-[#2DD4BF]">{fmtInt(getValue() as number)}</span>
        ),
      },
      { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: numMeta, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
      { accessorKey: "total_tasks", header: () => <span className="block text-right">Total</span>, meta: numMeta, cell: ({ getValue }) => <span className="font-extrabold">{fmtInt(getValue() as number)}</span> },
      { accessorKey: "data_status", header: "Status", cell: ({ getValue }) => <DataStatusBadge status={String(getValue() || "OK")} /> },
    ],
    [sourceDc]
  );

  const meta = data?.meta;
  const agentsCount = data?.top_agents?.length || 0;
  const srcRawCount = ticketsQuery.data ? ticketsQuery.data.total_count : (data?.summary?.total_tasks ?? 0);
  const srcCat3Count = data?.by_category_3?.length ?? 0;

  return (
    <div className="space-y-3">
      <PageHeader
        title={sourceDc}
        profileType="Source DC Profile"
        subtitle={`Focused escalation summary for ${sourceDc} · ${startDate} to ${endDate}`}
        breadcrumbs={[
          { label: "Source DC", href: "/source-dc" },
          ...(meta?.cl && meta.cl !== "Unassigned" ? [{ label: meta.cl, href: `/cl/${encodeURIComponent(meta.cl)}` }] : []),
          ...(meta?.al && meta.al !== "Unassigned" ? [{ label: meta.al, href: `/al/${encodeURIComponent(meta.al)}` }] : []),
          { label: sourceDc },
        ]}
        metaRow={
          <>
            {meta?.region && (
              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11.5px] font-semibold text-[var(--ink-secondary)]">
                <MapPin className="h-3 w-3 text-[var(--ink-muted)]" />
                {meta.region}
              </span>
            )}
            {meta?.al && meta.al !== "Unassigned" && (
              <AppLink
                href={`/al/${encodeURIComponent(meta.al)}`}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11.5px] font-semibold text-[var(--ink-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--accent)]"
              >
                <User className="h-3 w-3" /> AL: {meta.al}
              </AppLink>
            )}
            {meta?.cl && meta.cl !== "Unassigned" && (
              <AppLink
                href={`/cl/${encodeURIComponent(meta.cl)}`}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11.5px] font-semibold text-[var(--ink-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--accent)]"
              >
                <Users className="h-3 w-3" /> CL: {meta.cl}
              </AppLink>
            )}
            <span className="inline-flex items-center gap-1 rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono-num text-[11px] font-bold text-[var(--accent)]">
              <Warehouse className="h-3 w-3" />{" "}
              {childHubCount > 0
                ? `${fmtInt(childHubCount)} Child ${childHubCount === 1 ? "Dexter" : "Dexters"}`
                : `${fmtInt(dexterRows.length)} Direct ${dexterRows.length === 1 ? "Hub" : "Hubs"}`}
            </span>
          </>
        }
      />

      <SummaryKpiStrip summary={data?.summary} loading={isLoading} contextLabel={sourceDc} />

      <ProfileTabs
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "overview", label: "Overview" },
          { id: "dexters", label: "Dexters", count: isLoading && !dexterRows.length ? "…" : dexterRows.length },
          { id: "agents", label: "Agents", count: isLoading && !agentsCount ? "…" : agentsCount },
          { id: "cat3", label: "Cat 3", count: isLoading && srcCat3Count === 0 ? "…" : srcCat3Count },
          { id: "tickets", label: "Tickets", count: (isLoading && !ticketsQuery.data && srcRawCount === 0) ? "…" : srcRawCount },
        ]}
      />

      {tab === "overview" && (
        <div className="space-y-3">
          <PeriodEiStrip scope={{ source_dc: sourceDc }} />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <Top3MiniCard
              title="Top 3 Dexters"
              loading={isLoading}
              items={[...dexterRows].filter((r) => !(isDirectParentDc({ ...r, source_dc: r.source_dc || sourceDc }) && (Number(r.ofd) || 0) === 0)).sort((a, b) => b.total_tasks - a.total_tasks).slice(0, 3).map((r) => ({
                key: r.dexter,
                name: r.dexter,
                sub: `F ${fmtInt(r.forward_task)}/${fmtInt(r.ofd)} · R ${fmtInt(r.reverse_task)}/${fmtInt(r.ofp)}`,
                primary: r.fwd_task_per_1k !== null ? r.fwd_task_per_1k.toFixed(2) : fmtInt(r.total_tasks),
                href: `/dexters/${encodeURIComponent(r.dexter)}`,
                breach: r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD,
              }))}
            />
            <Top3MiniCard
              title="Top 3 Agents"
              loading={isLoading}
              items={(data?.top_agents || []).slice(0, 3).map((a) => ({
                key: `${a.casper_fhr_id}-${a.agent_name}`,
                name: a.agent_name,
                sub: `${a.dexter} · F ${fmtInt(a.forward_task)}${(a.ofd ?? 0) > 0 ? `/${fmtInt(a.ofd)}` : ""} · R ${fmtInt(a.reverse_task)}${(a.ofp ?? 0) > 0 ? `/${fmtInt(a.ofp)}` : ""}`,
                primary: fmtInt(a.total_task),
                href: agentProfileHref(a),
              }))}
            />
            <Top3MiniCard
              title="Top 3 Category 3"
              loading={isLoading}
              items={(data?.by_category_3 || []).slice(0, 3).map((c) => ({
                key: c.category_3,
                name: c.category_3,
                sub: `${c.leg === "REVERSE" ? "Reverse" : "Forward"} · ${Number(c.share_pct || 0).toFixed(1)}% share`,
                primary: fmtInt(c.task_count),
                href: `/cat3/${encodeURIComponent(c.category_3)}`,
              }))}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
            <div className="min-w-0 xl:col-span-2">
              <ProfileTrendCard dailyTrend={data?.daily_trend || []} loading={isLoading} />
            </div>
            <div className="min-w-0">
              <Category3Card rows={data?.by_category_3 || []} loading={isLoading} />
            </div>
          </div>
        </div>
      )}

      {tab === "cat3" && (
        <ProfileCat3Detail
          rows={data?.by_category_3 || []}
          title={`Category 3 in ${sourceDc}`}
          contextLabel={sourceDc}
          profileLevel="source_dc"
          scope={{ source_dc: sourceDc }}
          loading={isLoading}
        />
      )}

      {tab === "dexters" && (
        <SectionCard
          title={`Mapped Dexters (${fmtInt(dexterRows.length)})`}
          subtitle="Strictly mapped hubs under this Source DC per map.ods / dc_mapping. Direct parent-DC rows are labeled 'Direct DC'."
          bodyClassName="p-0"
        >
          <DataTable
            data={dexterRows}
            columns={childColumns}
            initialSorting={[{ id: "total_tasks", desc: true }]}
            stickyFirstCol
            searchable
            searchPlaceholder="Search child Dexter hub, city..."
            defaultPageSize={20}
            maxHeightClass="max-h-[540px]"
            loading={isLoading}
            fetching={isFetching}
            emptyText="No mapped Dexter hubs in this range."
          />
        </SectionCard>
      )}

      {tab === "agents" && (
        <SectionCard
          title={`Top Defaulting Agents (${isLoading && !agentsCount ? "…" : fmtInt(agentsCount)})`}
          subtitle="Click any agent to open their dedicated profile. Searchable, sortable & paginated."
          bodyClassName="p-0"
        >
          <TopAgentsTable
            agents={data?.top_agents || []}
            showDexter
            defaultPageSize={20}
            loading={isLoading}
            fetching={isFetching}
          />
        </SectionCard>
      )}

      {tab === "tickets" && (
        <SectionCard
          title={`Tickets (${ticketsQuery.isLoading && !ticketsQuery.data ? "…" : fmtInt(srcRawCount)})`}
          subtitle="Forward, Reverse and Delayed Delivery tickets for this Source DC"
          bodyClassName="p-0"
        >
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

export function DextersListView() {
  const { filteredModel, summaryLoading, summaryFetching } = useWorkspace();
  const [hideParentRows, setHideParentRows] = useState(false);

  const allRows = filteredModel?.by_dexter || [];
  const parentCount = useMemo(() => allRows.filter((r) => isDirectParentDc(r)).length, [allRows]);
  const rows = useMemo(
    () => (hideParentRows ? allRows.filter((r) => !isDirectParentDc(r)) : allRows),
    [allRows, hideParentRows]
  );

  const columns = useMemo(() => dexterDirectoryColumns(), []);
  const stats = useMemo(() => {
    const breaching = rows.filter(
      (r) =>
        (Number(r.ofd) > 0 && r.fwd_task_per_1k !== null && r.fwd_task_per_1k > FWD_EI_THRESHOLD) ||
        (Number(r.ofp) > 0 && r.rev_task_per_1k !== null && r.rev_task_per_1k > REV_EI_THRESHOLD)
    ).length;
    const anomalies = rows.filter((r) => String(r.data_status || "OK") !== "OK").length;
    const worst = [...rows]
      .filter((r) => (Number(r.ofd) || 0) > 0 && !isDirectParentDc(r))
      .sort((a, b) => (b.fwd_task_per_1k ?? 0) - (a.fwd_task_per_1k ?? 0))[0];
    return { breaching, anomalies, worst };
  }, [rows]);

  return (
    <div className="space-y-3">
      <PageHeader
        title="Dexters"
        subtitle="Dexter hub directory with parent Source DC link. Direct parent-DC rows are labeled 'Direct DC'."
      />
      <MetricKpiStrip
        ariaLabel="Dexters directory KPIs"
        loading={summaryLoading}
        items={[
          {
            label: hideParentRows ? "Child Dexter Hubs" : "Total Dexter Rows",
            value: fmtInt(rows.length),
            sub: `${fmtInt(allRows.length - parentCount)} child hubs · ${fmtInt(parentCount)} Direct DC`,
          },
          {
            label: "Breaching Hubs",
            value: fmtInt(stats.breaching),
            accentClass: stats.breaching > 0 ? "text-[var(--rose)]" : "text-[var(--emerald)]",
            sub: `Fwd > ${FWD_EI_THRESHOLD} or Rev > ${REV_EI_THRESHOLD} (with vol)`,
          },
          {
            label: "Highest Fwd EI Child Hub",
            value: stats.worst ? stats.worst.dexter : "—",
            accentClass: "text-[#4F46E5] dark:text-[#818CF8]",
            badge: stats.worst ? <EiBadge value={stats.worst.fwd_task_per_1k} threshold={FWD_EI_THRESHOLD} /> : undefined,
            sub: stats.worst ? `${stats.worst.source_dc} · ${fmtInt(stats.worst.forward_task)} / ${fmtInt(stats.worst.ofd)} OFD` : "No child OFD",
          },
          {
            label: "Zero OFD / OFP Anomalies",
            value: fmtInt(stats.anomalies),
            accentClass: stats.anomalies > 0 ? "text-[var(--amber)]" : "text-[var(--emerald)]",
            sub: "Status ≠ OK in current scope",
          },
        ]}
      />
      <SectionCard title={`All Dexter Hubs (${fmtInt(rows.length)})`} bodyClassName="p-0" className="min-w-0">
        <DataTable
          data={rows}
          columns={columns}
          initialSorting={[{ id: "total_tasks", desc: true }]}
          stickyFirstCol
          searchable
          searchPlaceholder="Search Dexter, Source DC, AL, CL..."
          defaultPageSize={25}
          maxHeightClass="max-h-[620px]"
          loading={summaryLoading}
          fetching={summaryFetching}
          toolbarExtra={
            parentCount > 0 ? (
              <button
                type="button"
                onClick={() => setHideParentRows((v) => !v)}
                className={`cursor-pointer rounded-md border px-2.5 py-1 text-[11.5px] font-semibold transition-colors ${
                  hideParentRows
                    ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                }`}
              >
                {hideParentRows ? "Showing child hubs only" : "Hide parent direct rows"} ({fmtInt(parentCount)})
              </button>
            ) : undefined
          }
        />
      </SectionCard>
    </div>
  );
}

export function DexterProfileView({ dexter }: { dexter: string }) {
  const { startDate, endDate } = useWorkspace();
  const [tab, setTab] = useState<"overview" | "agents" | "cat3" | "tickets">("overview");
  const { data, isLoading, isFetching } = useHubDetail(dexter, startDate, endDate, 0);
  const ticketsQuery = useRawTicketSearch(
    { start_date: startDate, end_date: endDate, dexter, exclude_delayed: false, limit: 500 },
    tab === "tickets"
  );
  const hub = data?.hub;
  const isParent = Boolean(hub && isDirectParentDc({ dexter, source_dc: hub.source_dc }));
  const agentsCount = data?.top_agents?.length || 0;
  const dexRawCount = ticketsQuery.data ? ticketsQuery.data.total_count : (data?.summary?.total_tasks ?? 0);
  const dexCat3Count = data?.by_category_3?.length ?? 0;

  return (
    <div className="space-y-3">
      <PageHeader
        title={dexter}
        profileType="Dexter Profile"
        subtitle={`Focused escalation summary for ${dexter} · ${startDate} to ${endDate}`}
        breadcrumbs={[
          { label: "Dexters", href: "/dexters" },
          ...(hub?.source_dc && hub.source_dc !== "Unassigned"
            ? [{ label: hub.source_dc, href: `/source-dc/${encodeURIComponent(hub.source_dc)}` }]
            : []),
          { label: dexter },
        ]}
        metaRow={
          <>
            {isParent && <DirectDcBadge />}
            {hub?.source_dc && hub.source_dc !== "Unassigned" && (
              <AppLink
                href={`/source-dc/${encodeURIComponent(hub.source_dc)}`}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[11.5px] font-bold text-[var(--accent)] hover:underline"
              >
                <Building2 className="h-3 w-3" /> Source DC: {hub.source_dc}
              </AppLink>
            )}
            {hub?.region && hub.region !== "Unassigned" && (
              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11.5px] font-semibold text-[var(--ink-secondary)]">
                <MapPin className="h-3 w-3 text-[var(--ink-muted)]" /> {hub.region}
              </span>
            )}
            {hub?.al && hub.al !== "Unassigned" && (
              <AppLink
                href={`/al/${encodeURIComponent(hub.al)}`}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11.5px] font-semibold text-[var(--ink-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--accent)]"
              >
                <User className="h-3 w-3" /> AL: {hub.al}
              </AppLink>
            )}
            {hub?.cl && hub.cl !== "Unassigned" && (
              <AppLink
                href={`/cl/${encodeURIComponent(hub.cl)}`}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11.5px] font-semibold text-[var(--ink-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--accent)]"
              >
                <Users className="h-3 w-3" /> CL: {hub.cl}
              </AppLink>
            )}
            {hub?.data_status && <DataStatusBadge status={hub.data_status} />}
          </>
        }
      />

      <SummaryKpiStrip summary={data?.summary} loading={isLoading} contextLabel={dexter} />

      <ProfileTabs
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "overview", label: "Overview" },
          { id: "agents", label: "Agents", count: isLoading && !agentsCount ? "…" : agentsCount },
          { id: "cat3", label: "Cat 3", count: isLoading && dexCat3Count === 0 ? "…" : dexCat3Count },
          { id: "tickets", label: "Tickets", count: (isLoading && !ticketsQuery.data && dexRawCount === 0) ? "…" : dexRawCount },
        ]}
      />

      {tab === "overview" && (
        <div className="space-y-3">
          <PeriodEiStrip scope={{ dexter }} />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Top3MiniCard
              title="Top 3 Agents"
              loading={isLoading}
              items={(data?.top_agents || []).slice(0, 3).map((a) => ({
                key: `${a.casper_fhr_id}-${a.agent_name}`,
                name: a.agent_name,
                sub: `F ${fmtInt(a.forward_task)}${(a.ofd ?? 0) > 0 ? `/${fmtInt(a.ofd)}` : ""} · R ${fmtInt(a.reverse_task)}${(a.ofp ?? 0) > 0 ? `/${fmtInt(a.ofp)}` : ""}`,
                primary: fmtInt(a.total_task),
                href: agentProfileHref(a),
              }))}
            />
            <Top3MiniCard
              title="Top 3 Category 3"
              loading={isLoading}
              items={(data?.by_category_3 || []).slice(0, 3).map((c) => ({
                key: c.category_3,
                name: c.category_3,
                sub: `${c.leg === "REVERSE" ? "Reverse" : "Forward"} · ${Number(c.share_pct || 0).toFixed(1)}% share`,
                primary: fmtInt(c.task_count),
                href: `/cat3/${encodeURIComponent(c.category_3)}`,
              }))}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
            <div className="min-w-0 xl:col-span-2">
              <ProfileTrendCard dailyTrend={data?.daily_trend || []} loading={isLoading} />
            </div>
            <div className="min-w-0">
              <Category3Card rows={data?.by_category_3 || []} loading={isLoading} />
            </div>
          </div>
        </div>
      )}

      {tab === "cat3" && (
        <ProfileCat3Detail
          rows={data?.by_category_3 || []}
          title={`Category 3 in ${dexter}`}
          contextLabel={dexter}
          profileLevel="dexter"
          scope={{ dexter }}
          loading={isLoading}
        />
      )}

      {tab === "agents" && (
        <SectionCard
          title={`Agent Defaulters (${isLoading && !agentsCount ? "…" : fmtInt(agentsCount)})`}
          subtitle="Attributed agents in this Dexter hub. Searchable, sortable & paginated."
          bodyClassName="p-0"
        >
          <TopAgentsTable
            agents={data?.top_agents || []}
            defaultPageSize={20}
            loading={isLoading}
            fetching={isFetching}
          />
        </SectionCard>
      )}

      {tab === "tickets" && (
        <SectionCard
          title={`Tickets (${ticketsQuery.isLoading && !ticketsQuery.data ? "…" : fmtInt(dexRawCount)})`}
          subtitle="Forward, Reverse and Delayed Delivery tickets for this Dexter hub"
          bodyClassName="p-0"
        >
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
