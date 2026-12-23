"use client";

import React, { useMemo, useState } from "react";
import { AppLink } from "@/components/layout/PreserveQueryLink";
import { useSearchParams } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { Search } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useAgentAnalytics, useAgentDetail } from "@/lib/api/hooks";
import type { AgentEntityRow } from "@/lib/contracts/escalation";
import { fmtInt } from "@/lib/aggregation/math";
import { DataTable } from "@/components/data-table/DataTable";
import { PageHeader, SectionCard, SummaryKpiStrip } from "@/components/layout/PageChrome";
import { Category3Card, ProfileTrendCard } from "@/components/layout/ProfileSections";
import { RawTicketsTable } from "@/components/tables/RawTicketsTable";
import { agentProfileHref } from "@/components/tables/TopAgentsTable";

const numMeta = { numeric: true } as const;

export function AgentsListView() {
  const { startDate, endDate, filters } = useWorkspace();
  const [q, setQ] = useState("");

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
  const { data, isLoading } = useAgentAnalytics(params, Boolean(startDate && endDate));

  const agents = useMemo(() => {
    const list = [...(data?.agents || [])].sort((a, b) => b.total_task - a.total_task);
    const needle = q.trim().toLowerCase();
    if (!needle) return list;
    return list.filter((a) =>
      [a.agent_name, a.casper_fhr_id, a.region, a.cl, a.al, a.source_dc, a.dc, a.top_category_3 || ""]
        .join(" ")
        .toLowerCase()
        .includes(needle)
    );
  }, [data?.agents, q]);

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
      {
        accessorKey: "casper_fhr_id",
        header: "Casper ID",
        cell: ({ getValue }) => (
          <span className="font-mono-num text-[12px] text-[var(--ink-secondary)]">
            {String(getValue() || "NA") === "NA" ? "—" : String(getValue())}
          </span>
        ),
      },
      { accessorKey: "region", header: "Region" },
      { accessorKey: "cl", header: "CL" },
      { accessorKey: "al", header: "AL" },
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
      { accessorKey: "forward_task", header: () => <span className="block text-right">Fwd (incl. Delayed)</span>, meta: numMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "reverse_task", header: () => <span className="block text-right">Rev</span>, meta: numMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "total_task", header: () => <span className="block text-right">Total</span>, meta: numMeta, cell: ({ getValue }) => <span className="font-bold">{fmtInt(getValue() as number)}</span> },
      { accessorKey: "active_days", header: () => <span className="block text-right">Days</span>, meta: numMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
      { accessorKey: "top_category_3", header: "Top Category 3", cell: ({ getValue }) => <span className="block max-w-[220px] truncate">{String(getValue() || "—")}</span> },
    ],
    []
  );

  const summary = data?.summary;
  return (
    <div className="space-y-5">
      <PageHeader title="Agents" subtitle="Agent-level escalation rollup with attributed tasks. Click an agent to open their profile." />
      <section className="grid grid-cols-2 overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] lg:grid-cols-4">
        {[
          { label: "Unique Agents", value: fmtInt(summary?.total_unique_agents || summary?.total_agents) },
          { label: "Forward Tasks (incl. Delayed)", value: fmtInt(summary?.total_forward_task) },
          { label: "Reverse Tasks", value: fmtInt(summary?.total_reverse_task) },
          { label: "Avg Tasks / Agent", value: Number(summary?.avg_tasks_per_agent || 0).toFixed(1) },
        ].map((k) => (
          <div key={k.label} className="px-4 py-3">
            <div className="text-[12px] font-semibold text-[var(--ink-muted)]">{k.label}</div>
            <div className="font-mono-num text-[22px] font-bold text-[var(--ink-primary)]">{isLoading ? "…" : k.value}</div>
          </div>
        ))}
      </section>
      <SectionCard
        title={`All Agents (${fmtInt(agents.length)})`}
        actions={
          <label className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1.5 text-[12px]">
            <Search className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search agent, DC, region..."
              className="w-48 bg-transparent focus:outline-none"
            />
          </label>
        }
        bodyClassName="p-0"
      >
        <DataTable
          data={agents}
          columns={columns}
          initialSorting={[{ id: "total_task", desc: true }]}
          stickyFirstCol
          defaultPageSize={25}
          maxHeightClass="max-h-[560px]"
          emptyText={isLoading ? "Loading agents..." : "No agents match current filters."}
        />
      </SectionCard>
    </div>
  );
}

export function AgentProfileView({ agentId }: { agentId: string }) {
  const sp = useSearchParams();
  const { startDate, endDate } = useWorkspace();
  const name = sp.get("name") || "";
  const dc = sp.get("dc") || undefined;
  const looksLikeCasper = Boolean(agentId && (name || /^\d+$/.test(agentId)));
  const casper = looksLikeCasper ? agentId : "";
  const agentName = name || (looksLikeCasper ? "" : agentId);

  const { data, isLoading } = useAgentDetail(casper, agentName, dc, startDate, endDate);
  const agent = data?.agent;

  return (
    <div className="space-y-5">
      <PageHeader
        title={agent?.agent_name || agentName || agentId}
        profileType="Agent Profile"
        subtitle={`Agent profile${agent?.dexter ? ` · ${agent.dexter}` : ""}${agent?.source_dc ? ` · ${agent.source_dc}` : ""}${agent?.al ? ` · AL ${agent.al}` : ""}${agent?.cl ? ` · CL ${agent.cl}` : ""}`}
        breadcrumbs={[
          { label: "Agents", href: "/agents" },
          ...(agent?.dexter
            ? [{ label: agent.dexter, href: `/dexters/${encodeURIComponent(agent.dexter)}` }]
            : []),
          { label: agent?.agent_name || agentName || agentId },
        ]}
      />
      <SummaryKpiStrip summary={data?.summary} loading={isLoading} contextLabel={agent?.agent_name || agentId} />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <ProfileTrendCard dailyTrend={data?.daily_trend || []} loading={isLoading} />
        </div>
        <Category3Card rows={data?.by_category_3 || []} loading={isLoading} />
      </div>
      <SectionCard
        title="Recent Tickets"
        subtitle={`Latest ${data?.raw_count || 0} tickets attributed to this agent`}
        bodyClassName="p-0"
      >
        <RawTicketsTable rows={data?.raw_rows || []} />
      </SectionCard>
    </div>
  );
}
