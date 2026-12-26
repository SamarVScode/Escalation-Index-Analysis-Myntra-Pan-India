"use client";

import React, { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import type { RawTicketRow } from "@/lib/contracts/escalation";
import { DataTable } from "@/components/data-table/DataTable";
import { CopyButton, LegBadge } from "@/components/ui/Badges";
import { agentProfileHref } from "@/components/tables/TopAgentsTable";
import { AppLink } from "@/components/layout/PreserveQueryLink";
import { fmtInt } from "@/lib/aggregation/math";

type LegFilter = "ALL" | "FORWARD" | "REVERSE" | "DELAYED_DELIVERY";

function normalizeLeg(raw?: string | null): LegFilter {
  const u = String(raw || "").trim().toUpperCase();
  if (u === "DELAYED_DELIVERY" || u === "DELAYED DELIVERY") return "DELAYED_DELIVERY";
  if (u === "REVERSE" || u === "REV") return "REVERSE";
  return "FORWARD";
}

export function RawTicketsTable({
  rows,
  emptyText = "No tickets found for this range.",
  maxHeightClass = "max-h-[460px]",
  defaultPageSize = 15,
  loading = false,
  fetching = false,
}: {
  rows: RawTicketRow[];
  emptyText?: string;
  maxHeightClass?: string;
  defaultPageSize?: number;
  loading?: boolean;
  fetching?: boolean;
}) {
  const [legFilter, setLegFilter] = useState<LegFilter>("ALL");

  const legCounts = useMemo(() => {
    const counts = { ALL: rows.length, FORWARD: 0, REVERSE: 0, DELAYED_DELIVERY: 0 };
    for (const r of rows) {
      const l = normalizeLeg(r.leg_flag);
      counts[l] += 1;
    }
    return counts;
  }, [rows]);

  const filteredRows = useMemo(() => {
    if (legFilter === "ALL") return rows;
    return rows.filter((r) => normalizeLeg(r.leg_flag) === legFilter);
  }, [rows, legFilter]);

  const columns = useMemo<ColumnDef<RawTicketRow, unknown>[]>(
    () => [
      {
        accessorKey: "report_date",
        header: "Date",
        cell: ({ getValue }) => <span className="font-mono-num text-[12px]">{String(getValue() || "—")}</span>,
      },
      {
        id: "tracking",
        header: "Tracking / AWB",
        accessorFn: (r) => r.final_tracking_no || r.fwd_tracking_no || r.rev_tracking_no || "",
        cell: ({ row }) => {
          const awb = row.original.final_tracking_no || row.original.fwd_tracking_no || row.original.rev_tracking_no || "";
          return (
            <span className="inline-flex items-center gap-1 font-mono-num text-[12px] font-semibold">
              {awb || "—"}
              {awb && <CopyButton text={awb} />}
            </span>
          );
        },
      },
      {
        accessorKey: "leg_flag",
        header: "Leg",
        cell: ({ getValue }) => <LegBadge leg={String(getValue() || "")} />,
      },
      {
        accessorKey: "category_3",
        header: "Category 3",
        cell: ({ getValue }) => (
          <span className="block max-w-[240px] truncate" title={String(getValue() || "")}>
            {String(getValue() || "—")}
          </span>
        ),
      },
      {
        id: "agent_name",
        header: "Agent",
        accessorFn: (r) => r.agent_name || "",
        cell: ({ row }) => {
          const ag = String(row.original.agent_name || "").trim();
          if (!ag || ag.toUpperCase() === "NA") return <span className="text-[var(--ink-faint)]">NA</span>;
          return (
            <AppLink
              href={agentProfileHref({
                casper_fhr_id: row.original.casper_fhr_id,
                agent_name: ag,
                dexter: row.original.dexter,
                source_dc: row.original.source_dc,
              })}
              className="font-semibold text-[var(--accent)] hover:underline"
            >
              {ag}
            </AppLink>
          );
        },
      },
      {
        id: "casper_fhr_id",
        header: "Agent ID",
        accessorFn: (r) => r.casper_fhr_id || "",
        cell: ({ getValue }) => {
          const id = String(getValue() || "").trim();
          if (!id || id.toUpperCase() === "NA") return <span className="text-[var(--ink-faint)]">—</span>;
          return <span className="font-mono-num text-[12px] text-[var(--ink-secondary)]">{id}</span>;
        },
      },
      {
        accessorKey: "status_status",
        header: "Status",
        cell: ({ getValue }) => <span className="text-[12px]">{String(getValue() || "—")}</span>,
      },
      {
        accessorKey: "source_dc",
        header: "Source DC",
        cell: ({ getValue }) => {
          const dc = String(getValue() || "").trim();
          return dc ? (
            <AppLink
              href={`/source-dc/${encodeURIComponent(dc)}`}
              className="text-[12px] hover:text-[var(--accent)] hover:underline"
            >
              {dc}
            </AppLink>
          ) : (
            <span className="text-[var(--ink-faint)]">—</span>
          );
        },
      },
      {
        accessorKey: "dexter",
        header: "Dexter",
        cell: ({ getValue }) => {
          const dx = String(getValue() || "").trim();
          return dx ? (
            <AppLink
              href={`/dexters/${encodeURIComponent(dx)}`}
              className="text-[12px] hover:text-[var(--accent)] hover:underline"
            >
              {dx}
            </AppLink>
          ) : (
            <span className="text-[var(--ink-faint)]">—</span>
          );
        },
      },
    ],
    []
  );

  const legTabs: { id: LegFilter; label: string; count: number }[] = [
    { id: "ALL", label: "All", count: legCounts.ALL },
    { id: "FORWARD", label: "Forward", count: legCounts.FORWARD },
    { id: "REVERSE", label: "Reverse", count: legCounts.REVERSE },
    { id: "DELAYED_DELIVERY", label: "Delayed", count: legCounts.DELAYED_DELIVERY },
  ];

  return (
    <DataTable
      data={filteredRows}
      columns={columns}
      defaultPageSize={defaultPageSize}
      stickyFirstCol
      searchable
      searchPlaceholder="Search AWB, agent, ID, Cat 3..."
      maxHeightClass={maxHeightClass}
      loading={loading}
      fetching={fetching}
      emptyText={emptyText}
      toolbarExtra={
        <div className="inline-flex flex-wrap items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 text-[11px] font-semibold">
          {legTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setLegFilter(t.id)}
              className={`inline-flex cursor-pointer items-center gap-1 rounded px-2 py-1 transition-colors ${
                legFilter === t.id
                  ? t.id === "REVERSE"
                    ? "bg-[#f0fdfa] text-[#0F766E] dark:bg-[#0f766e]/25 dark:text-[#5EEAD4]"
                    : t.id === "DELAYED_DELIVERY"
                    ? "bg-[var(--amber-soft)] text-[var(--amber)]"
                    : "bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              }`}
            >
              <span>{t.label}</span>
              <span className="font-mono-num text-[10px] opacity-80">{fmtInt(t.count)}</span>
            </button>
          ))}
        </div>
      }
    />
  );
}
