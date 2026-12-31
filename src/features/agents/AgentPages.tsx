"use client";

import React, { useMemo, useState } from "react";
import { AppLink } from "@/components/layout/PreserveQueryLink";
import { useSearchParams } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { Building2, IdCard, User, Users, Warehouse } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useAgentAnalytics, useAgentDetail, usePeriodEiMatrix } from "@/lib/api/hooks";
import {
  FWD_EI_THRESHOLD,
  REV_EI_THRESHOLD,
  type AgentEntityRow,
} from "@/lib/contracts/escalation";
import { fmtEI, fmtInt } from "@/lib/aggregation/math";
import { DataTable } from "@/components/data-table/DataTable";
import { CopyButton, EiBadge } from "@/components/ui/Badges";
import { PageHeader, ProfileTabs, SectionCard } from "@/components/layout/PageChrome";
import { PeriodEiStrip } from "@/components/layout/PeriodEiStrip";
import { Category3Card, ProfileCat3Detail, ProfileTrendCard, Top3MiniCard } from "@/components/layout/ProfileSections";
import { RawTicketsTable } from "@/components/tables/RawTicketsTable";
import { agentProfileHref } from "@/components/tables/TopAgentsTable";
import {
  buildAgentShortPeriodMap,
  buildPeriodEiColumnGroups,
  buildTrailingTaskColumns,
  lookupAgentPeriodEi,
} from "@/components/tables/periodEiColumns";

const numMeta = { numeric: true } as const;

