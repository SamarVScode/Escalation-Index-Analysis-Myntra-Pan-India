"use client";

import React, { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { ChevronRight, FileSpreadsheet, Layers, Search, UserCheck, Users, X } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useAgentAnalytics } from "@/lib/api/hooks";
import type {
  AgentCat3Summary,
  AgentEntityRow,
  AgentHierarchyNode,
} from "@/lib/contracts/escalation";
import { fmtInt } from "@/lib/aggregation/math";
import { CHART_PALETTE, GroupedBarChart, HorizontalBarChart } from "@/components/charts/Charts";
import { DataTable } from "@/components/data-table/DataTable";
import { LegBadge, LoadingOverlay, TaskMagCell } from "@/components/ui/Badges";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";

type HierLevel = "pan_india" | "region" | "cl" | "al" | "source_dc" | "dexter" | "agents";

const HIER_TABS: { id: HierLevel; label: string }[] = [
  { id: "pan_india", label: "Pan India" },
  { id: "region", label: "Region" },
  { id: "cl", label: "CL" },
  { id: "al", label: "AL" },
  { id: "source_dc", label: "Source DC" },
  { id: "dexter", label: "Dexter" },
  { id: "agents", label: "All Agents" },
];

export function AgentsView() {
  const {
    startDate,
    endDate,
    filters,
    globalQuery,
    setFilter,
    clearFilter,
    openHubDrawer,
    exportActiveXlsx,
    exportingXlsx,
  } = useWorkspace();

  const [granularity, setGranularity] = useState<"daily" | "weekly">("daily");
  const [level, setLevel] = useState<HierLevel>("region");
  const [draftQuery, setDraftQuery] = useState("");
  const [localQuery, setLocalQuery] = useState("");
  const [inspectedTitle, setInspectedTitle] = useState<string | null>(null);
  const [inspectedCats, setInspectedCats] = useState<Record<string, number>>({});
  const [inspectedPeriods, setInspectedPeriods] = useState<Record<string, { forward_task: number; reverse_task: number; total_task: number }>>({});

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
  const cats = useMemo(() => data?.by_category_3 || [], [data?.by_category_3]);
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

  const openInspector = (
    title: string,
    catCounts: Record<string, number>,
    pMap: Record<string, { forward_task: number; reverse_task: number; total_task: number }>
  ) => {
    setInspectedTitle(title);
    setInspectedCats(catCounts || {});
    setInspectedPeriods(pMap || {});
  };

  const handleDrillNode = (node: AgentHierarchyNode) => {
    if (level === "pan_india") {
      setLevel("region");
    } else if (level === "region" && node.region) {
      setFilter("region", node.region);
      setLevel("cl");
    } else if (level === "cl" && node.cl) {
      setFilter("cl", node.cl);
      setLevel("al");
    } else if (level === "al" && node.al) {
      setFilter("al", node.al);
      setLevel("source_dc");
    } else if (level === "source_dc" && node.source_dc) {
      setFilter("source_dc", node.source_dc);
      setLevel("dexter");
    } else if (level === "dexter" && node.dexter) {
      setFilter("dexter", node.dexter);
      setLevel("agents");
    }
  };

  const hierColumns = useMemo<ColumnDef<AgentHierarchyNode, unknown>[]>(() => {
    const labelMap: Record<HierLevel, string> = {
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
                title={level === "dexter" ? "Filter Dexter & show Agents" : "Click to drill down"}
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
      },
      {
        accessorKey: "top_category_3",
        header: "Top Category 3",
        cell: ({ row }) => {
          const cat = row.original.top_category_3;
          const cnt = row.original.top_category_count;
          if (!cat) return <span className="text-[var(--ink-faint)]">—</span>;
          return (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openInspector(
                  `${getName(row.original)} — Category 3 & ${granularity === "weekly" ? "Weekly" : "Daily"} Split`,
                  row.original.cat3_counts || {},
                  row.original.periods || {}
                );
              }}
              className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10.5px] hover:border-[var(--accent)] cursor-pointer text-left max-w-[240px]"
              title="Click to inspect all Category 3 counts"
            >
              <span className="truncate font-medium text-[var(--ink-primary)]">{cat}</span>
              <span className="font-mono-num font-bold text-[var(--accent)]">({cnt})</span>
            </button>
          );
        },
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
  }, [level, periods, maxHierTasks, granularity]);

  const agentColumns = useMemo<ColumnDef<AgentEntityRow, unknown>[]>(() => {
    const cols: ColumnDef<AgentEntityRow, unknown>[] = [
      {
        accessorKey: "agent_name",
        header: "Agent Name",
        cell: ({ row }) => (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openInspector(
                `${row.original.agent_name} (${row.original.casper_fhr_id}) · ${row.original.dc}`,
                row.original.cat3_counts || {},
                row.original.periods || {}
              );
            }}
            className="text-left group cursor-pointer"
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
      {
        accessorKey: "top_category_3",
        header: "Cat 3 Mix",
        cell: ({ row }) => {
          const entries = Object.entries(row.original.cat3_counts || {});
          if (!entries.length) return <span className="text-[var(--ink-faint)]">—</span>;
          const [topName, topCnt] = entries[0];
          const extraCount = entries.length - 1;
          return (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openInspector(
                  `${row.original.agent_name} (${row.original.casper_fhr_id}) · ${row.original.dc}`,
                  row.original.cat3_counts || {},
                  row.original.periods || {}
                );
              }}
              className="inline-flex items-center gap-1 rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10.5px] hover:border-[var(--accent)] cursor-pointer text-left max-w-[250px]"
              title={entries.map(([k, v]) => `${k}: ${v}`).join("\n")}
            >
              <span className="truncate font-medium text-[var(--ink-primary)]">{topName}</span>
              <span className="font-mono-num font-bold text-[var(--accent)]">({topCnt})</span>
              {extraCount > 0 && (
                <span className="rounded bg-[var(--bg-surface)] px-1 text-[9.5px] font-bold text-[var(--ink-muted)]">
                  +{extraCount}
                </span>
              )}
            </button>
          );
        },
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

  const cat3Columns = useMemo<ColumnDef<AgentCat3Summary, unknown>[]>(
    () => [
      {
        accessorKey: "category_3",
        header: "Category 3",
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() =>
              setFilter(
                "category_3",
                filters.category_3 === row.original.category_3 ? "" : row.original.category_3
              )
            }
            className="font-semibold text-[var(--accent)] hover:underline cursor-pointer text-left"
          >
            {row.original.category_3}
          </button>
        ),
      },
      {
        accessorKey: "leg",
        header: "Leg",
        cell: ({ getValue }) => <LegBadge leg={getValue() as string} />,
      },
      {
        accessorKey: "task_count",
        header: () => <span className="block text-right">Tasks</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => <span className="font-mono-num font-bold">{fmtInt(getValue() as number)}</span>,
      },
      {
        accessorKey: "share_pct",
        header: () => <span className="block text-right">Share</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => <span className="font-mono-num">{Number(getValue() || 0).toFixed(1)}%</span>,
      },
      {
        accessorKey: "agent_count",
        header: () => <span className="block text-right">Agents</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => fmtInt(getValue() as number),
      },
      {
        accessorKey: "dexter_count",
        header: () => <span className="block text-right">Dexters</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => fmtInt(getValue() as number),
      },
    ],
    [filters.category_3, setFilter]
  );

  const topCat = cats[0];

  return (
    <div className="space-y-4">
      {/* Control Toolbar + Hierarchy Breadcrumb */}
      <div className="flex flex-col gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2.5 shadow-[var(--shadow-card)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Hierarchy View Tabs */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[10.5px] font-bold uppercase tracking-wider text-[var(--ink-faint)] mr-1">
              <Layers className="h-3.5 w-3.5" /> Hierarchy
            </span>
            <div className="inline-flex flex-wrap rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5">
              {HIER_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setLevel(t.id)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-colors ${
                    level === t.id
                      ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Granularity (Daily / Weekly) + Search + Export */}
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
              setLevel("region");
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
              <button
                type="button"
                onClick={() => {
                  clearFilter("cl");
                  clearFilter("al");
                  clearFilter("source_dc");
                  clearFilter("dexter");
                  setLevel("cl");
                }}
                className="font-semibold text-[var(--ink-primary)] hover:text-[var(--accent)] cursor-pointer"
              >
                Region: {filters.region}
              </button>
            </>
          )}
          {filters.cl && (
            <>
              <ChevronRight className="h-3 w-3 opacity-50" />
              <button
                type="button"
                onClick={() => {
                  clearFilter("al");
                  clearFilter("source_dc");
                  clearFilter("dexter");
                  setLevel("al");
                }}
                className="font-semibold text-[var(--ink-primary)] hover:text-[var(--accent)] cursor-pointer"
              >
                CL: {filters.cl}
              </button>
            </>
          )}
          {filters.al && (
            <>
              <ChevronRight className="h-3 w-3 opacity-50" />
              <button
                type="button"
                onClick={() => {
                  clearFilter("source_dc");
                  clearFilter("dexter");
                  setLevel("source_dc");
                }}
                className="font-semibold text-[var(--ink-primary)] hover:text-[var(--accent)] cursor-pointer"
              >
                AL: {filters.al}
              </button>
            </>
          )}
          {filters.source_dc && (
            <>
              <ChevronRight className="h-3 w-3 opacity-50" />
              <button
                type="button"
                onClick={() => {
                  clearFilter("dexter");
                  setLevel("dexter");
                }}
                className="font-semibold text-[var(--ink-primary)] hover:text-[var(--accent)] cursor-pointer"
              >
                Source DC: {filters.source_dc}
              </button>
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
              Window: {summary.start_date || startDate} → {summary.end_date || endDate} ({summary.dates_count}d) · Only Forward &amp; Reverse matched
            </span>
          )}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-3 shadow-[var(--shadow-card)]">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--ink-faint)]">Matched Agents</div>
          <div className="mt-1 flex items-center gap-1.5 font-mono-num text-xl font-extrabold text-[var(--ink-primary)]">
            <UserCheck className="h-4 w-4 text-[var(--accent)]" />
            {fmtInt(summary?.total_agents || 0)}
          </div>
          <div className="text-[10px] text-[var(--ink-muted)]">
            {fmtInt(summary?.unique_source_dcs || 0)} Source DCs · {fmtInt(summary?.unique_dexters || 0)} Dexters
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-3 shadow-[var(--shadow-card)]">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--ink-faint)]">Agent Tasks</div>
          <div className="mt-1 font-mono-num text-xl font-extrabold text-[var(--ink-primary)]">
            {fmtInt(summary?.total_tasks || 0)}
          </div>
          <div className="text-[10px] text-[var(--ink-muted)]">Fwd + Rev (Delayed excluded)</div>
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
          <div className="text-[10px] text-[var(--ink-muted)]">Tasks per escalated agent</div>
        </div>
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-3 shadow-[var(--shadow-card)]">
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--ink-faint)]">Top Category 3</div>
          <div className="mt-1 truncate text-[12px] font-extrabold text-[var(--ink-primary)]" title={topCat?.category_3 || "—"}>
            {topCat?.category_3 || "—"}
          </div>
          <div className="font-mono-num text-[10px] text-[var(--ink-muted)]">
            {topCat ? `${fmtInt(topCat.task_count)} tasks (${topCat.share_pct}%)` : "No matches"}
          </div>
        </div>
      </div>

      {/* Charts Row: Daily/Weekly Trend + Category 3 Pareto */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="relative rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)] lg:col-span-6">
          <LoadingOverlay active={isLoading || isFetching} message="Loading agent trend..." />
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h2 className="text-[13.5px] font-bold text-[var(--ink-primary)]">
                {granularity === "weekly" ? "Weekly (Sun–Sat)" : "Daily"} Agent Escalation Trend
              </h2>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Forward vs Reverse tasks across {periods.length} {granularity === "weekly" ? "weeks" : "days"}
              </p>
            </div>
          </div>
          <ErrorBoundary name="Agent Trend">
            <div className="h-[245px]">
              <GroupedBarChart
                labels={periods.map((p) => p.short_label)}
                series={[
                  { label: "Forward Tasks", data: periods.map((p) => p.forward_task), color: CHART_PALETTE.cobalt },
                  { label: "Reverse Tasks", data: periods.map((p) => p.reverse_task), color: CHART_PALETTE.teal },
                ]}
              />
            </div>
          </ErrorBoundary>
        </div>

        <div className="relative rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 shadow-[var(--shadow-card)] lg:col-span-6">
          <LoadingOverlay active={isLoading || isFetching} message="Loading Category 3 mix..." />
          <div className="mb-2 flex items-center justify-between">
            <div>
              <h2 className="text-[13.5px] font-bold text-[var(--ink-primary)]">Agent Tasks by Category 3</h2>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Click any bar to filter all hierarchy levels &amp; agents by Category 3
              </p>
            </div>
            {filters.category_3 && (
              <button
                type="button"
                onClick={() => clearFilter("category_3")}
                className="inline-flex items-center gap-1 rounded border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-bold text-[var(--accent)] cursor-pointer"
              >
                {filters.category_3} <X className="h-3 w-3" />
              </button>
            )}
          </div>
          <ErrorBoundary name="Agent Cat3 Chart">
            <HorizontalBarChart
              labels={cats.slice(0, 12).map((c) => c.category_3)}
              data={cats.slice(0, 12).map((c) => c.task_count)}
              colors={cats.slice(0, 12).map((c) =>
                c.leg === "REVERSE" ? CHART_PALETTE.teal : CHART_PALETTE.cobalt
              )}
              label="Tasks"
              onBarClick={(lbl) =>
                setFilter("category_3", filters.category_3 === lbl ? "" : lbl)
              }
            />
          </ErrorBoundary>
        </div>
      </div>

      {/* Hierarchical Rollup Table (Pan India / Region / CL / AL / Source DC / Dexter) */}
      {level !== "agents" && (
        <div className="relative overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]">
          <LoadingOverlay active={isLoading || isFetching} message="Aggregating hierarchy..." />
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-2.5">
            <div>
              <h3 className="text-[13.5px] font-bold text-[var(--ink-primary)]">
                Hierarchical Agent Breakdown · {HIER_TABS.find((t) => t.id === level)?.label} ({granularity === "weekly" ? "Weekly" : "Daily"})
              </h3>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Click any row name to drill down, or click its Top Category 3 chip for full Cat-3 &amp; period breakdown
              </p>
            </div>
            <span className="font-mono-num text-[11px] text-[var(--ink-faint)]">
              {fmtInt(activeHierRows.length)} {level === "pan_india" ? "scope" : "groups"}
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
                maxHeightClass="max-h-[380px]"
              />
            </ErrorBoundary>
          )}
        </div>
      )}

      {/* Agent Ledger & Cat-3 Mix Side-by-Side / Stacked */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="relative overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] xl:col-span-8">
          <LoadingOverlay active={isLoading || isFetching} message="Loading agents..." />
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-4 py-2.5">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-[var(--accent)]" />
              <div>
                <h3 className="text-[13.5px] font-bold text-[var(--ink-primary)]">
                  Agent Leaderboard ({fmtInt(agents.length)} matched agents)
                </h3>
                <p className="text-[11px] text-[var(--ink-muted)]">
                  Click any Agent Name or Cat-3 chip to inspect every Category 3 &amp; {granularity} count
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
              maxHeightClass="max-h-[460px]"
            />
          </ErrorBoundary>
        </div>

        <div className="relative overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)] xl:col-span-4">
          <div className="border-b border-[var(--border-hairline)] px-4 py-2.5">
            <h3 className="text-[13.5px] font-bold text-[var(--ink-primary)]">Category 3 Ledger</h3>
            <p className="text-[11px] text-[var(--ink-muted)]">
              All {cats.length} non-delayed categories across current scope
            </p>
          </div>
          <ErrorBoundary name="Agent Cat3 Ledger">
            <DataTable
              data={cats}
              columns={cat3Columns}
              initialSorting={[{ id: "task_count", desc: true }]}
              defaultPageSize={25}
              maxHeightClass="max-h-[460px]"
            />
          </ErrorBoundary>
        </div>
      </div>

      {/* Category 3 & Period Inspector Modal */}
      {inspectedTitle && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
          onClick={() => setInspectedTitle(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-2xl overflow-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
              <div>
                <h3 className="text-sm font-extrabold text-[var(--ink-primary)]">{inspectedTitle}</h3>
                <p className="text-[11px] text-[var(--ink-muted)]">
                  Complete Category 3 distribution and {granularity === "weekly" ? "Sun–Sat weekly" : "daily"} breakdown
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectedTitle(null)}
                className="rounded-lg p-1 text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--ink-faint)]">
                  Category 3 Counts
                </h4>
                <div className="space-y-1.5">
                  {Object.entries(inspectedCats).map(([cat, cnt]) => (
                    <div
                      key={cat}
                      className="flex items-center justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-[11.5px]"
                    >
                      <span className="font-medium text-[var(--ink-primary)] pr-2">{cat}</span>
                      <span className="font-mono-num font-bold text-[var(--accent)]">{fmtInt(cnt)}</span>
                    </div>
                  ))}
                  {Object.keys(inspectedCats).length === 0 && (
                    <div className="text-xs text-[var(--ink-faint)]">No Category 3 entries</div>
                  )}
                </div>
              </div>

              <div>
                <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--ink-faint)]">
                  {granularity === "weekly" ? "Weekly (Sun–Sat)" : "Daily"} Counts
                </h4>
                <div className="space-y-1.5">
                  {periods
                    .filter((p) => (inspectedPeriods[p.period_key]?.total_task || 0) > 0)
                    .map((p) => {
                      const st = inspectedPeriods[p.period_key]!;
                      return (
                        <div
                          key={p.period_key}
                          className="flex items-center justify-between rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2.5 py-1.5 text-[11.5px]"
                        >
                          <span className="font-semibold text-[var(--ink-primary)]">{p.period_label}</span>
                          <span className="font-mono-num text-[11px] text-[var(--ink-secondary)]">
                            Fwd <b className="text-[var(--accent)]">{st.forward_task}</b> · Rev{" "}
                            <b className="text-[var(--teal)]">{st.reverse_task}</b> · Tot{" "}
                            <b className="text-[var(--ink-primary)]">{st.total_task}</b>
                          </span>
                        </div>
                      );
                    })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
