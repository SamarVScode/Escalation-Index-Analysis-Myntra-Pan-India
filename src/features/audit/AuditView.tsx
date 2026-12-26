"use client";

import React, { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useDcMappingAudit, useEscalationBacklog, useRawTicketSearch } from "@/lib/api/hooks";
import type { RawTicketRow } from "@/lib/contracts/escalation";
import { fmtInt, fmtMrp } from "@/lib/aggregation/math";
import { CHART_PALETTE, DonutChart, GroupedBarChart } from "@/components/charts/Charts";
import { DataTable } from "@/components/data-table/DataTable";
import { CopyButton, DataStatusBadge, LegBadge, LoadingOverlay } from "@/components/ui/Badges";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";

export function AuditView({
  initialTab = "tickets",
  lockTab = false,
}: {
  initialTab?: "tickets" | "backlog" | "hygiene";
  lockTab?: boolean;
}) {
  const { startDate, endDate, filters, filteredModel, openHubDrawer, openAgentDrawer } = useWorkspace();

  const [tab, setTab] = useState<"tickets" | "backlog" | "hygiene">(initialTab);
  const [draftSearch, setDraftSearch] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [ticketStatus, setTicketStatus] = useState("");
  const [ctsCohort, setCtsCohort] = useState("");
  const [offset, setOffset] = useState(0);
  const pageSize = 50;

  const tickets = useRawTicketSearch(
    {
      start_date: startDate,
      end_date: endDate,
      region: filters.region || undefined,
      cl: filters.cl || undefined,
      al: filters.al || undefined,
      source_dc: filters.source_dc || undefined,
      dexter: filters.dexter || undefined,
      category_3: filters.category_3 || undefined,
      leg_flag: filters.leg || undefined,
      status_status: ticketStatus || undefined,
      cts_cohort: ctsCohort || undefined,
      q: submittedSearch || undefined,
      limit: pageSize,
      offset,
    },
    tab === "tickets"
  );

  const backlog = useEscalationBacklog(
    {
      start_date: startDate,
      end_date: endDate,
      region: filters.region || undefined,
      cl: filters.cl || undefined,
      al: filters.al || undefined,
      source_dc: filters.source_dc || undefined,
      dexter: filters.dexter || undefined,
    },
    tab === "backlog"
  );

  const mappingAudit = useDcMappingAudit(tab === "hygiene");

  const ticketColumns = useMemo<ColumnDef<RawTicketRow, unknown>[]>(
    () => [
      { accessorKey: "report_date", header: "Date", cell: ({ getValue }) => <span className="font-mono-num text-[11px]">{String(getValue() || "—")}</span> },
      {
        id: "awb",
        header: "Tracking / AWB",
        accessorFn: (r) => r.final_tracking_no || r.fwd_tracking_no || r.rev_tracking_no || "",
        cell: ({ row }) => {
          const awb = row.original.final_tracking_no || row.original.fwd_tracking_no || row.original.rev_tracking_no || "";
          return (
            <div className="inline-flex items-center gap-1 font-mono-num text-[11px] font-semibold">
              <span>{awb || "—"}</span>
              {awb && <CopyButton text={awb} />}
            </div>
          );
        },
      },
      {
        accessorKey: "dexter",
        header: "Dexter Hub",
        cell: ({ getValue }) => {
          const d = String(getValue() || "");
          return d ? (
            <button
              type="button"
              onClick={() => openHubDrawer(d)}
              className="font-bold text-[var(--accent)] hover:underline cursor-pointer"
            >
              {d}
            </button>
          ) : (
            "—"
          );
        },
      },
      { accessorKey: "source_dc", header: "Source DC" },
      { accessorKey: "al", header: "AL" },
      {
        id: "agent_name",
        header: "Agent",
        accessorFn: (r) => r.agent_name || "",
        cell: ({ row }) => {
          const ag = String(row.original.agent_name || "").trim();
          const fhr = String(row.original.casper_fhr_id || "").trim();
          if (!ag || ag.toUpperCase() === "NA") {
            return <span className="text-[var(--ink-faint)]">NA</span>;
          }
          return (
            <button
              type="button"
              onClick={() =>
                openAgentDrawer({
                  casper_fhr_id: fhr && fhr.toUpperCase() !== "NA" ? fhr : undefined,
                  agent_name: ag,
                  dc: row.original.dexter || undefined,
                })
              }
              className="font-semibold text-[var(--accent)] hover:underline cursor-pointer text-left"
              title={fhr ? `Agent ID: ${fhr}` : undefined}
            >
              {ag}
            </button>
          );
        },
      },
      {
        id: "casper_fhr_id",
        header: "Agent ID",
        accessorFn: (r) => r.casper_fhr_id || "",
        cell: ({ getValue }) => {
          const id = String(getValue() || "").trim();
          if (!id || id.toUpperCase() === "NA") {
            return <span className="text-[var(--ink-faint)]">—</span>;
          }
          return <span className="font-mono-num text-[11px] text-[var(--ink-secondary)]">{id}</span>;
        },
      },
      { accessorKey: "leg_flag", header: "Leg", cell: ({ getValue }) => <LegBadge leg={String(getValue() || "")} /> },
      {
        accessorKey: "category_3",
        header: "Category 3",
        cell: ({ getValue }) => (
          <span className="block max-w-[200px] truncate" title={String(getValue() || "")}>
            {String(getValue() || "—")}
          </span>
        ),
      },
      { accessorKey: "status_status", header: "Status" },
      { accessorKey: "cts_cohort", header: "CTS Cohort" },
      {
        accessorKey: "item_mrp_value",
        header: () => <span className="block text-right">MRP</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => fmtMrp(getValue() as number | null),
      },
    ],
    [openHubDrawer, openAgentDrawer]
  );

  const nonOkHubs = useMemo(
    () => (filteredModel?.by_dexter || []).filter((h) => h.data_status !== "OK"),
    [filteredModel?.by_dexter]
  );

  const totalCount = tickets.data?.total_count || 0;

  return (
    <div className="space-y-4">
      {/* Sub-navigation Tabs (hidden on dedicated /tickets, /backlog, /hygiene routes) */}
      {!lockTab && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5">
          <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[12px] font-semibold">
            {[
              { id: "tickets", label: "Ticket Explorer (Raw Audit)" },
              { id: "backlog", label: "Backlog & CTS Risk" },
              { id: "hygiene", label: `Data Hygiene & DC Mapping (${fmtInt(nonOkHubs.length)})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`rounded px-3 py-1 cursor-pointer ${
                  tab === t.id ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs" : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <span className="text-[12px] text-[var(--ink-muted)]">Delayed Delivery counts in Forward</span>
        </div>
      )}

      {/* TAB 1: Ticket Explorer */}
      {tab === "tickets" && (
        <ErrorBoundary name="Ticket Explorer">
          <div className="relative rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-3">
            <LoadingOverlay active={tickets.isLoading || tickets.isFetching} message="Querying ticket records..." />
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setOffset(0);
                  setSubmittedSearch(draftSearch.trim());
                }}
                className="flex flex-wrap items-center gap-2"
              >
                <div className="flex items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[12px]">
                  <Search className="h-3.5 w-3.5 text-[var(--ink-muted)] mr-1.5" />
                  <input
                    type="text"
                    value={draftSearch}
                    onChange={(e) => setDraftSearch(e.target.value)}
                    placeholder="AWB / Agent / ID / Dexter / Cat3..."
                    className="w-[220px] sm:w-[270px] bg-transparent focus:outline-none"
                  />
                  {draftSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setDraftSearch("");
                        setSubmittedSearch("");
                        setOffset(0);
                      }}
                      className="text-[var(--ink-muted)] px-1 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <select
                  value={ticketStatus}
                  onChange={(e) => {
                    setTicketStatus(e.target.value);
                    setOffset(0);
                  }}
                  className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1.5 text-[11.5px] font-semibold"
                >
                  <option value="">All Statuses</option>
                  {["OPEN", "REOPENED", "CLOSED", "RESOLVED"].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>

                <input
                  type="text"
                  value={ctsCohort}
                  onChange={(e) => {
                    setCtsCohort(e.target.value);
                    setOffset(0);
                  }}
                  placeholder="CTS cohort..."
                  className="w-[125px] rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11.5px]"
                />

                <button
                  type="submit"
                  className="rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1.5 text-[11.5px] font-bold text-[var(--accent)] hover:opacity-90 cursor-pointer"
                >
                  Search Tickets
                </button>
              </form>

              <div className="flex items-center gap-2 font-mono-num text-[11px] text-[var(--ink-muted)]">
                <span>
                  Total: <strong className="text-[var(--ink-primary)]">{fmtInt(totalCount)}</strong>
                </span>
                <button
                  type="button"
                  disabled={offset === 0}
                  onClick={() => setOffset((o) => Math.max(0, o - pageSize))}
                  className="inline-flex items-center gap-0.5 rounded border border-[var(--border-hairline)] px-2 py-1 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Prev 50
                </button>
                <button
                  type="button"
                  disabled={offset + pageSize >= totalCount}
                  onClick={() => setOffset((o) => o + pageSize)}
                  className="inline-flex items-center gap-0.5 rounded border border-[var(--border-hairline)] px-2 py-1 disabled:opacity-40 cursor-pointer"
                >
                  Next 50 <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <DataTable
              data={tickets.data?.rows || []}
              columns={ticketColumns}
              defaultPageSize={50}
              stickyFirstCol
              maxHeightClass="max-h-[520px]"
              emptyText="No matching tickets found."
            />
          </div>
        </ErrorBoundary>
      )}

      {/* TAB 2: Backlog & CTS Risk */}
      {tab === "backlog" && (
        <ErrorBoundary name="Backlog & CTS Risk">
          <div className="relative space-y-4">
            <LoadingOverlay active={backlog.isLoading || backlog.isFetching} message="Calculating backlog MRP exposure..." />
            {backlog.data && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden">
                  <div className="border-r border-b sm:border-b-0 border-[var(--border-soft)] p-3">
                    <div className="text-[10.5px] font-semibold text-[var(--ink-muted)]">Total Tickets</div>
                    <div className="mt-1 font-mono-num text-[18px] font-bold">{fmtInt(backlog.data.total_rows)}</div>
                  </div>
                  <div className="sm:border-r border-b sm:border-b-0 border-[var(--border-soft)] p-3">
                    <div className="text-[10.5px] font-semibold text-[var(--ink-muted)]">Open</div>
                    <div className="mt-1 font-mono-num text-[18px] font-bold text-[var(--rose)]">
                      {fmtInt(backlog.data.total_open)}
                    </div>
                  </div>
                  <div className="border-r border-[var(--border-soft)] p-3">
                    <div className="text-[10.5px] font-semibold text-[var(--ink-muted)]">Open Share %</div>
                    <div className="mt-1 font-mono-num text-[18px] font-bold">{backlog.data.open_pct.toFixed(1)}%</div>
                  </div>
                  <div className="border-r border-[var(--border-soft)] p-3">
                    <div className="text-[10.5px] font-semibold text-[var(--ink-muted)]">Reopened</div>
                    <div className="mt-1 font-mono-num text-[18px] font-bold text-[var(--amber)]">
                      {fmtInt(backlog.data.total_reopened)}
                    </div>
                  </div>
                  <div className="p-3">
                    <div className="text-[10.5px] font-semibold text-[var(--ink-muted)]">Open MRP At Risk</div>
                    <div className="mt-1 font-mono-num text-[18px] font-bold text-[var(--rose)]">
                      {fmtMrp(backlog.data.total_mrp_at_risk)}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                  <div className="lg:col-span-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
                    <h3 className="text-[13px] font-bold mb-2">Ticket Status Split</h3>
                    <div className="h-[240px]">
                      <DonutChart
                        labels={backlog.data.by_status.map((s) => s.status_status)}
                        data={backlog.data.by_status.map((s) => s.count)}
                        centerText={fmtInt(backlog.data.total_rows)}
                      />
                    </div>
                  </div>
                  <div className="lg:col-span-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
                    <h3 className="text-[13px] font-bold mb-2">CTS Aging Cohort (Open vs Closed)</h3>
                    <div className="h-[240px]">
                      <GroupedBarChart
                        labels={backlog.data.by_cohort.map((c) => c.cts_cohort)}
                        series={[
                          { label: "Open", data: backlog.data.by_cohort.map((c) => c.open_count), color: CHART_PALETTE.rose },
                          { label: "Closed", data: backlog.data.by_cohort.map((c) => c.closed_count), color: CHART_PALETTE.emerald },
                        ]}
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                  <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-2">
                    <h3 className="text-[13px] font-bold">Backlog by AL</h3>
                    <DataTable
                      data={backlog.data.by_al_backlog}
                      defaultPageSize={15}
                      maxHeightClass="max-h-[340px]"
                      columns={[
                        { accessorKey: "al", header: "AL", cell: ({ getValue }) => <span className="font-bold">{String(getValue())}</span> },
                        { accessorKey: "open_count", header: () => <span className="block text-right">Open</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
                        { accessorKey: "total", header: () => <span className="block text-right">Total</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
                        { accessorKey: "open_pct", header: () => <span className="block text-right">Open %</span>, meta: { numeric: true }, cell: ({ getValue }) => `${Number(getValue()).toFixed(1)}%` },
                        { accessorKey: "mrp_sum", header: () => <span className="block text-right">MRP</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtMrp(getValue() as number) },
                      ]}
                    />
                  </div>
                  <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-2">
                    <h3 className="text-[13px] font-bold">Backlog by Source DC</h3>
                    <DataTable
                      data={backlog.data.by_source_dc_backlog}
                      defaultPageSize={15}
                      maxHeightClass="max-h-[340px]"
                      columns={[
                        { accessorKey: "source_dc", header: "Source DC", cell: ({ getValue }) => <span className="font-bold">{String(getValue())}</span> },
                        { accessorKey: "open_count", header: () => <span className="block text-right">Open</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
                        { accessorKey: "total", header: () => <span className="block text-right">Total</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
                        { accessorKey: "open_pct", header: () => <span className="block text-right">Open %</span>, meta: { numeric: true }, cell: ({ getValue }) => `${Number(getValue()).toFixed(1)}%` },
                        { accessorKey: "mrp_sum", header: () => <span className="block text-right">MRP</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtMrp(getValue() as number) },
                      ]}
                    />
                  </div>
                </div>
              </>
            )}
          </div>
        </ErrorBoundary>
      )}

      {/* TAB 3: Data Hygiene & Mapping */}
      {tab === "hygiene" && (
        <ErrorBoundary name="Data Hygiene & DC Mapping">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-2.5">
              <h3 className="text-[13px] font-bold">Hubs With Non-OK Data Status ({fmtInt(nonOkHubs.length)})</h3>
              <DataTable
                data={nonOkHubs}
                defaultPageSize={25}
                maxHeightClass="max-h-[420px]"
                onRowClick={(r) => openHubDrawer(r.dexter)}
                columns={[
                  {
                    accessorKey: "dexter",
                    header: "Dexter",
                    cell: ({ row }) => (
                      <button type="button" onClick={() => openHubDrawer(row.original.dexter)} className="font-bold text-[var(--accent)] hover:underline cursor-pointer">
                        {row.original.dexter}
                      </button>
                    ),
                  },
                  { accessorKey: "source_dc", header: "Source DC" },
                  { accessorKey: "al", header: "AL" },
                  { accessorKey: "ofd", header: () => <span className="block text-right">OFD (Fwd)</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
                  { accessorKey: "forward_task", header: () => <span className="block text-right">Fwd</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
                  { accessorKey: "ofp", header: () => <span className="block text-right">OFP (Rev)</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
                  { accessorKey: "reverse_task", header: () => <span className="block text-right">Rev</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
                  { accessorKey: "total_tasks", header: () => <span className="block text-right">Tasks</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
                  { accessorKey: "data_status", header: "Status", cell: ({ getValue }) => <DataStatusBadge status={String(getValue())} /> },
                ]}
              />
            </div>

            <div className="relative lg:col-span-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 space-y-2.5">
              <LoadingOverlay active={mappingAudit.isLoading} message="Auditing DC mapping..." />
              <h3 className="text-[13px] font-bold">Upstream DC Mapping Table</h3>
              <div className="rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 p-3 text-[12px] space-y-1.5 font-mono-num">
                <div className="flex justify-between">
                  <span className="text-[var(--ink-muted)] font-sans">Mapped Entries:</span>
                  <strong>{fmtInt(mappingAudit.data?.count || mappingAudit.data?.rows?.length || 0)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[var(--ink-muted)] font-sans">Zero-Task / Missing Hubs:</span>
                  <strong>{fmtInt(nonOkHubs.length)}</strong>
                </div>
              </div>
              <p className="text-[11px] text-[var(--ink-muted)]">
                Cross-references hubs reporting escalations without matching OFD/OFP volume or missing source DC mappings.
              </p>
            </div>
          </div>
        </ErrorBoundary>
      )}
    </div>
  );
}
