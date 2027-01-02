"use client";

import React, { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { AppLink } from "@/components/layout/PreserveQueryLink";
import { DataTable } from "@/components/data-table/DataTable";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useAgentActionsSummary, usePeriodEiMatrix } from "@/lib/api/hooks";
import {
  buildAgentPeriodColumnGroups,
  buildAgentShortPeriodMap,
  lookupAgentPeriodEi,
} from "@/components/tables/periodEiColumns";
import {
  AgentActionChipAndCount,
  AgentActionTimelineModal,
  TakeAgentActionModal,
  actionKeyFor,
  type AgentActionTarget,
} from "@/components/overlays/AgentActionModals";
import type { AgentActionSummaryEntry, PeriodEiEntity, TopAgentRow } from "@/lib/contracts/escalation";

export function agentProfileHref(row: {
  casper_fhr_id?: string | null;
  agent_name?: string | null;
  dexter?: string | null;
  source_dc?: string | null;
}): string {
  const casper = String(row.casper_fhr_id || "").trim();
  const name = String(row.agent_name || "").trim();
  const id = casper && casper.toUpperCase() !== "NA" ? casper : name;
  const sp = new URLSearchParams();
  if (name) sp.set("name", name);
  if (row.dexter) sp.set("dc", row.dexter);
  if (row.source_dc) sp.set("source_dc", row.source_dc);
  const qs = sp.toString();
  return `/agents/${encodeURIComponent(id)}${qs ? `?${qs}` : ""}`;
}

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

