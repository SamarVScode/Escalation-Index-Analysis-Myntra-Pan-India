"use client";

import React, { useMemo } from "react";
import { AppLink } from "@/components/layout/PreserveQueryLink";
import type { ColumnDef } from "@tanstack/react-table";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useHubDetail, useSourceDcDetail } from "@/lib/api/hooks";
import {
  FWD_EI_THRESHOLD,
  REV_EI_THRESHOLD,
  type DexterRow,
  type SourceDCRow,
  type SourceDCDetailResponse,
} from "@/lib/contracts/escalation";
import { fmtInt } from "@/lib/aggregation/math";
import { DataTable } from "@/components/data-table/DataTable";
import { DataStatusBadge, EiBadge } from "@/components/ui/Badges";
import { PageHeader, RankedNumbersCard, SectionCard, SummaryKpiStrip } from "@/components/layout/PageChrome";
import { Category3Card, ProfileTrendCard } from "@/components/layout/ProfileSections";
import { TopAgentsTable } from "@/components/tables/TopAgentsTable";
import { RawTicketsTable } from "@/components/tables/RawTicketsTable";

const numMeta = { numeric: true } as const;

function sourceDcColumns(): ColumnDef<SourceDCRow, unknown>[] {
  return [
    {
      accessorKey: "source_dc",
      header: "Source DC",
      cell: ({ row }) => (
        <AppLink href={`/source-dc/${encodeURIComponent(row.original.source_dc)}`} className="font-semibold text-[var(--accent)] hover:underline">
          {row.original.source_dc}
        </AppLink>
      ),
    },
    { accessorKey: "region", header: "Region" },
    { accessorKey: "al", header: "AL" },
    { accessorKey: "cl", header: "CL" },
    { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: numMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
    { accessorKey: "forward_task", header: () => <span className="block text-right">Fwd (incl. Delayed)</span>, meta: numMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
    { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: numMeta, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
    { accessorKey: "ofp", header: () => <span className="block text-right">OFP</span>, meta: numMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
    { accessorKey: "reverse_task", header: () => <span className="block text-right">Rev</span>, meta: numMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
    { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: numMeta, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
    { accessorKey: "total_tasks", header: () => <span className="block text-right">Total</span>, meta: numMeta, cell: ({ getValue }) => <span className="font-bold">{fmtInt(getValue() as number)}</span> },
    { accessorKey: "dexter_count", header: () => <span className="block text-right">Dexters</span>, meta: numMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
  ];
}

function dexterDirectoryColumns(): ColumnDef<DexterRow, unknown>[] {
  return [
    {
      accessorKey: "dexter",
      header: "Dexter",
      cell: ({ row }) => (
        <AppLink href={`/dexters/${encodeURIComponent(row.original.dexter)}`} className="font-semibold text-[var(--accent)] hover:underline">
          {row.original.dexter}
        </AppLink>
      ),
    },
    {
      accessorKey: "source_dc",
      header: "Source DC",
      cell: ({ row }) => (
        <AppLink href={`/source-dc/${encodeURIComponent(row.original.source_dc)}`} className="hover:text-[var(--accent)] hover:underline">
          {row.original.source_dc}
        </AppLink>
      ),
    },
    { accessorKey: "al", header: "AL" },
    { accessorKey: "cl", header: "CL" },
    { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: numMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
    { accessorKey: "forward_task", header: () => <span className="block text-right">Fwd (incl. Delayed)</span>, meta: numMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
    { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: numMeta, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
    { accessorKey: "ofp", header: () => <span className="block text-right">OFP</span>, meta: numMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
    { accessorKey: "reverse_task", header: () => <span className="block text-right">Rev</span>, meta: numMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
    { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: numMeta, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
    { accessorKey: "total_tasks", header: () => <span className="block text-right">Total</span>, meta: numMeta, cell: ({ getValue }) => <span className="font-bold">{fmtInt(getValue() as number)}</span> },
    { accessorKey: "data_status", header: "Status", cell: ({ getValue }) => <DataStatusBadge status={String(getValue() || "OK")} /> },
  ];
}

export function SourceDCListView() {
  const { filteredModel, summaryLoading } = useWorkspace();
  const rows = filteredModel?.by_source_dc || [];
  const ranked = useMemo(() => [...rows].sort((a, b) => (b.fwd_task_per_1k ?? 0) - (a.fwd_task_per_1k ?? 0)).slice(0, 10), [rows]);
  const columns = useMemo(() => sourceDcColumns(), []);
  return (
    <div className="space-y-5">
      <PageHeader title="Source DC" subtitle="Source DC leaderboard. Click a Source DC to open its profile, top agents and tickets." />
      <SummaryKpiStrip summary={filteredModel?.summary} loading={summaryLoading} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <SectionCard title="All Source DCs" bodyClassName="p-0" className="xl:col-span-2">
          <DataTable data={rows} columns={columns} stickyFirstCol defaultPageSize={20} maxHeightClass="max-h-[480px]" />
        </SectionCard>
        <RankedNumbersCard
          title="Highest Forward EI Source DCs"
          subtitle="Top 10 · click to open profile"
          valueLabel="Fwd EI"
          items={ranked.map((r) => ({
            key: r.source_dc,
            label: r.source_dc,
            sublabel: `Fwd ${fmtInt(r.forward_task)} / ${fmtInt(r.ofd)} · Rev ${fmtInt(r.reverse_task)} / ${fmtInt(r.ofp)}`,
            value: r.fwd_task_per_1k,
            threshold: FWD_EI_THRESHOLD,
            href: `/source-dc/${encodeURIComponent(r.source_dc)}`,
          }))}
        />
      </div>
    </div>
  );
}

export function SourceDCProfileView({ sourceDc }: { sourceDc: string }) {
  const { startDate, endDate } = useWorkspace();
  const { data, isLoading } = useSourceDcDetail(sourceDc, startDate, endDate);

  const childColumns = useMemo<ColumnDef<SourceDCDetailResponse["dexters"][number], unknown>[]>(
    () => [
      {
        accessorKey: "dexter",
        header: "Dexter",
        cell: ({ row }) => (
          <AppLink href={`/dexters/${encodeURIComponent(row.original.dexter)}`} className="font-semibold text-[var(--accent)] hover:underline">
            {row.original.dexter}
          </AppLink>
        ),
      },
      { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: numMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "forward_task", header: () => <span className="block text-right">Fwd (incl. Delayed)</span>, meta: numMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "fwd_task_per_1k", header: () => <span className="block text-right">Fwd EI</span>, meta: numMeta, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} /> },
      { accessorKey: "ofp", header: () => <span className="block text-right">OFP</span>, meta: numMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "reverse_task", header: () => <span className="block text-right">Rev</span>, meta: numMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "rev_task_per_1k", header: () => <span className="block text-right">Rev EI</span>, meta: numMeta, cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} /> },
      { accessorKey: "total_tasks", header: () => <span className="block text-right">Total</span>, meta: numMeta, cell: ({ getValue }) => <span className="font-bold">{fmtInt(getValue() as number)}</span> },
      { accessorKey: "data_status", header: "Status", cell: ({ getValue }) => <DataStatusBadge status={String(getValue() || "OK")} /> },
    ],
    []
  );

  const meta = data?.meta;
  return (
    <div className="space-y-5">
      <PageHeader
        title={sourceDc}
        profileType="Source DC Profile"
        subtitle={`Source DC profile${meta?.region ? ` · ${meta.region}` : ""}${meta?.al ? ` · AL ${meta.al}` : ""}${meta?.cl ? ` · CL ${meta.cl}` : ""}`}
        breadcrumbs={[
          { label: "Source DC", href: "/source-dc" },
          ...(meta?.al ? [{ label: meta.al, href: `/al/${encodeURIComponent(meta.al)}` }] : []),
          { label: sourceDc },
        ]}
      />
      <SummaryKpiStrip summary={data?.summary} loading={isLoading} contextLabel={sourceDc} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <ProfileTrendCard dailyTrend={data?.daily_trend || []} loading={isLoading} />
        </div>
        <Category3Card rows={data?.by_category_3 || []} loading={isLoading} />
      </div>
      <SectionCard
        title="Top 10 Agents by Task Count"
        subtitle="Highest escalation task count in this Source DC for the selected range"
        bodyClassName="p-0"
      >
        {isLoading ? (
          <div className="px-4 py-8 text-center text-[12.5px] text-[var(--ink-muted)]">Loading agents...</div>
        ) : (
          <TopAgentsTable agents={data?.top_agents || []} showDexter />
        )}
      </SectionCard>
      <SectionCard title="Dexter Hubs in Source DC" bodyClassName="p-0">
        <DataTable data={data?.dexters || []} columns={childColumns} stickyFirstCol defaultPageSize={15} maxHeightClass="max-h-[420px]" />
      </SectionCard>
      <SectionCard title="Recent Tickets" subtitle={`Latest ${data?.raw_count || 0} tickets (Forward, Reverse and Delayed Delivery)`} bodyClassName="p-0">
        <RawTicketsTable rows={data?.raw_rows || []} />
      </SectionCard>
    </div>
  );
}

export function DextersListView() {
  const { filteredModel, summaryLoading } = useWorkspace();
  const rows = filteredModel?.by_dexter || [];
  const ranked = useMemo(() => [...rows].sort((a, b) => (b.fwd_task_per_1k ?? 0) - (a.fwd_task_per_1k ?? 0)).slice(0, 10), [rows]);
  const columns = useMemo(() => dexterDirectoryColumns(), []);
  return (
    <div className="space-y-5">
      <PageHeader title="Dexters" subtitle="Dexter hub directory. Click a Dexter to open its profile, top agents and tickets." />
      <SummaryKpiStrip summary={filteredModel?.summary} loading={summaryLoading} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <SectionCard title="All Dexter Hubs" bodyClassName="p-0" className="xl:col-span-2">
          <DataTable data={rows} columns={columns} stickyFirstCol defaultPageSize={20} maxHeightClass="max-h-[520px]" />
        </SectionCard>
        <RankedNumbersCard
          title="Highest Forward EI Dexters"
          subtitle="Top 10 · click to open profile"
          valueLabel="Fwd EI"
          items={ranked.map((r) => ({
            key: r.dexter,
            label: r.dexter,
            sublabel: `Fwd ${fmtInt(r.forward_task)} / ${fmtInt(r.ofd)} · Rev ${fmtInt(r.reverse_task)} / ${fmtInt(r.ofp)}`,
            value: r.fwd_task_per_1k,
            threshold: FWD_EI_THRESHOLD,
            href: `/dexters/${encodeURIComponent(r.dexter)}`,
          }))}
        />
      </div>
    </div>
  );
}

export function DexterProfileView({ dexter }: { dexter: string }) {
  const { startDate, endDate } = useWorkspace();
  const { data, isLoading } = useHubDetail(dexter, startDate, endDate);
  const hub = data?.hub;

  return (
    <div className="space-y-5">
      <PageHeader
        title={dexter}
        profileType="Dexter Profile"
        subtitle={`Dexter hub profile${hub?.source_dc ? ` · ${hub.source_dc}` : ""}${hub?.al ? ` · AL ${hub.al}` : ""}${hub?.cl ? ` · CL ${hub.cl}` : ""}${hub?.data_status ? ` · ${hub.data_status}` : ""}`}
        breadcrumbs={[
          { label: "Dexters", href: "/dexters" },
          ...(hub?.source_dc ? [{ label: hub.source_dc, href: `/source-dc/${encodeURIComponent(hub.source_dc)}` }] : []),
          { label: dexter },
        ]}
      />
      <SummaryKpiStrip summary={data?.summary} loading={isLoading} contextLabel={dexter} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <ProfileTrendCard dailyTrend={data?.daily_trend || []} loading={isLoading} />
        </div>
        <Category3Card rows={data?.by_category_3 || []} loading={isLoading} />
      </div>
      <SectionCard
        title="Top 10 Agents by Task Count"
        subtitle="Highest escalation task count in this Dexter hub for the selected range"
        bodyClassName="p-0"
      >
        {isLoading ? (
          <div className="px-4 py-8 text-center text-[12.5px] text-[var(--ink-muted)]">Loading agents...</div>
        ) : (
          <TopAgentsTable agents={data?.top_agents || []} />
        )}
      </SectionCard>
      <SectionCard title="Recent Tickets" subtitle={`Latest ${data?.raw_count || 0} tickets (Forward, Reverse and Delayed Delivery)`} bodyClassName="p-0">
        <RawTicketsTable rows={data?.raw_rows || []} />
      </SectionCard>
    </div>
  );
}
