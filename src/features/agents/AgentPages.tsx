"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AppLink } from "@/components/layout/PreserveQueryLink";
import { useSearchParams } from "next/navigation";
import { useProfileTab } from "@/hooks/useProfileTab";
import type { ColumnDef } from "@tanstack/react-table";
import { AlertTriangle, Building2, IdCard, Search, User, Users, Warehouse, X } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import {
  useAgentActionsSummary,
  useAgentAnalytics,
  useAgentDetail,
} from "@/lib/api/hooks";
import type { AgentActionSummaryEntry, AgentEntityRow } from "@/lib/contracts/escalation";
import { fmtInt } from "@/lib/aggregation/math";
import { DataTable } from "@/components/data-table/DataTable";
import { CopyButton } from "@/components/ui/Badges";
import { PageHeader, ProfileTabs, SectionCard } from "@/components/layout/PageChrome";
import { PeriodEiStrip } from "@/components/layout/PeriodEiStrip";
import { Category3Card, ProfileCat3BreakdownModal, ProfileCat3Detail, ProfileTrendCard, Top3MiniCard } from "@/components/layout/ProfileSections";
import { RawTicketsTable } from "@/components/tables/RawTicketsTable";
import { agentProfileHref } from "@/components/tables/TopAgentsTable";
import { buildAgentPeriodColumnGroups } from "@/components/tables/periodEiColumns";
import {
  AgentActionChipAndCount,
  AgentActionTimelineModal,
  TakeAgentActionModal,
  actionKeyFor,
  type AgentActionTarget,
} from "@/components/overlays/AgentActionModals";

const numMeta = { numeric: true } as const;

function lookupActionSummary(
  byAgent: Record<string, AgentActionSummaryEntry> | undefined,
  casper?: string | null,
  name?: string | null
): AgentActionSummaryEntry | undefined {
  if (!byAgent) return undefined;
  const key = actionKeyFor(casper, name);
  if (byAgent[key]) return byAgent[key];
  const fallback = `NA||${String(name ?? "").trim().toUpperCase()}`;
  return fallback !== "NA||" ? byAgent[fallback] : undefined;
}

const AGENTS_INITIAL_LIMIT = 15;
const AGENTS_LOAD_MORE_STEP = 30;

type AgentAnalyticsData = NonNullable<ReturnType<typeof useAgentAnalytics>["data"]>;

interface AgentAccState {
  key: string;
  rows: AgentEntityRow[];
  totalCount: number;
  summary: AgentAnalyticsData["summary"] | undefined;
  periodMeta: AgentAnalyticsData["period_meta"] | undefined;
  exhausted: boolean;
}

function agentRowKey(r: AgentEntityRow): string {
  return [
    String(r.casper_fhr_id || "NA").trim().toUpperCase(),
    String(r.agent_name || "").trim().toUpperCase(),
    String(r.dc || "").trim().toUpperCase(),
    String(r.source_dc || "").trim().toUpperCase(),
  ].join("||");
}

function dedupeAgents(rows: AgentEntityRow[]): AgentEntityRow[] {
  const seen = new Set<string>();
  const out: AgentEntityRow[] = [];
  for (const r of rows) {
    const k = agentRowKey(r);
    if (!seen.has(k)) {
      seen.add(k);
      out.push(r);
    }
  }
  return out;
}