export function TopAgentsTable({
  agents,
  showDexter = false,
  showSourceDc = false,
  scopeSourceDc,
  scopeDexter,
  periodByAgent,
  periodsMeta,
  defaultPageSize = 15,
  loading = false,
  fetching = false,
}: {
  agents: TopAgentRow[];
  showDexter?: boolean;
  showSourceDc?: boolean;
  scopeSourceDc?: string;
  scopeDexter?: string;
  periodByAgent?: Record<string, PeriodEiEntity>;
  periodsMeta?: Record<string, { start: string; end: string }>;
  defaultPageSize?: number;
  loading?: boolean;
  fetching?: boolean;
}) {
  const { anchorYmd, datesReady } = useWorkspace();
  const [actionTarget, setActionTarget] = useState<AgentActionTarget | null>(null);
  const [timelineTarget, setTimelineTarget] = useState<AgentActionTarget | null>(null);

  const hasInlinePeriodEi = useMemo(
    () => agents.some((a) => Boolean(a.period_ei)),
    [agents]
  );
  const hasScope = Boolean(scopeSourceDc || scopeDexter);
  // Only fall back to period-ei-matrix when rows lack inline period_ei AND scope is narrowed (never Pan-India 4+ MB scan)
  const shouldFetchPeriodMatrix = Boolean(
    datesReady && anchorYmd && !periodByAgent && agents.length > 0 && !hasInlinePeriodEi && hasScope
  );

  const periodQuery = usePeriodEiMatrix(
    anchorYmd,
    true,
    shouldFetchPeriodMatrix,
    hasScope ? { source_dc: scopeSourceDc, dexter: scopeDexter } : undefined
  );
  const actionsQuery = useAgentActionsSummary(
    hasScope ? { source_dc: scopeSourceDc, dexter: scopeDexter } : undefined,
    true
  );

  const resolvedByAgent = periodByAgent ?? periodQuery.data?.by_agent;
  const resolvedPeriods = periodsMeta ?? periodQuery.data?.periods;
  const shortMap = useMemo(() => buildAgentShortPeriodMap(resolvedByAgent), [resolvedByAgent]);
  const actionMap = actionsQuery.data?.by_agent;

  const getRowPeriod = (r: TopAgentRow): PeriodEiEntity | undefined =>
    r.period_ei ?? lookupAgentPeriodEi(resolvedByAgent, r, shortMap);

  const toTarget = (r: TopAgentRow): AgentActionTarget => {
    const p = getRowPeriod(r)?.this_week;
    return {
      casper_fhr_id: r.casper_fhr_id || "NA",
      agent_name: r.agent_name,
      source_dc: r.source_dc || scopeSourceDc || "Unassigned",
      dc: r.dexter || scopeDexter || "",
      week_fwd_tasks: p?.fwd ?? Number(r.forward_task || 0),
      week_rev_tasks: p?.rev ?? Number(r.reverse_task || 0),
      week_imd_count: p?.imd_count ?? Number(r.imd_count || 0),
      week_pndwh_count: p?.pndwh_count ?? Number(r.pndwh_count || 0),
      week_delayed_3bd_count: p?.delayed_3bd_count ?? 0,
    };
  };

  const columns = useMemo<ColumnDef<TopAgentRow, unknown>[]>(() => {
    const cols: ColumnDef<TopAgentRow, unknown>[] = [
      {
        accessorKey: "agent_name",
        header: "Agent",
        cell: ({ row }) => (
          <AppLink
            href={agentProfileHref(row.original)}
            title={row.original.agent_name}
            className="block max-w-[155px] truncate font-semibold text-[var(--accent)] hover:underline"
          >
            {row.original.agent_name}
          </AppLink>
        ),
      },
      ...buildAgentPeriodColumnGroups<TopAgentRow>(
        (r) => getRowPeriod(r),
        resolvedPeriods,
        (r) => ({
          profileLevel: "agent",
          scope: {
            casper_fhr_id: r.casper_fhr_id,
            agent_name: r.agent_name,
            dexter: r.dexter || scopeDexter || undefined,
            source_dc: r.source_dc || scopeSourceDc || undefined,
          },
          contextLabel: r.agent_name,
        })
      ),
      {
        id: "rank",
        header: "#",
        accessorFn: (r, idx) => r.rank || idx + 1,
        meta: numMeta,
        cell: ({ row }) => (
          <span className="font-mono-num text-[var(--ink-muted)]">{row.original.rank || row.index + 1}</span>
        ),
      },
      {
        accessorKey: "casper_fhr_id",
        header: "Casper ID",
        cell: ({ getValue }) => {
          const val = String(getValue() || "").trim();
          return (
            <span className="font-mono-num text-[12px] text-[var(--ink-secondary)]">
              {val && val.toUpperCase() !== "NA" ? val : "—"}
            </span>
          );
        },
      },
    ];

    if (showDexter) {
      cols.push({
        accessorKey: "dexter",
        header: "Dexter",
        cell: ({ getValue }) => {
          const dx = String(getValue() || "").trim();
          return dx ? (
            <AppLink
              href={`/dexters/${encodeURIComponent(dx)}`}
              className="text-[var(--ink-secondary)] hover:text-[var(--accent)] hover:underline"
            >
              {dx}
            </AppLink>
          ) : (
            <span className="text-[var(--ink-faint)]">—</span>
          );
        },
      });
    }

    if (showSourceDc) {
      cols.push({
        accessorKey: "source_dc",
        header: "Source DC",
        cell: ({ getValue }) => {
          const dc = String(getValue() || "").trim();
          return dc ? (
            <AppLink
              href={`/source-dc/${encodeURIComponent(dc)}`}
              className="text-[var(--ink-secondary)] hover:text-[var(--accent)] hover:underline"
            >
              {dc}
            </AppLink>
          ) : (
            <span className="text-[var(--ink-faint)]">—</span>
          );
        },
      });
    }

    cols.push(
      {
        accessorKey: "share_pct",
        header: () => <span className="block text-right">Share</span>,
        meta: numMeta,
        cell: ({ getValue }) => (
          <span className="text-[var(--ink-muted)]">{Number(getValue() || 0).toFixed(1)}%</span>
        ),
      },
      {
        accessorKey: "top_category_3",
        header: "Top Category 3",
        cell: ({ getValue }) => {
          const val = String(getValue() || "").trim();
          return (
            <span className="block max-w-[150px] truncate text-[12px] text-[var(--ink-secondary)]" title={val}>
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
      }
    );

    return cols;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showDexter, showSourceDc, resolvedByAgent, resolvedPeriods, shortMap, actionMap, scopeSourceDc, scopeDexter, hasInlinePeriodEi]);

  return (
    <div className="w-full min-w-0">
      {shouldFetchPeriodMatrix && periodQuery.isError && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--rose-border)] bg-[var(--rose-soft)] px-3 py-1.5 text-[11.5px] text-[var(--rose)]">
          <span>Unable to load Today / Yesterday / This Week agent counts.</span>
          <button
            type="button"
            onClick={() => void periodQuery.refetch()}
            className="cursor-pointer rounded border border-[var(--rose-border)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-bold hover:opacity-90"
          >
            Retry
          </button>
        </div>
      )}
      {shouldFetchPeriodMatrix && periodQuery.isLoading && !resolvedByAgent && (
        <div className="border-b border-[var(--border-soft)] bg-[var(--bg-subtle)]/50 px-3 py-1 text-[11px] font-medium text-[var(--ink-muted)]">
          Loading Today / Yesterday / This Week agent task, IMD, D&gt;3BD &amp; PNDWH counts...
        </div>
      )}
      <DataTable
        data={agents}
        columns={columns}
        initialSorting={[{ id: "this_week_total", desc: true }]}
        defaultPageSize={defaultPageSize}
        stickyFirstCol
        stickyLastCol
        searchable
        searchPlaceholder="Search agent, Casper ID, hub, Cat 3..."
        maxHeightClass="max-h-[480px]"
        loading={loading}
        fetching={fetching || periodQuery.isFetching}
        emptyText="No attributed agent tasks in this range. Agent attribution is mapped directly from the Raw sheet's FWD/REV agent columns."
      />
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