export function AgentsListView() {
  const { startDate, endDate, filters, anchorYmd } = useWorkspace();
  const periodQuery = usePeriodEiMatrix(
    anchorYmd,
    true,
    Boolean(anchorYmd),
    filters.source_dc || filters.dexter
      ? { source_dc: filters.source_dc || undefined, dexter: filters.dexter || undefined }
      : undefined
  );
  const shortMap = useMemo(
    () => buildAgentShortPeriodMap(periodQuery.data?.by_agent),
    [periodQuery.data?.by_agent]
  );

  const params = useMemo(
    () => ({
      start_date: startDate,
      end_date: endDate,
      granularity: "daily",
      region: filters.region || undefined,
      cl: filters.cl || undefined,
      al: filters.al || undefined,
      source_dc: filters.source_dc || undefined,
      dexter: filters.dexter || undefined,
      category_3: filters.category_3 || undefined,
      leg: filters.leg || undefined,
      limit: 15000,
    }),
    [startDate, endDate, filters]
  );
  const { data, isLoading, isFetching } = useAgentAnalytics(params, Boolean(startDate && endDate));

  const agents = useMemo(
    () => [...(data?.agents || [])].sort((a, b) => b.total_task - a.total_task),
    [data?.agents]
  );

  const columns = useMemo<ColumnDef<AgentEntityRow, unknown>[]>(
    () => [
      {
        accessorKey: "agent_name",
        header: "Agent",
        cell: ({ row }) => (
          <AppLink href={agentProfileHref(row.original)} className="font-semibold text-[var(--accent)] hover:underline">
            {row.original.agent_name}
          </AppLink>
        ),
      },
      ...buildPeriodEiColumnGroups<AgentEntityRow>(
        (r) => lookupAgentPeriodEi(periodQuery.data?.by_agent, r, shortMap),
        periodQuery.data?.periods
      ),
      buildTrailingTaskColumns<AgentEntityRow>((r) => ({
        fwd: Number(r.forward_task) || 0,
        rev: Number(r.reverse_task) || 0,
        total: Number(r.total_task) || 0,
        ofd: Number(r.ofd) || 0,
        ofp: Number(r.ofp) || 0,
      })),
      { accessorKey: "region", header: "Region" },
      {
        accessorKey: "source_dc",
        header: "Source DC",
        cell: ({ row }) => (
          <AppLink href={`/source-dc/${encodeURIComponent(row.original.source_dc)}`} className="hover:text-[var(--accent)] hover:underline">
            {row.original.source_dc}
          </AppLink>
        ),
      },
      {
        accessorKey: "dc",
        header: "Dexter",
        cell: ({ row }) => (
          <AppLink href={`/dexters/${encodeURIComponent(row.original.dc)}`} className="hover:text-[var(--accent)] hover:underline">
            {row.original.dc}
          </AppLink>
        ),
      },
      { accessorKey: "al", header: "AL" },
      { accessorKey: "cl", header: "CL" },
      {
        accessorKey: "casper_fhr_id",
        header: "Casper ID",
        cell: ({ getValue }) => (
          <span className="font-mono-num text-[12px] text-[var(--ink-secondary)]">
            {String(getValue() || "NA") === "NA" ? "—" : String(getValue())}
          </span>
        ),
      },
      { accessorKey: "active_days", header: () => <span className="block text-right">Days</span>, meta: numMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "top_category_3", header: "Top Category 3", cell: ({ getValue }) => <span className="block max-w-[220px] truncate">{String(getValue() || "—")}</span> },
    ],
    [periodQuery.data, shortMap]
  );

  const summary = data?.summary;
  return (
    <div className="space-y-3">
      <PageHeader title="Agents" subtitle="Attributed tasks only (tickets with NA agent in source sheet are excluded). Click any agent to open their focused profile." />
      <section className="grid grid-cols-2 divide-y divide-[var(--border-soft)] overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-card lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        {[
          { label: "Unique Agents", value: fmtInt(summary?.total_unique_agents || summary?.total_agents), cls: "", sub: `Avg ${Number(summary?.avg_tasks_per_agent || 0).toFixed(1)} tasks / agent` },
          { label: "Forward Tasks", value: fmtInt(summary?.total_forward_task), cls: "text-[#4F46E5] dark:text-[#818CF8]", sub: `OFD: ${fmtInt(summary?.total_ofd)} · IMD: ${fmtInt(summary?.imd_count)}` },
          { label: "Reverse Tasks", value: fmtInt(summary?.total_reverse_task), cls: "text-[#0F766E] dark:text-[#2DD4BF]", sub: `OFP: ${fmtInt(summary?.total_ofp)} · PNDWH: ${fmtInt(summary?.pndwh_count)}` },
          { label: "Matched Agent OFD / OFP", value: `${fmtInt(summary?.agent_matched_ofd)} / ${fmtInt(summary?.agent_matched_ofp)}`, cls: "", sub: "From d1_agent_view" },
        ].map((k, idx) => (
          <div key={k.label} className={`px-3 py-2 ${idx % 2 === 0 ? "border-r border-[var(--border-soft)] lg:border-r-0" : ""}`}>
            <div className="text-[11px] font-bold text-[var(--ink-secondary)]">{k.label}</div>
            <div className={`mt-0.5 font-mono-num text-[18px] font-extrabold leading-tight ${k.cls || "text-[var(--ink-primary)]"}`}>
              {isLoading ? (
                <div className="h-6 w-20 animate-pulse rounded bg-[var(--bg-subtle)]" />
              ) : (
                k.value
              )}
            </div>
            <div className="truncate text-[10.5px] text-[var(--ink-muted)]">{k.sub}</div>
          </div>
        ))}
      </section>
      <SectionCard title={`All Agents (${isLoading && !agents.length ? "…" : fmtInt(agents.length)})`} bodyClassName="p-0">
        {periodQuery.isError && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--rose-border)] bg-[var(--rose-soft)] px-3 py-1.5 text-[11.5px] text-[var(--rose)]">
            <span>Unable to load Today / Yesterday / This Week / Prev Week agent EI data.</span>
            <button
              type="button"
              onClick={() => void periodQuery.refetch()}
              className="cursor-pointer rounded border border-[var(--rose-border)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-bold hover:opacity-90"
            >
              Retry
            </button>
          </div>
        )}
        {periodQuery.isLoading && !periodQuery.data && (
          <div className="border-b border-[var(--border-soft)] bg-[var(--bg-subtle)]/50 px-3 py-1 text-[11px] font-medium text-[var(--ink-muted)]">
            Loading Today / Yesterday / This Week / Prev Week agent EI &amp; IMD / PNDWH counts...
          </div>
        )}
        <DataTable
          data={agents}
          columns={columns}
          initialSorting={[{ id: "total_tasks", desc: true }]}
          stickyFirstCol
          searchable
          searchPlaceholder="Search agent, Casper ID, DC, region, Cat 3..."
          defaultPageSize={25}
          maxHeightClass="max-h-[580px]"
          loading={isLoading}
          fetching={isFetching || periodQuery.isFetching}
          emptyText="No agents match current filters."
        />
      </SectionCard>
    </div>
  );
}

