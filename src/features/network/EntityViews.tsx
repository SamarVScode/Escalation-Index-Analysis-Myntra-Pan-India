"use client";

import React, { useMemo, useState } from "react";
import { AppLink } from "@/components/layout/PreserveQueryLink";
import type { ColumnDef } from "@tanstack/react-table";
import { Building2, MapPin, User, Users, Warehouse } from "lucide-react";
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
import { DataStatusBadge, DirectDcBadge, EiBadge, isDirectParentDc } from "@/components/ui/Badges";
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
      header: () => <span className="block text-right">Child Hubs</span>,
      accessorFn: (r) => r.child_dexter_count ?? r.dexter_count ?? 0,
      meta: numMeta,
      cell: ({ getValue }) => (
        <span className="inline-flex items-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono-num text-[11px] font-bold text-[var(--ink-secondary)]">
          {fmtInt(getValue() as number)}
        </span>
      ),
    },
    { accessorKey: "ofd", header: () => <span className="block text-right">OFD</span>, meta: numMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
    {
      accessorKey: "forward_task",
      header: () => <span className="block text-right">Fwd (incl. Delayed)</span>,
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
      header: () => <span className="block text-right">Fwd (incl. Delayed)</span>,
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
  const { filteredModel, summaryLoading } = useWorkspace();
  const rows = filteredModel?.by_source_dc || [];
  const ranked = useMemo(
    () =>
      [...rows]
        .filter((r) => (Number(r.ofd) || 0) > 0)
        .sort((a, b) => (b.fwd_task_per_1k ?? 0) - (a.fwd_task_per_1k ?? 0))
        .slice(0, 10),
    [rows]
  );
  const columns = useMemo(() => sourceDcColumns(), []);
  return (
    <div className="space-y-5">
      <PageHeader
        title="Source DC"
        subtitle="Source DC directory and child hub count. Click any Source DC to open its focused profile."
      />
      <SummaryKpiStrip summary={filteredModel?.summary} loading={summaryLoading} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <SectionCard title={`All Source DCs (${fmtInt(rows.length)})`} bodyClassName="p-0" className="min-w-0 xl:col-span-2">
          <DataTable
            data={rows}
            columns={columns}
            initialSorting={[{ id: "total_tasks", desc: true }]}
            stickyFirstCol
            searchable
            searchPlaceholder="Search Source DC, region, AL, CL..."
            defaultPageSize={20}
            maxHeightClass="max-h-[520px]"
          />
        </SectionCard>
        <RankedNumbersCard
          title="Highest Forward EI Source DCs"
          subtitle="Top 10 (OFD > 0) · click to open profile"
          valueLabel="Fwd EI"
          items={ranked.map((r) => ({
            key: r.source_dc,
            label: r.source_dc,
            sublabel: `${fmtInt(r.child_dexter_count ?? r.dexter_count)} hubs · Fwd ${fmtInt(r.forward_task)} / ${fmtInt(r.ofd)}`,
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
        header: () => <span className="block text-right">Fwd (incl. Delayed)</span>,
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

  return (
    <div className="space-y-5">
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
            <span className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 font-mono-num text-[11.5px] font-bold text-[var(--accent)]">
              <Warehouse className="h-3 w-3" /> {fmtInt(childHubCount)} Child {childHubCount === 1 ? "Dexter" : "Dexters"}
            </span>
          </>
        }
      />

      <SummaryKpiStrip summary={data?.summary} loading={isLoading} contextLabel={sourceDc} />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          <ProfileTrendCard dailyTrend={data?.daily_trend || []} loading={isLoading} />
        </div>
        <div className="min-w-0">
          <Category3Card rows={data?.by_category_3 || []} loading={isLoading} />
        </div>
      </div>

      <SectionCard
        title={`Child Dexters (${fmtInt(dexterRows.length)})`}
        subtitle="Mapped hubs under this Source DC. Direct parent-DC rows are labeled 'Direct DC'."
        bodyClassName="p-0"
      >
        <DataTable
          data={dexterRows}
          columns={childColumns}
          initialSorting={[{ id: "total_tasks", desc: true }]}
          stickyFirstCol
          searchable
          searchPlaceholder="Search child Dexter hub, city..."
          defaultPageSize={15}
          maxHeightClass="max-h-[440px]"
          emptyText={isLoading ? "Loading child Dexters..." : "No mapped Dexter hubs in this range."}
        />
      </SectionCard>

      <SectionCard
        title={`Top Defaulting Agents (${fmtInt(agentsCount)})`}
        subtitle="Click any agent to open their dedicated profile. Searchable, sortable & paginated."
        bodyClassName="p-0"
      >
        {isLoading ? (
          <div className="px-4 py-8 text-center text-[12.5px] text-[var(--ink-muted)]">Loading agents...</div>
        ) : (
          <TopAgentsTable agents={data?.top_agents || []} showDexter defaultPageSize={15} />
        )}
      </SectionCard>

      <SectionCard
        title={`Tickets (${fmtInt(data?.raw_count ?? data?.raw_rows?.length ?? 0)})`}
        subtitle="Forward, Reverse and Delayed Delivery tickets for this Source DC"
        bodyClassName="p-0"
      >
        <RawTicketsTable rows={data?.raw_rows || []} defaultPageSize={15} />
      </SectionCard>
    </div>
  );
}

export function DextersListView() {
  const { filteredModel, summaryLoading } = useWorkspace();
  const [hideParentRows, setHideParentRows] = useState(false);

  const allRows = filteredModel?.by_dexter || [];
  const parentCount = useMemo(() => allRows.filter((r) => isDirectParentDc(r)).length, [allRows]);
  const rows = useMemo(
    () => (hideParentRows ? allRows.filter((r) => !isDirectParentDc(r)) : allRows),
    [allRows, hideParentRows]
  );

  const ranked = useMemo(
    () =>
      [...rows]
        .filter((r) => (Number(r.ofd) || 0) > 0)
        .sort((a, b) => (b.fwd_task_per_1k ?? 0) - (a.fwd_task_per_1k ?? 0))
        .slice(0, 10),
    [rows]
  );
  const columns = useMemo(() => dexterDirectoryColumns(), []);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Dexters"
        subtitle="Dexter hub directory with parent Source DC link. Direct parent-DC rows are labeled 'Direct DC'."
      />
      <SummaryKpiStrip summary={filteredModel?.summary} loading={summaryLoading} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <SectionCard title={`All Dexter Hubs (${fmtInt(rows.length)})`} bodyClassName="p-0" className="min-w-0 xl:col-span-2">
          <DataTable
            data={rows}
            columns={columns}
            initialSorting={[{ id: "total_tasks", desc: true }]}
            stickyFirstCol
            searchable
            searchPlaceholder="Search Dexter, Source DC, AL, CL..."
            defaultPageSize={20}
            maxHeightClass="max-h-[540px]"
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
        <RankedNumbersCard
          title="Highest Forward EI Dexters"
          subtitle="Top 10 (OFD > 0) · click to open profile"
          valueLabel="Fwd EI"
          items={ranked.map((r) => ({
            key: r.dexter,
            label: r.dexter,
            sublabel: `${r.source_dc} · Fwd ${fmtInt(r.forward_task)} / ${fmtInt(r.ofd)}`,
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
  const isParent = Boolean(hub && isDirectParentDc({ dexter, source_dc: hub.source_dc }));
  const agentsCount = data?.top_agents?.length || 0;

  return (
    <div className="space-y-5">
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

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="min-w-0 xl:col-span-2">
          <ProfileTrendCard dailyTrend={data?.daily_trend || []} loading={isLoading} />
        </div>
        <div className="min-w-0">
          <Category3Card rows={data?.by_category_3 || []} loading={isLoading} />
        </div>
      </div>

      <SectionCard
        title={`Agent Defaulters (${fmtInt(agentsCount)})`}
        subtitle="Attributed agents in this Dexter hub. Searchable, sortable & paginated."
        bodyClassName="p-0"
      >
        {isLoading ? (
          <div className="px-4 py-8 text-center text-[12.5px] text-[var(--ink-muted)]">Loading agents...</div>
        ) : (
          <TopAgentsTable agents={data?.top_agents || []} defaultPageSize={15} />
        )}
      </SectionCard>

      <SectionCard
        title={`Tickets (${fmtInt(data?.raw_count ?? data?.raw_rows?.length ?? 0)})`}
        subtitle="Forward, Reverse and Delayed Delivery tickets for this Dexter hub"
        bodyClassName="p-0"
      >
        <RawTicketsTable rows={data?.raw_rows || []} defaultPageSize={15} />
      </SectionCard>
    </div>
  );
}
