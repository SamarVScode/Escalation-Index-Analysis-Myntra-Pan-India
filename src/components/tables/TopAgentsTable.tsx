"use client";

import React, { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { AppLink } from "@/components/layout/PreserveQueryLink";
import { DataTable } from "@/components/data-table/DataTable";
import { buildPeriodEiColumnGroups, buildTrailingTaskColumns } from "@/components/tables/periodEiColumns";
import type { PeriodEiEntity, TopAgentRow } from "@/lib/contracts/escalation";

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

export function TopAgentsTable({
  agents,
  showDexter = false,
  showSourceDc = false,
  periodByAgent,
  periodsMeta,
  defaultPageSize = 15,
  loading = false,
  fetching = false,
}: {
  agents: TopAgentRow[];
  showDexter?: boolean;
  showSourceDc?: boolean;
  periodByAgent?: Record<string, PeriodEiEntity>;
  periodsMeta?: Record<string, { start: string; end: string }>;
  defaultPageSize?: number;
  loading?: boolean;
  fetching?: boolean;
}) {
  const columns = useMemo<ColumnDef<TopAgentRow, unknown>[]>(() => {
    const cols: ColumnDef<TopAgentRow, unknown>[] = [
      {
        accessorKey: "agent_name",
        header: "Agent",
        cell: ({ row }) => (
          <AppLink
            href={agentProfileHref(row.original)}
            className="font-semibold text-[var(--accent)] hover:underline"
          >
            {row.original.agent_name}
          </AppLink>
        ),
      },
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

    if (periodByAgent) {
      cols.push(
        ...buildPeriodEiColumnGroups<TopAgentRow>(
          (r) => {
            const cid = String(r.casper_fhr_id || "NA");
            const nm = String(r.agent_name || "");
            const dx = String(r.dexter || "");
            return periodByAgent[`${cid}||${nm}||${dx}`] || periodByAgent[`${cid}||${nm}`];
          },
          periodsMeta
        )
      );
    } else {
      cols.push(
        {
          id: "imd_count",
          header: () => <span className="block text-right" title="Incorrectly Marked Delivered">IMD</span>,
          accessorFn: (r) => Number(r.imd_count || 0),
          meta: numMeta,
          cell: ({ getValue }) => <span className="font-mono-num text-[11px] font-bold">{Number(getValue() || 0)}</span>,
        },
        {
          id: "pndwh_count",
          header: () => <span className="block text-right" title="Picked Up Not Delivered To WH">PNDWH</span>,
          accessorFn: (r) => Number(r.pndwh_count || 0),
          meta: numMeta,
          cell: ({ getValue }) => <span className="font-mono-num text-[11px] font-bold">{Number(getValue() || 0)}</span>,
        }
      );
    }

    cols.push(
      buildTrailingTaskColumns<TopAgentRow>((r) => ({
        fwd: Number(r.forward_task) || 0,
        rev: Number(r.reverse_task) || 0,
        total: Number(r.total_task) || 0,
        ofd: Number(r.ofd) || 0,
        ofp: Number(r.ofp) || 0,
      })),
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
            <span className="block max-w-[230px] truncate text-[12px] text-[var(--ink-secondary)]" title={val}>
              {val || "—"}
            </span>
          );
        },
      }
    );

    return cols;
  }, [showDexter, showSourceDc, periodByAgent, periodsMeta]);

  return (
    <DataTable
      data={agents}
      columns={columns}
      initialSorting={[{ id: "total_tasks", desc: true }]}
      defaultPageSize={defaultPageSize}
      stickyFirstCol
      searchable
      searchPlaceholder="Search agent, Casper ID, hub, Cat 3..."
      maxHeightClass="max-h-[480px]"
      loading={loading}
      fetching={fetching}
      emptyText="No attributed agent tasks in this range. Agent attribution is mapped directly from the Raw sheet's FWD/REV agent columns."
    />
  );
}
