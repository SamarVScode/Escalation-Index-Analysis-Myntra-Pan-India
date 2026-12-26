"use client";

import React, { useMemo } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import type { RawTicketRow } from "@/lib/contracts/escalation";
import { fmtMrp } from "@/lib/aggregation/math";
import { DataTable } from "@/components/data-table/DataTable";
import { CopyButton, LegBadge } from "@/components/ui/Badges";
import { agentProfileHref } from "@/components/tables/TopAgentsTable";
import { AppLink } from "@/components/layout/PreserveQueryLink";

export function RawTicketsTable({
  rows,
  emptyText = "No tickets found for this range.",
  maxHeightClass = "max-h-[420px]",
}: {
  rows: RawTicketRow[];
  emptyText?: string;
  maxHeightClass?: string;
}) {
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
        accessorKey: "item_mrp_value",
        header: () => <span className="block text-right">MRP</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => fmtMrp(getValue() as number),
      },
      {
        accessorKey: "source_dc",
        header: "Source DC",
        cell: ({ getValue }) => <span className="text-[12px]">{String(getValue() || "—")}</span>,
      },
      {
        accessorKey: "dexter",
        header: "Dexter",
        cell: ({ getValue }) => <span className="text-[12px]">{String(getValue() || "—")}</span>,
      },
    ],
    []
  );

  return (
    <DataTable
      data={rows}
      columns={columns}
      defaultPageSize={15}
      stickyFirstCol
      maxHeightClass={maxHeightClass}
      emptyText={emptyText}
    />
  );
}
