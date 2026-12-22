"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { ChevronRight, FileSpreadsheet, Layers, Search, UserCheck, Users, X } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useAgentAnalytics } from "@/lib/api/hooks";
import type { AgentEntityRow, AgentHierarchyNode } from "@/lib/contracts/escalation";
import { fmtInt } from "@/lib/aggregation/math";
import { DataTable } from "@/components/data-table/DataTable";
import { LoadingOverlay, TaskMagCell } from "@/components/ui/Badges";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";

export type AgentHierLevel = "pan_india" | "region" | "cl" | "al" | "source_dc" | "dexter" | "agents";

const HIER_ROUTES: { id: AgentHierLevel; label: string; href: string }[] = [
  { id: "agents", label: "All Agents", href: "/agents" },
  { id: "region", label: "Region", href: "/agents/region" },
  { id: "cl", label: "CL", href: "/agents/cl" },
  { id: "al", label: "AL", href: "/agents/al" },
  { id: "source_dc", label: "Source DC", href: "/agents/source-dc" },
  { id: "dexter", label: "Dexter", href: "/agents/dexter" },
];

export function AgentsView({ initialLevel = "agents" }: { initialLevel?: AgentHierLevel }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    startDate,
    endDate,
    filters,
    globalQuery,
    setFilter,
    clearFilter,
    openHubDrawer,
    openAgentDrawer,
    exportActiveXlsx,
    exportingXlsx,
  } = useWorkspace();

  const [granularity, setGranularity] = useState<"daily" | "weekly">("daily");
  const level = initialLevel;
  const [draftQuery, setDraftQuery] = useState("");
  const [localQuery, setLocalQuery] = useState("");

  const effectiveQuery = localQuery || globalQuery || undefined;

  const { data, isLoading, isFetching, error } = useAgentAnalytics({
    granularity,
    start_date: startDate,
    end_date: endDate,
    region: filters.region || undefined,
    cl: filters.cl || undefined,
    al: filters.al || undefined,
    source_dc: filters.source_dc || undefined,
    dexter: filters.dexter || undefined,
    category_3: filters.category_3 || undefined,
    leg: filters.leg || undefined,
    q: effectiveQuery,
  });

  const periods = useMemo(() => data?.periods || [], [data?.periods]);
  const summary = data?.summary;
  const agents = useMemo(() => data?.agents || [], [data?.agents]);

  const activeHierRows = useMemo<AgentHierarchyNode[]>(() => {
    if (!data) return [];
    if (level === "pan_india") return data.pan_india ? [{ ...data.pan_india, name: "Pan India" }] : [];
    if (level === "region") return data.by_region || [];
    if (level === "cl") return data.by_cl || [];
    if (level === "al") return data.by_al || [];
    if (level === "source_dc") return data.by_source_dc || [];
    if (level === "dexter") return data.by_dexter || [];
    return [];
  }, [data, level]);

  const maxHierTasks = useMemo(
    () => Math.max(1, ...activeHierRows.map((r) => r.total_task)),
    [activeHierRows]
  );
  const maxAgentTasks = useMemo(
    () => Math.max(1, ...agents.map((a) => a.total_task)),
    [agents]
  );

  const buildScopedHref = (basePath: string, overrides?: Record<string, string | null>) => {
    const sp = new URLSearchParams(searchParams.toString());
    if (overrides) {
      Object.entries(overrides).forEach(([k, v]) => {
        if (v) sp.set(k, v);
        else sp.delete(k);
      });
    }
    const qs = sp.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  const handleDrillNode = (node: AgentHierarchyNode) => {
    if (level === "region" && node.region) {
      router.push(
        buildScopedHref("/agents/cl", {
          region: node.region,
          cl: null,
          al: null,
          source_dc: null,
          dexter: null,
        })
      );
    } else if (level === "cl" && node.cl) {
      router.push(
        buildScopedHref("/agents/al", {
          cl: node.cl,
          al: null,
          source_dc: null,
          dexter: null,
        })
      );
    } else if (level === "al" && node.al) {
      router.push(
        buildScopedHref("/agents/source-dc", {
          al: node.al,
          source_dc: null,
          dexter: null,
        })
      );
    } else if (level === "source_dc" && node.source_dc) {
      router.push(
        buildScopedHref("/agents/dexter", {
          source_dc: node.source_dc,
          dexter: null,
        })
      );
    } else if (level === "dexter" && node.dexter) {
      router.push(
        buildScopedHref("/agents", {
          dexter: node.dexter,
        })
      );
    }
  };

  const hierColumns = useMemo<ColumnDef<AgentHierarchyNode, unknown>[]>(() => {
    const labelMap: Record<AgentHierLevel, string> = {
      pan_india: "Scope",
      region: "Region",
      cl: "Cluster Lead (CL)",
      al: "Area Lead (AL)",
      source_dc: "Source DC",
      dexter: "Dexter Hub",
      agents: "Entity",
    };

    const getName = (n: AgentHierarchyNode) =>
      n.dexter || n.source_dc || n.al || n.cl || n.region || n.name || "—";

    const cols: ColumnDef<AgentHierarchyNode, unknown>[] = [
      {
        id: "entity",
        header: labelMap[level],
        accessorFn: (n) => getName(n),
        cell: ({ row }) => {
          const name = getName(row.original);
          return (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleDrillNode(row.original);
                }}
                className="font-bold text-[var(--accent)] hover:underline cursor-pointer text-left"
                title={level === "dexter" ? "Filter Dexter & view Agents" : "Click to navigate to next level"}
              >
                {name}
              </button>
              {level === "dexter" && row.original.dexter && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openHubDrawer(row.original.dexter!);
                  }}
                  className="rounded border border-[var(--border-hairline)] px-1 py-0.2 text-[9.5px] font-semibold text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                >
                  Hub
                </button>
              )}
            </div>
          );
        },
      },
    ];

    if (level === "cl" || level === "al") {
      cols.push({
        id: "regions",
        header: "Region",
        accessorFn: (r) => (r.regions || []).join(", ") || r.region || "—",
      });
    }
    if (level === "al") {
      cols.push({ accessorKey: "cl", header: "CL" });
    }
    if (level === "source_dc" || level === "dexter") {
      cols.push(
        { accessorKey: "region", header: "Region" },
        { accessorKey: "cl", header: "CL" },
        { accessorKey: "al", header: "AL" }
      );
    }
    if (level === "dexter") {
      cols.push({ accessorKey: "source_dc", header: "Source DC" });
    }

    cols.push(
      {
        accessorKey: "agent_count",
        header: () => <span className="block text-right">Agents</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => <span className="font-mono-num font-bold">{fmtInt(getValue() as number)}</span>,
      },
      {
        accessorKey: "forward_task",
        header: () => <span className="block text-right">Fwd</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => fmtInt(getValue() as number),
      },
      {
        accessorKey: "reverse_task",
        header: () => <span className="block text-right">Rev</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => fmtInt(getValue() as number),
      },
      {
        accessorKey: "total_task",
        header: () => <span className="block text-right">Total Tasks</span>,
        meta: { numeric: true },
        cell: ({ row }) => <TaskMagCell value={row.original.total_task} max={maxHierTasks} />,
      },
      {
        accessorKey: "avg_per_agent",
        header: () => <span className="block text-right">Avg / Agent</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => <span className="font-mono-num">{Number(getValue() || 0).toFixed(2)}</span>,
      }
    );

    periods.forEach((p) => {
      cols.push({
        id: `p_${p.period_key}`,
        accessorFn: (row) => row.periods?.[p.period_key]?.total_task ?? 0,
        header: () => <span className="block text-right font-mono-num">{p.short_label}</span>,
        meta: { numeric: true },
        cell: ({ row }) => {
          const cell = row.original.periods?.[p.period_key];
          if (!cell || cell.total_task === 0) return <span className="text-[var(--ink-faint)]">0</span>;
          return (
            <span
              className="font-mono-num font-semibold text-[var(--ink-primary)]"
              title={`Fwd: ${cell.forward_task} · Rev: ${cell.reverse_task}`}
            >
              {fmtInt(cell.total_task)}
            </span>
          );
        },
      });
    });

    return cols;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, periods, maxHierTasks, searchParams]);

  const agentColumns = useMemo<ColumnDef<AgentEntityRow, unknown>[]>(() => {
    const openAgent = (a: AgentEntityRow) =>
      openAgentDrawer({
        casper_fhr_id: a.casper_fhr_id,
        agent_name: a.agent_name,
        dc: a.dc,
      });

    const cols: ColumnDef<AgentEntityRow, unknown>[] = [
      {
        accessorKey: "agent_name",
        header: "Agent Name",
        cell: ({ row }) => (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openAgent(row.original);
            }}
            className="text-left group cursor-pointer"
            title="Open Agent Profile (EI, Category 3 breakdown & Tracking Numbers)"
          >
            <div className="font-bold text-[var(--accent)] group-hover:underline">
              {row.original.agent_name}
            </div>
            <div className="font-mono-num text-[10px] text-[var(--ink-faint)]">
              ID: {row.original.casper_fhr_id}
            </div>
          </button>
        ),
      },
      {
        accessorKey: "dc",
        header: "Dexter",
        cell: ({ row }) => (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openHubDrawer(row.original.dc);
            }}
            className="font-mono-num font-semibold text-[var(--ink-primary)] hover:text-[var(--accent)] hover:underline cursor-pointer"
          >
            {row.original.dc}
          </button>
        ),
      },
      {
        accessorKey: "source_dc",
        header: "Source DC",
        cell: ({ row }) => (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setFilter("source_dc", row.original.source_dc);
            }}
            className="font-mono-num text-[var(--ink-secondary)] hover:text-[var(--accent)] hover:underline cursor-pointer"
          >
            {row.original.source_dc}
          </button>
        ),
      },
      { accessorKey: "al", header: "AL" },
      { accessorKey: "cl", header: "CL" },
      { accessorKey: "region", header: "Region" },
      {
        accessorKey: "active_days",
        header: () => <span className="block text-right">Days</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => fmtInt(getValue() as number),
      },
      {
        accessorKey: "forward_task",
        header: () => <span className="block text-right">Fwd</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => fmtInt(getValue() as number),
      },
      {
        accessorKey: "reverse_task",
        header: () => <span className="block text-right">Rev</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => fmtInt(getValue() as number),
      },
      {
        accessorKey: "total_task",
        header: () => <span className="block text-right">Total</span>,
        meta: { numeric: true },
        cell: ({ row }) => <TaskMagCell value={row.original.total_task} max={maxAgentTasks} />,
      },
    ];

    periods.forEach((p) => {
      cols.push({
        id: `ap_${p.period_key}`,
        accessorFn: (row) => row.periods?.[p.period_key]?.total_task ?? 0,
        header: () => <span className="block text-right font-mono-num">{p.short_label}</span>,
        meta: { numeric: true },
        cell: ({ row }) => {
          const cell = row.original.periods?.[p.period_key];
          if (!cell || cell.total_task === 0) return <span className="text-[var(--ink-faint)]">0</span>;
          return (
            <span
              className="font-mono-num font-semibold text-[var(--ink-primary)]"
              title={`Fwd: ${cell.forward_task} · Rev: ${cell.reverse_task}`}
            >
              {fmtInt(cell.total_task)}
            </span>
          );
        },
      });
    });

    return cols;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periods, maxAgentTasks]);

  return (
    <div className="space-y-4">
      {/* Control Toolbar + Route Switcher */}
      <div className="flex flex-col gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5 shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wider text-[var(--ink-faint)] mr-1">
              <Layers className="h-3.5 w-3.5" /> View
            </span>
            <div className="inline-flex flex-wrap rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5">
              {HIER_ROUTES.map((t) => (
                <Link
                  key={t.id}
                  href={buildScopedHref(t.href)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    level === t.id
                      ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {t.label}
                </Link>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5">
              {(
                [
                  { id: "daily", label: "Daily" },
                  { id: "weekly", label: "Weekly (Sun–Sat)" },
                ] as const
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGranularity(g.id)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                    granularity === g.id
                      ? "bg-[var(--accent)] text-white shadow-xs"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setLocalQuery(draftQuery.trim());
              }}
              className="relative"
            >
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-[var(--ink-faint)]" />
              <input
                type="text"
                value={draftQuery}
                onChange={(e) => {
                  setDraftQuery(e.target.value);
                  if (!e.target.value) setLocalQuery("");
                }}
                placeholder="Agent / Casper ID / DC..."
                className="h-7 w-44 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] pl-6.5 pr-6 text-[11px] text-[var(--ink-primary)] outline-none focus:border-[var(--accent)]"
              />
              {draftQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setDraftQuery("");
                    setLocalQuery("");
                  }}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[var(--ink-faint)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </form>

            <button
              type="button"
              onClick={() => exportActiveXlsx("agents", { dimension: granularity })}
              disabled={exportingXlsx}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--accent)] hover:opacity-90 disabled:opacity-50 cursor-pointer"
              title="Download Pan-India + Hierarchy + Agent + Date×Cat3 XLSX"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              {exportingXlsx ? "Exporting..." : "Export Agents XLSX"}
            </button>
          </div>
        </div>

        {/* Interactive Scope Breadcrumb */}
        <div className="flex flex-wrap items-center gap-1 text-[11px] text-[var(--ink-muted)] border-t border-[var(--border-hairline)] pt-2">
          <button
            type="button"
            onClick={() => {
              clearFilter("region");
              clearFilter("cl");
              clearFilter("al");
              clearFilter("source_dc");
              clearFilter("dexter");
              router.push(buildScopedHref("/agents/region", {
                region: null,
                cl: null,
                al: null,
                source_dc: null,
                dexter: null,
              }));
            }}
            className={`font-semibold hover:text-[var(--accent)] cursor-pointer ${
              !filters.region && !filters.cl && !filters.al && !filters.source_dc && !filters.dexter
                ? "text-[var(--accent)] font-bold"
                : ""
            }`}
          >
            Pan India
          </button>
          {filters.region && (
            <>
              <ChevronRight className="h-3 w-3 opacity-50" />
              <Link
                href={buildScopedHref("/agents/cl", {
                  cl: null,
                  al: null,
                  source_dc: null,
                  dexter: null,
                })}
                className="font-semibold text-[var(--ink-primary)] hover:text-[var(--accent)]"
              >
                Region: {filters.region}
              </Link>
            </>
          )}
          {filters.cl && (
            <>
              <ChevronRight className="h-3 w-3 opacity-50" />
              <Link
                href={buildScopedHref("/agents/al", {
                  al: null,
                  source_dc: null,
                  dexter: null,
                })}
                className="font-semibold text-[var(--ink-primary)] hover:text-[var(--accent)]"
              >
                CL: {filters.cl}
              </Link>
            </>
          )}
          {filters.al && (
            <>
              <ChevronRight className="h-3 w-3 opacity-50" />
              <Link
                href={buildScopedHref("/agents/source-dc", {
                  source_dc: null,
                  dexter: null,
                })}
                className="font-semibold text-[var(--ink-primary)] hover:text-[var(--accent)]"
              >
                AL: {filters.al}
              </Link>
            </>
          )}
          {filters.source_dc && (
            <>
              <ChevronRight className="h-3 w-3 opacity-50" />
              <Link
                href={buildScopedHref("/agents/dexter", { dexter: null })}
                className="font-semibold text-[var(--ink-primary)] hover:text-[var(--accent)]"
              >
                Source DC: {filters.source_dc}
              </Link>
            </>
          )}
          {filters.dexter && (
            <>
              <ChevronRight className="h-3 w-3 opacity-50" />
              <span className="font-bold text-[var(--accent)]">Dexter: {filters.dexter}</span>
            </>
          )}
          {summary && (
            <span className="ml-auto font-mono-num text-[10.5px] text-[var(--ink-faint)]">
              Window: {summary.start_date || startDate} → {summary.end_date || endDate} ({summary.dates_count}d)
            </span>
          )}
        </div>
      </div>

      {/* Agent KPI Strip */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-3 shadow-[var(--shadow-card)]">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--ink-faint)]">Matched Agents</div>
          <div className="mt-1 flex items-center gap-1.5 font-mono-num text-xl font-extrabold text-[var(--ink-primary)]">
            <UserCheck className="h-4 w-4 text-[var(--accent)]" />
            {fmtInt(summary?.total_agents || 0)}
          </div>
          <div className="text-[10px] text-[var(--ink-muted)]">
            {fmtInt(summary?.unique_source_dcs || 0)} DCs · {fmtInt(summary?.unique_dexters || 0)} Dexters
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-3 shadow-[var(--shadow-card)]">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--ink-faint)]">Agent Tasks</div>
          <div className="mt-1 font-mono-num text-xl font-extrabold text-[var(--ink-primary)]">
            {fmtInt(summary?.total_tasks || 0)}
          </div>
          <div className="text-[10px] text-[var(--ink-muted)]">Forward + Reverse</div>
        </div>
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-3 shadow-[var(--shadow-card)]">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--ink-faint)]">Forward Tasks</div>
          <div className="mt-1 font-mono-num text-xl font-extrabold text-[var(--accent)]">
            {fmtInt(summary?.total_forward_task || 0)}
          </div>
          <div className="text-[10px] text-[var(--ink-muted)]">
            {summary?.total_tasks ? `${(((summary.total_forward_task || 0) / summary.total_tasks) * 100).toFixed(1)}%` : "0%"} share
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-3 shadow-[var(--shadow-card)]">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--ink-faint)]">Reverse Tasks</div>
          <div className="mt-1 font-mono-num text-xl font-extrabold text-[var(--teal)]">
            {fmtInt(summary?.total_reverse_task || 0)}
          </div>
          <div className="text-[10px] text-[var(--ink-muted)]">
            {summary?.total_tasks ? `${(((summary.total_reverse_task || 0) / summary.total_tasks) * 100).toFixed(1)}%` : "0%"} share
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-3 shadow-[var(--shadow-card)]">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--ink-faint)]">Avg / Agent</div>
          <div className="mt-1 font-mono-num text-xl font-extrabold text-[var(--ink-primary)]">
            {(summary?.avg_tasks_per_agent || 0).toFixed(2)}
          </div>
          <div className="text-[10px] text-[var(--ink-muted)]">Tasks per matched agent</div>
        </div>
      </div>

      {/* Hierarchical Rollup Table (Region / CL / AL / Source DC / Dexter pages) */}
      {level !== "agents" && (
        <div className="relative overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]">
          <LoadingOverlay active={isLoading || isFetching} message="Aggregating agent hierarchy..." />
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-2.5">
            <div>
              <h3 className="text-[13.5px] font-bold text-[var(--ink-primary)]">
                Agent Breakdown · {HIER_ROUTES.find((t) => t.id === level)?.label || "Pan India"} ({granularity === "weekly" ? "Weekly" : "Daily"})
              </h3>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Click any row name to drill down to the next view
              </p>
            </div>
            <span className="font-mono-num text-[11px] text-[var(--ink-faint)]">
              {fmtInt(activeHierRows.length)} groups
            </span>
          </div>
          {error ? (
            <div className="p-4 text-xs text-[var(--rose)]">
              {(error as Error).message || "Failed loading agent analytics"}
            </div>
          ) : (
            <ErrorBoundary name="Agent Hierarchy Table">
              <DataTable
                data={activeHierRows}
                columns={hierColumns}
                initialSorting={[{ id: "total_task", desc: true }]}
                defaultPageSize={25}
                stickyFirstCol
                maxHeightClass="max-h-[400px]"
              />
            </ErrorBoundary>
          )}
        </div>
      )}

      {/* Agent Leaderboard (Click any Agent to open full Agent Profile Drawer / Page) */}
      <div className="relative overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]">
        <LoadingOverlay active={isLoading || isFetching} message="Loading agents..." />
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[var(--accent)]" />
            <div>
              <h3 className="text-[13.5px] font-bold text-[var(--ink-primary)]">
                Agents ({fmtInt(agents.length)} matched)
              </h3>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Click any Agent Name to open their complete profile (EI, Category 3 breakdown &amp; tracking numbers)
              </p>
            </div>
          </div>
        </div>
        <ErrorBoundary name="Agent Leaderboard">
          <DataTable
            data={agents}
            columns={agentColumns}
            initialSorting={[{ id: "total_task", desc: true }]}
            defaultPageSize={25}
            stickyFirstCol
            maxHeightClass="max-h-[540px]"
          />
        </ErrorBoundary>
      </div>
    </div>
  );
}