export function AgentsListView() {
  const { startDate, endDate, filters, anchorYmd, datesReady } = useWorkspace();
  const [actionTarget, setActionTarget] = useState<AgentActionTarget | null>(null);
  const [timelineTarget, setTimelineTarget] = useState<AgentActionTarget | null>(null);
  const [searchDraft, setSearchDraft] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const id = window.setTimeout(() => {
      setDebouncedSearch(searchDraft.trim());
    }, 300);
    return () => window.clearTimeout(id);
  }, [searchDraft]);

  const filterKey = useMemo(
    () =>
      [
        startDate,
        endDate,
        filters.region || "",
        filters.cl || "",
        filters.al || "",
        filters.source_dc || "",
        filters.dexter || "",
        filters.category_3 || "",
        filters.leg || "",
        debouncedSearch,
        anchorYmd || "",
      ].join("|"),
    [
      startDate,
      endDate,
      filters.region,
      filters.cl,
      filters.al,
      filters.source_dc,
      filters.dexter,
      filters.category_3,
      filters.leg,
      debouncedSearch,
      anchorYmd,
    ]
  );

  // Synchronously reset pagination offset/limit when filterKey changes (no stale offset fetch)
  const [pagination, setPagination] = useState<{ key: string; offset: number; limit: number }>({
    key: filterKey,
    offset: 0,
    limit: AGENTS_INITIAL_LIMIT,
  });
  const effectiveOffset = pagination.key === filterKey ? pagination.offset : 0;
  const effectiveLimit = pagination.key === filterKey ? pagination.limit : AGENTS_INITIAL_LIMIT;

  const [acc, setAcc] = useState<AgentAccState>({
    key: "",
    rows: [],
    totalCount: 0,
    summary: undefined,
    periodMeta: undefined,
    exhausted: false,
  });

  const actionsQuery = useAgentActionsSummary(undefined, true);
  const actionMap = actionsQuery.data?.by_agent;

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
      q: debouncedSearch || undefined,
      lean: true,
      include_period_ei: true,
      anchor_date: anchorYmd || undefined,
      limit: effectiveLimit,
      offset: effectiveOffset,
      sort_by: "this_week_total",
      sort_dir: "desc",
    }),
    [
      startDate,
      endDate,
      filters.region,
      filters.cl,
      filters.al,
      filters.source_dc,
      filters.dexter,
      filters.category_3,
      filters.leg,
      debouncedSearch,
      anchorYmd,
      effectiveLimit,
      effectiveOffset,
    ]
  );
  const { data, isLoading, isFetching, isPlaceholderData, isError, error, refetch } = useAgentAnalytics(
    params,
    Boolean(datesReady && startDate && endDate)
  );

  useEffect(() => {
    if (!data || isPlaceholderData) return;
    const incoming = data.agents || [];
    const incomingTotal = data.total_count ?? incoming.length;

    if (effectiveOffset === 0) {
      const unique = dedupeAgents(incoming);
      setAcc({
        key: filterKey,
        rows: unique,
        totalCount: incomingTotal,
        summary: data.summary,
        periodMeta: data.period_meta,
        exhausted: incoming.length === 0 || unique.length >= incomingTotal,
      });
      return;
    }

    setAcc((prev) => {
      if (prev.key !== filterKey) return prev;
      const seen = new Set(prev.rows.map(agentRowKey));
      const additions: AgentEntityRow[] = [];
      for (const r of incoming) {
        const k = agentRowKey(r);
        if (!seen.has(k)) {
          seen.add(k);
          additions.push(r);
        }
      }
      const nextRows = additions.length > 0 ? [...prev.rows, ...additions] : prev.rows;
      const nextTotal = Math.max(prev.totalCount, incomingTotal);
      return {
        key: filterKey,
        rows: nextRows,
        totalCount: nextTotal,
        summary: data.summary ?? prev.summary,
        periodMeta: data.period_meta ?? prev.periodMeta,
        exhausted: incoming.length === 0 || additions.length === 0 || nextRows.length >= nextTotal,
      };
    });
  }, [data, isPlaceholderData, filterKey, effectiveOffset]);

  const isFreshFirstPage = effectiveOffset === 0 && !isPlaceholderData && Boolean(data);
  const loadedAgents = useMemo(
    () => (acc.key === filterKey ? acc.rows : isFreshFirstPage ? dedupeAgents(data?.agents || []) : []),
    [acc.key, acc.rows, filterKey, isFreshFirstPage, data?.agents]
  );
  const totalCount =
    acc.key === filterKey
      ? acc.totalCount
      : isFreshFirstPage
      ? (data?.total_count ?? loadedAgents.length)
      : 0;
  const periodMeta =
    acc.key === filterKey ? acc.periodMeta : isFreshFirstPage ? data?.period_meta : undefined;
  const summary =
    acc.key === filterKey ? acc.summary : isFreshFirstPage ? data?.summary : undefined;
  const exhausted = acc.key === filterKey ? acc.exhausted : false;
  const hasMore = !exhausted && loadedAgents.length < totalCount;
  const isInitialLoading = isLoading || (isFetching && effectiveOffset === 0 && loadedAgents.length === 0);
  const isLoadingMore = isFetching && effectiveOffset > 0 && loadedAgents.length > 0;

  const handleLoadMore = useCallback(() => {
    if (isLoading || isFetching || !hasMore) return;
    setPagination({
      key: filterKey,
      offset: loadedAgents.length,
      limit: AGENTS_LOAD_MORE_STEP,
    });
  }, [isLoading, isFetching, hasMore, filterKey, loadedAgents.length]);

  const toTarget = (r: AgentEntityRow): AgentActionTarget => {
    const p = r.period_ei?.this_week;
    return {
      casper_fhr_id: r.casper_fhr_id || "NA",
      agent_name: r.agent_name,
      region: r.region || "Unassigned",
      cl: r.cl || "Unassigned",
      al: r.al || "Unassigned",
      source_dc: r.source_dc || "Unassigned",
      dc: r.dc || "",
      week_fwd_tasks: p?.fwd ?? Number(r.forward_task || 0),
      week_rev_tasks: p?.rev ?? Number(r.reverse_task || 0),
      week_imd_count: p?.imd_count ?? Number(r.imd_count || 0),
      week_pndwh_count: p?.pndwh_count ?? Number(r.pndwh_count || 0),
      week_delayed_3bd_count: p?.delayed_3bd_count ?? 0,
    };
  };

  const columns = useMemo<ColumnDef<AgentEntityRow, unknown>[]>(
    () => [
      {
        accessorKey: "agent_name",
        header: "Agent",
        cell: ({ row }) => (
          <AppLink
            href={agentProfileHref({ ...row.original, dexter: row.original.dc })}
            title={row.original.agent_name}
            className="block max-w-[155px] truncate font-semibold text-[var(--accent)] hover:underline"
          >
            {row.original.agent_name}
          </AppLink>
        ),
      },
      {
        accessorKey: "dc",
        header: "Dexter",
        cell: ({ row }) => (
          <AppLink
            href={`/dexters/${encodeURIComponent(row.original.dc)}`}
            title={row.original.dc}
            className="inline-block max-w-[120px] truncate align-bottom hover:text-[var(--accent)] hover:underline"
          >
            {row.original.dc}
          </AppLink>
        ),
      },
      ...buildAgentPeriodColumnGroups<AgentEntityRow>(
        (r) => r.period_ei,
        periodMeta,
        (r) => ({
          profileLevel: "agent",
          scope: {
            casper_fhr_id: r.casper_fhr_id,
            agent_name: r.agent_name,
            dexter: r.dc || undefined,
            source_dc: r.source_dc || undefined,
          },
          contextLabel: r.agent_name,
        })
      ),
      { accessorKey: "region", header: "Region" },
      {
        accessorKey: "source_dc",
        header: "Source DC",
        cell: ({ row }) => (
          <AppLink
            href={`/source-dc/${encodeURIComponent(row.original.source_dc)}`}
            title={row.original.source_dc}
            className="inline-block max-w-[120px] truncate align-bottom hover:text-[var(--accent)] hover:underline"
          >
            {row.original.source_dc}
          </AppLink>
        ),
      },
      { accessorKey: "al", header: "AL" },
      { accessorKey: "cl", header: "CL" },
      { accessorKey: "active_days", header: "Days", meta: numMeta, cell: ({ getValue }) => fmtInt(getValue() as number) },
      {
        accessorKey: "top_category_3",
        header: "Top Category 3",
        cell: ({ getValue }) => {
          const val = String(getValue() || "").trim();
          return (
            <span className="block max-w-[150px] truncate" title={val || undefined}>
              {val || "—"}
            </span>
          );
        },
      },
      {
        id: "agent_action",
        header: "Action",
        enableSorting: false,
        cell: ({ row }) => {
          const r = row.original;
          const entry = lookupActionSummary(actionMap, r.casper_fhr_id, r.agent_name);
          return (
            <AgentActionChipAndCount
              entry={entry}
              onTakeAction={() => setActionTarget(toTarget(r))}
              onOpenTimeline={() => setTimelineTarget(toTarget(r))}
            />
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [periodMeta, actionMap]
  );

  const uniqueAgentsDisplay = summary?.total_unique_agents || summary?.total_agents || totalCount;
  const actionCountTotal = useMemo(
    () => Object.values(actionMap || {}).reduce((acc, v) => acc + (Number(v.count) || 0), 0),
    [actionMap]
  );
  const errorMessage = error instanceof Error ? error.message : String(error || "Failed to load agents.");

  return (
    <div className="space-y-3">
      <PageHeader title="Agents" subtitle="Attributed task counts only (no individual agent EI). Click any agent to open their focused profile or take a disciplinary action." />
      {isError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--rose-border)] bg-[var(--rose-soft)] px-3.5 py-2 text-[12px] text-[var(--rose)]"
        >
          <span className="inline-flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Unable to load agents: {errorMessage}
          </span>
          <button
            type="button"
            onClick={() => void refetch()}
            className="cursor-pointer rounded border border-[var(--rose-border)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11.5px] font-bold text-[var(--rose)] hover:opacity-90"
          >
            Retry
          </button>
        </div>
      )}
      <section className="grid grid-cols-2 divide-y divide-[var(--border-soft)] overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-card lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        {[
          {
            label: "Unique Agents",
            value: fmtInt(uniqueAgentsDisplay),
            cls: "",
            sub: (
              <>
                Avg <span className="font-mono-num">{Number(summary?.avg_tasks_per_agent || 0).toFixed(1)}</span> tasks / agent
              </>
            ),
          },
          {
            label: "Forward Tasks",
            value: fmtInt(summary?.total_forward_task),
            cls: "text-[#4F46E5] dark:text-[#818CF8]",
            sub: (
              <>
                IMD: <span className="font-mono-num">{fmtInt(summary?.imd_count)}</span>
              </>
            ),
          },
          {
            label: "Reverse Tasks",
            value: fmtInt(summary?.total_reverse_task),
            cls: "text-[#0F766E] dark:text-[#2DD4BF]",
            sub: (
              <>
                PNDWH: <span className="font-mono-num">{fmtInt(summary?.pndwh_count)}</span>
                {summary?.delayed_3bd_count !== undefined && (
                  <>
                    {" "}· D&gt;3BD: <span className="font-mono-num">{fmtInt(summary.delayed_3bd_count)}</span>
                  </>
                )}
              </>
            ),
          },
          { label: "Actions Logged", value: fmtInt(actionCountTotal), cls: "", sub: "Trained · Verbal · Written · Term" },
        ].map((k, idx) => (
          <div key={k.label} className={`px-3 py-2 ${idx % 2 === 0 ? "border-r border-[var(--border-soft)] lg:border-r-0" : ""}`}>
            <div className="text-[11px] font-bold text-[var(--ink-secondary)]">{k.label}</div>
            <div className={`mt-0.5 font-mono-num text-[18px] font-extrabold leading-tight ${k.cls || "text-[var(--ink-primary)]"}`}>
              {isInitialLoading ? (
                <div className="h-6 w-20 animate-pulse rounded bg-[var(--bg-subtle)]" />
              ) : (
                k.value
              )}
            </div>
            <div className="truncate text-[10.5px] text-[var(--ink-muted)]">{k.sub}</div>
          </div>
        ))}
      </section>
      <SectionCard title={`All Agents (${isInitialLoading && !totalCount ? "…" : fmtInt(totalCount)})`} bodyClassName="p-0">
        <DataTable
          data={loadedAgents}
          columns={columns}
          serverInfinite={{
            totalCount,
            hasMore,
            isLoadingMore,
            onLoadMore: handleLoadMore,
          }}
          stickyFirstCol
          stickyLastCol
          toolbarExtra={
            <label className="relative flex w-full items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-[11.5px] focus-within:border-[var(--accent)] sm:w-[260px]">
              <Search className="mr-1.5 h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
              <input
                type="text"
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
                placeholder="Search agent, Casper ID, DC, region..."
                aria-label="Search agents on server"
                className="w-full bg-transparent text-[12px] text-[var(--ink-primary)] placeholder:text-[var(--ink-faint)] focus:outline-none"
              />
              {searchDraft && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchDraft("");
                    setDebouncedSearch("");
                  }}
                  aria-label="Clear agent search"
                  className="ml-1 cursor-pointer text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </label>
          }
          maxHeightClass="max-h-[580px]"
          loading={isInitialLoading}
          fetching={isFetching && !isLoadingMore}
          emptyText={isError ? `Failed to load agents: ${errorMessage}` : "No agents match current filters."}
        />
      </SectionCard>
      {actionTarget && (
        <TakeAgentActionModal
          target={actionTarget}
          summary={lookupActionSummary(actionMap, actionTarget.casper_fhr_id, actionTarget.agent_name)}
          onClose={() => setActionTarget(null)}
        />
      )}
      {timelineTarget && (
        <AgentActionTimelineModal
          target={timelineTarget}
          onClose={() => setTimelineTarget(null)}
          onAddAction={() => {
            const next = timelineTarget;
            setTimelineTarget(null);
            setActionTarget(next);
          }}
        />
      )}
    </div>
  );
}