export function AgentProfileView({ agentId }: { agentId: string }) {
  const sp = useSearchParams();
  const { startDate, endDate } = useWorkspace();
  const [tab, setTab] = useState<"overview" | "cat3" | "tickets">("overview");
  const name = sp.get("name") || "";
  const dc = sp.get("dc") || undefined;
  const looksLikeCasper = Boolean(agentId && (name || /^\d+$/.test(agentId)));
  const casper = looksLikeCasper ? agentId : "";
  const agentName = name || (looksLikeCasper ? "" : agentId);

  const { data, isLoading, isFetching } = useAgentDetail(casper, agentName, dc, startDate, endDate);
  const agent = data?.agent;
  const s = data?.summary;

  const displayName = agent?.agent_name && agent.agent_name !== "Unknown" ? agent.agent_name : agentName || agentId;
  const displayCasper = agent?.casper_fhr_id && agent.casper_fhr_id.toUpperCase() !== "NA" ? agent.casper_fhr_id : casper || "";
  const fwdTasks = Number(s?.total_forward_task) || 0;
  const revTasks = Number(s?.total_reverse_task) || 0;
  const totalTasks = Number(s?.total_tasks) || 0;
  const activeDays = Number(s?.active_days ?? s?.dates_count) || 0;
  const fwdPct = totalTasks > 0 ? ((fwdTasks / totalTasks) * 100).toFixed(1) : "0.0";
  const revPct = totalTasks > 0 ? ((revTasks / totalTasks) * 100).toFixed(1) : "0.0";
  const placeholder = <div className="h-7 w-20 animate-pulse rounded bg-[var(--bg-subtle)]" />;

  const totalRawCount = data?.raw_count ?? data?.raw_rows?.length ?? 0;
  const cat3Count = data?.by_category_3?.length ?? 0;

  return (
    <div className="space-y-3">
      <PageHeader
        title={displayName}
        profileType="Agent Profile"
        subtitle={`Focused escalation history for ${displayName} · ${startDate} to ${endDate}`}
        breadcrumbs={[
          { label: "Agents", href: "/agents" },
          ...(agent?.source_dc ? [{ label: agent.source_dc, href: `/source-dc/${encodeURIComponent(agent.source_dc)}` }] : []),
          ...(agent?.dexter ? [{ label: agent.dexter, href: `/dexters/${encodeURIComponent(agent.dexter)}` }] : []),
          { label: displayName },
        ]}
        metaRow={
          <>
            {displayCasper && (
              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono-num text-[11.5px] font-bold text-[var(--ink-primary)]">
                <IdCard className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                {displayCasper}
                <CopyButton text={displayCasper} />
              </span>
            )}
            {agent?.dexter && (
              <AppLink
                href={`/dexters/${encodeURIComponent(agent.dexter)}`}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[11.5px] font-bold text-[var(--accent)] hover:underline"
              >
                <Warehouse className="h-3 w-3" /> {agent.dexter}
              </AppLink>
            )}
            {agent?.source_dc && (
              <AppLink
                href={`/source-dc/${encodeURIComponent(agent.source_dc)}`}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11.5px] font-semibold text-[var(--ink-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--accent)]"
              >
                <Building2 className="h-3 w-3" /> {agent.source_dc}
              </AppLink>
            )}
            {agent?.al && agent.al !== "Unassigned" && (
              <AppLink
                href={`/al/${encodeURIComponent(agent.al)}`}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11.5px] font-semibold text-[var(--ink-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--accent)]"
              >
                <User className="h-3 w-3" /> AL: {agent.al}
              </AppLink>
            )}
            {agent?.cl && agent.cl !== "Unassigned" && (
              <AppLink
                href={`/cl/${encodeURIComponent(agent.cl)}`}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11.5px] font-semibold text-[var(--ink-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--accent)]"
              >
                <Users className="h-3 w-3" /> CL: {agent.cl}
              </AppLink>
            )}
          </>
        }
      />

      {/* Agent-Specific 4-Card KPI Strip */}
      <section
        aria-label={`${displayName} KPIs`}
        className="grid grid-cols-1 divide-y divide-[var(--border-soft)] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-card sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-4"
      >
        <div className="flex min-w-0 flex-col gap-1.5 px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[12px] font-bold text-[var(--ink-secondary)]">Forward Tasks</span>
            {s?.fwd_task_per_1k !== null && s?.fwd_task_per_1k !== undefined && (s?.total_ofd || 0) > 0 && (
              <EiBadge value={s.fwd_task_per_1k} threshold={FWD_EI_THRESHOLD} />
            )}
          </div>
          <div className="font-mono-num text-[26px] font-extrabold leading-tight text-[#4F46E5] dark:text-[#818CF8]">
            {isLoading ? placeholder : fmtInt(fwdTasks)}
          </div>
          <div className="truncate text-[12px] font-medium text-[var(--ink-muted)]">
            {s && s.total_ofd > 0 ? `EI ${fmtEI(s.fwd_task_per_1k)} · OFD ${fmtInt(s.total_ofd)}` : `${fwdPct}% of agent tasks`}
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-1.5 px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[12px] font-bold text-[var(--ink-secondary)]">Reverse Tasks</span>
            {s?.rev_task_per_1k !== null && s?.rev_task_per_1k !== undefined && (s?.total_ofp || 0) > 0 && (
              <EiBadge value={s.rev_task_per_1k} threshold={REV_EI_THRESHOLD} />
            )}
          </div>
          <div className="font-mono-num text-[26px] font-extrabold leading-tight text-[#0F766E] dark:text-[#2DD4BF]">
            {isLoading ? placeholder : fmtInt(revTasks)}
          </div>
          <div className="truncate text-[12px] font-medium text-[var(--ink-muted)]">
            {s && s.total_ofp > 0 ? `EI ${fmtEI(s.rev_task_per_1k)} · OFP ${fmtInt(s.total_ofp)}` : `${revPct}% of agent tasks`}
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-1.5 px-4 py-3.5">
          <span className="truncate text-[12px] font-bold text-[var(--ink-secondary)]">Total Tasks</span>
          <div className="font-mono-num text-[26px] font-extrabold leading-tight text-[var(--ink-primary)]">
            {isLoading ? placeholder : fmtInt(totalTasks)}
          </div>
          <div className="truncate text-[12px] font-medium text-[var(--ink-muted)]">
            Fwd {fmtInt(fwdTasks)} · Rev {fmtInt(revTasks)}
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-1.5 px-4 py-3.5">
          <span className="truncate text-[12px] font-bold text-[var(--ink-secondary)]">Active Days</span>
          <div className="font-mono-num text-[26px] font-extrabold leading-tight text-[var(--ink-primary)]">
            {isLoading ? placeholder : fmtInt(activeDays)}
          </div>
          <div className="truncate text-[12px] font-medium text-[var(--ink-muted)]">
            {s ? `${fmtInt(s.total_cat3_tasks)} Category 3 tagged tasks` : "—"}
          </div>
        </div>
      </section>

      <ProfileTabs
        active={tab}
        onChange={setTab}
        tabs={[
          { id: "overview", label: "Overview" },
          { id: "cat3", label: "Cat 3", count: isLoading && cat3Count === 0 ? "…" : cat3Count },
          { id: "tickets", label: "Tickets", count: isLoading && totalRawCount === 0 ? "…" : totalRawCount },
        ]}
      />

      {tab === "overview" && (
        <div className="space-y-3">
          <PeriodEiStrip externalDailyTrend={data?.daily_trend || []} externalLoading={isLoading} />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <Top3MiniCard
              title="Top 3 Category 3 Drivers"
              loading={isLoading}
              items={(data?.by_category_3 || []).slice(0, 3).map((c) => ({
                key: c.category_3,
                name: c.category_3,
                sub: `${c.leg === "REVERSE" ? "Reverse" : "Forward"} · ${Number(c.share_pct || 0).toFixed(1)}% share`,
                primary: fmtInt(c.task_count),
              }))}
            />
            <Top3MiniCard
              title="Agent Volume Snapshot"
              loading={isLoading}
              items={[
                {
                  key: "fwd",
                  name: "Forward",
                  sub: `OFD: ${fmtInt(s?.total_ofd)}`,
                  primary: s?.fwd_task_per_1k !== null && s?.fwd_task_per_1k !== undefined ? `${fmtEI(s.fwd_task_per_1k)} EI` : fmtInt(fwdTasks),
                  breach: s?.fwd_task_per_1k !== null && s?.fwd_task_per_1k !== undefined && s.fwd_task_per_1k > FWD_EI_THRESHOLD,
                },
                {
                  key: "rev",
                  name: "Reverse",
                  sub: `OFP: ${fmtInt(s?.total_ofp)}`,
                  primary: s?.rev_task_per_1k !== null && s?.rev_task_per_1k !== undefined ? `${fmtEI(s.rev_task_per_1k)} EI` : fmtInt(revTasks),
                  breach: s?.rev_task_per_1k !== null && s?.rev_task_per_1k !== undefined && s.rev_task_per_1k > REV_EI_THRESHOLD,
                },
                {
                  key: "days",
                  name: "Active Escalation Days",
                  sub: `${fmtInt(s?.total_cat3_tasks)} Cat 3 tagged tasks`,
                  primary: fmtInt(activeDays),
                },
              ]}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
            <div className="min-w-0 xl:col-span-2">
              <ProfileTrendCard title="Agent History & Daily Trend" dailyTrend={data?.daily_trend || []} loading={isLoading} />
            </div>
            <div className="min-w-0">
              <Category3Card title="Agent Category 3 Mix" rows={data?.by_category_3 || []} loading={isLoading} />
            </div>
          </div>
        </div>
      )}

      {tab === "cat3" && (
        <ProfileCat3Detail
          rows={data?.by_category_3 || []}
          title="Agent Category 3 Breakdown"
          contextLabel={displayName}
          profileLevel="agent"
          loading={isLoading}
        />
      )}

      {tab === "tickets" && (
        <SectionCard
          title={`Agent Ticket History (${isLoading && totalRawCount === 0 ? "…" : fmtInt(totalRawCount)})`}
          subtitle="Forward, Reverse and Delayed Delivery tickets attributed to this agent"
          bodyClassName="p-0"
        >
          <RawTicketsTable rows={data?.raw_rows || []} defaultPageSize={20} maxHeightClass="max-h-[540px]" loading={isLoading} fetching={isFetching} />
        </SectionCard>
      )}
    </div>
  );
}