const AGENT_PROFILE_TABS = ["overview", "cat3", "tickets"] as const;

export function AgentProfileView({ agentId }: { agentId: string }) {
  const sp = useSearchParams();
  const { startDate, endDate } = useWorkspace();
  const [tab, setTab] = useProfileTab(AGENT_PROFILE_TABS, "overview");
  const [cat3ModalCat, setCat3ModalCat] = useState<string | null>(null);
  const [actionModalOpen, setActionModalOpen] = useState(false);
  const [timelineModalOpen, setTimelineModalOpen] = useState(false);
  const name = sp.get("name") || "";
  const dc = sp.get("dc") || undefined;
  const sourceDcParam = sp.get("source_dc") || undefined;
  const looksLikeCasper = Boolean(agentId && (name || /^\d+$/.test(agentId)));
  const casper = looksLikeCasper ? agentId : "";
  const agentName = name || (looksLikeCasper ? "" : agentId);

  const { data, isLoading, isFetching, isError, error, refetch } = useAgentDetail(
    casper,
    agentName,
    dc,
    startDate,
    endDate
  );
  const agent = data?.agent;
  const s = data?.summary;
  const profileErrorMessage = error instanceof Error ? error.message : String(error || "Failed to load agent profile.");

  const displayName = agent?.agent_name && agent.agent_name !== "Unknown" ? agent.agent_name : agentName || agentId;
  const displayCasper = agent?.casper_fhr_id && agent.casper_fhr_id.toUpperCase() !== "NA" ? agent.casper_fhr_id : casper || "";
  const resolvedDexter = agent?.dexter || dc || undefined;
  const resolvedSourceDc = agent?.source_dc || sourceDcParam || undefined;
  const actionsQuery = useAgentActionsSummary(undefined, true);
  const actionEntry = lookupActionSummary(actionsQuery.data?.by_agent, displayCasper, displayName);

  const delayed3bdTotal = useMemo(
    () => (data?.daily_trend || []).reduce((acc, d) => acc + (Number(d.delayed_3bd_count) || 0), 0),
    [data?.daily_trend]
  );

  const actionTarget: AgentActionTarget = useMemo(
    () => ({
      casper_fhr_id: displayCasper || "NA",
      agent_name: displayName,
      region: agent?.region || "Unassigned",
      cl: agent?.cl || "Unassigned",
      al: agent?.al || "Unassigned",
      source_dc: resolvedSourceDc || "Unassigned",
      dc: resolvedDexter || "",
      week_fwd_tasks: Number(s?.total_forward_task) || 0,
      week_rev_tasks: Number(s?.total_reverse_task) || 0,
      week_imd_count: Number(s?.imd_count) || 0,
      week_pndwh_count: Number(s?.pndwh_count) || 0,
      week_delayed_3bd_count: delayed3bdTotal,
    }),
    [displayCasper, displayName, agent?.region, agent?.cl, agent?.al, resolvedSourceDc, resolvedDexter, s, delayed3bdTotal]
  );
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

      {/* Agent-Specific 4-Card KPI Strip (Counts Only — No Individual EI) */}
      {isError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--rose-border)] bg-[var(--rose-soft)] px-3.5 py-2 text-[12px] text-[var(--rose)]"
        >
          <span className="inline-flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Unable to load agent profile: {profileErrorMessage}
          </span>
          <button
            type="button"
            onClick={() => void refetch()}
            className="cursor-pointer rounded border border-[var(--rose-border)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11.5px] font-bold text-[var(--rose)] hover:opacity-90"
          >
            Retry
          </button>
        </div>
      )}
      <section
        aria-label={`${displayName} KPIs`}
        className="grid grid-cols-1 divide-y divide-[var(--border-soft)] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-card sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-4"
      >
        <div className="flex min-w-0 flex-col gap-1.5 px-4 py-3.5">
          <span className="truncate text-[12px] font-bold text-[var(--ink-secondary)]">Forward Tasks</span>
          <div className="font-mono-num text-[26px] font-extrabold leading-tight text-[#4F46E5] dark:text-[#818CF8]">
            {isLoading ? placeholder : fmtInt(fwdTasks)}
          </div>
          <div className="truncate text-[12px] font-medium text-[var(--ink-muted)]">
            {`${fwdPct}% of agent tasks · IMD ${fmtInt(s?.imd_count)}`}
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-1.5 px-4 py-3.5">
          <span className="truncate text-[12px] font-bold text-[var(--ink-secondary)]">Reverse Tasks</span>
          <div className="font-mono-num text-[26px] font-extrabold leading-tight text-[#0F766E] dark:text-[#2DD4BF]">
            {isLoading ? placeholder : fmtInt(revTasks)}
          </div>
          <div className="truncate text-[12px] font-medium text-[var(--ink-muted)]">
            {`${revPct}% of agent tasks · PNDWH ${fmtInt(s?.pndwh_count)}`}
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

      <div className="flex flex-wrap items-center justify-between gap-2">
        <ProfileTabs
          active={tab}
          onChange={setTab}
          tabs={[
            { id: "overview", label: "Overview" },
            { id: "cat3", label: "Cat 3", count: isLoading && cat3Count === 0 ? "…" : cat3Count },
            { id: "tickets", label: "Tickets", count: isLoading && totalRawCount === 0 ? "…" : totalRawCount },
          ]}
        />
        <AgentActionChipAndCount
          entry={actionEntry}
          onTakeAction={() => setActionModalOpen(true)}
          onOpenTimeline={() => setTimelineModalOpen(true)}
        />
      </div>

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
                onClick: () => setCat3ModalCat(c.category_3),
              }))}
            />
            <Top3MiniCard
              title="Agent Task Snapshot"
              loading={isLoading}
              items={[
                {
                  key: "fwd",
                  name: "Forward Tasks",
                  sub: `${fwdPct}% of agent tasks · IMD ${fmtInt(s?.imd_count)}`,
                  primary: fmtInt(fwdTasks),
                },
                {
                  key: "rev",
                  name: "Reverse Tasks",
                  sub: `${revPct}% of agent tasks · PNDWH ${fmtInt(s?.pndwh_count)}`,
                  primary: fmtInt(revTasks),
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

      {cat3ModalCat && (
        <ProfileCat3BreakdownModal
          category3={cat3ModalCat}
          profileLevel="agent"
          scope={{
            casper_fhr_id: displayCasper || undefined,
            agent_name: displayName || undefined,
            dexter: agent?.dexter || undefined,
          }}
          contextLabel={displayName}
          initialTab="tickets"
          onClose={() => setCat3ModalCat(null)}
        />
      )}
      {actionModalOpen && (
        <TakeAgentActionModal
          target={actionTarget}
          summary={actionEntry}
          onClose={() => setActionModalOpen(false)}
        />
      )}
      {timelineModalOpen && (
        <AgentActionTimelineModal
          target={actionTarget}
          onClose={() => setTimelineModalOpen(false)}
          onAddAction={() => {
            setTimelineModalOpen(false);
            setActionModalOpen(true);
          }}
        />
      )}
    </div>
  );
}
