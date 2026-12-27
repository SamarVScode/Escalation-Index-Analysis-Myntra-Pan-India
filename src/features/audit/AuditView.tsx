"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Loader2, Search, X } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useDcMappingAudit, useEscalationBacklog, useRawTicketSearch } from "@/lib/api/hooks";
import type { RawTicketRow } from "@/lib/contracts/escalation";
import { fmtInt } from "@/lib/aggregation/math";
import { DonutChart } from "@/components/charts/Charts";
import { DataTable } from "@/components/data-table/DataTable";
import { PageHeader, SectionCard } from "@/components/layout/PageChrome";
import { CopyButton, DataStatusBadge, DirectDcBadge, isDirectParentDc, LegBadge, LoadingOverlay } from "@/components/ui/Badges";
import { AppLink } from "@/components/layout/PreserveQueryLink";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";

type MappingAuditRow = {
  parent_dc: string;
  mini_count: number;
  mini_preview: string;
};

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
  const [includeDelayed, setIncludeDelayed] = useState(false);
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(50);

  const filterKey = JSON.stringify([startDate, endDate, filters, includeDelayed]);
  useEffect(() => {
    setPageIndex(0);
  }, [filterKey]);

  const offset = pageIndex * pageSize;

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
      exclude_delayed: !includeDelayed,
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

  const mappingRows = useMemo<MappingAuditRow[]>(() => {
    const rawMap = mappingAudit.data?.mapping || [];
    if (rawMap.length > 0) {
      return rawMap.map((entry) => {
        const rec = entry as Record<string, unknown>;
        const parent = String(rec.parentDC || rec.source_dc || rec.dc_code || rec.dc || "—");
        const minis = Array.isArray(rec.miniDCs) ? (rec.miniDCs as string[]) : [];
        return {
          parent_dc: parent,
          mini_count: minis.length,
          mini_preview: minis.length > 0 ? minis.slice(0, 6).join(", ") + (minis.length > 6 ? ` +${minis.length - 6}` : "") : "—",
        };
      });
    }
    const flatRows = mappingAudit.data?.rows || [];
    return flatRows.map((r) => {
      const rec = r as Record<string, unknown>;
      return {
        parent_dc: String(rec.dc_code || rec.source_dc || rec.parentDC || "—"),
        mini_count: Number(rec.mini_count || 0),
        mini_preview: String(rec.mini_dc || rec.dexter || rec.region || "—"),
      };
    });
  }, [mappingAudit.data]);

  const ticketColumns = useMemo<ColumnDef<RawTicketRow, unknown>[]>(
    () => [
      { accessorKey: "report_date", header: "Date", cell: ({ getValue }) => <span className="font-mono-num text-[11.5px]">{String(getValue() || "—")}</span> },
      {
        id: "awb",
        header: "Tracking / AWB",
        accessorFn: (r) => r.final_tracking_no || r.fwd_tracking_no || r.rev_tracking_no || "",
        cell: ({ row }) => {
          const awb = row.original.final_tracking_no || row.original.fwd_tracking_no || row.original.rev_tracking_no || "";
          return (
            <div className="inline-flex items-center gap-1 font-mono-num text-[11.5px] font-semibold">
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
              className="cursor-pointer font-bold text-[var(--accent)] hover:underline"
            >
              {d}
            </button>
          ) : (
            "—"
          );
        },
      },
      {
        accessorKey: "source_dc",
        header: "Source DC",
        cell: ({ getValue }) => {
          const dc = String(getValue() || "");
          return dc ? (
            <AppLink href={`/source-dc/${encodeURIComponent(dc)}`} className="hover:text-[var(--accent)] hover:underline">
              {dc}
            </AppLink>
          ) : (
            "—"
          );
        },
      },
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
              className="cursor-pointer text-left font-semibold text-[var(--accent)] hover:underline"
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
          return <span className="font-mono-num text-[11.5px] text-[var(--ink-secondary)]">{id}</span>;
        },
      },
      { accessorKey: "leg_flag", header: "Leg", cell: ({ getValue }) => <LegBadge leg={String(getValue() || "")} /> },
      {
        accessorKey: "category_3",
        header: "Category 3",
        cell: ({ getValue }) => (
          <span className="block max-w-[220px] truncate" title={String(getValue() || "")}>
            {String(getValue() || "—")}
          </span>
        ),
      },
      { accessorKey: "status_status", header: "Status" },
    ],
    [openHubDrawer, openAgentDrawer]
  );

  const nonOkHubs = useMemo(
    () => (filteredModel?.by_dexter || []).filter((h) => h.data_status !== "OK"),
    [filteredModel?.by_dexter]
  );

  const totalCount = tickets.data?.total_count || 0;

  const headerMeta =
    tab === "tickets"
      ? {
          title: "Tickets",
          subtitle: "Server-paginated raw ticket explorer. Search by AWB, agent name, agent ID, Dexter or Category 3.",
        }
      : tab === "backlog"
      ? {
          title: "Backlog",
          subtitle: "Open, reopened and closed tickets broken down by status, category, AL and Source DC.",
        }
      : {
          title: "Hygiene",
          subtitle: "Hubs missing OFD/OFP denominators and upstream DC mapping directory audit.",
        };

  return (
    <div className="space-y-3">
      <PageHeader title={headerMeta.title} subtitle={headerMeta.subtitle} />

      {/* Sub-navigation Tabs (hidden on dedicated /tickets, /backlog, /hygiene routes) */}
      {!lockTab && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-2.5 shadow-card">
          <div className="inline-flex flex-wrap rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[12px] font-semibold">
            {[
              { id: "tickets", label: "Ticket Explorer" },
              { id: "backlog", label: "Backlog & Status" },
              { id: "hygiene", label: `Data Hygiene (${fmtInt(nonOkHubs.length)})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`cursor-pointer rounded px-3 py-1 transition-colors ${
                  tab === t.id ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs" : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <span className="text-[12px] text-[var(--ink-muted)]">DELAYED_DELIVERY excluded from EI</span>
        </div>
      )}

      {/* TAB 1: Ticket Explorer */}
      {tab === "tickets" && (
        <ErrorBoundary name="Ticket Explorer">
          <SectionCard
            title={`All Tickets (${fmtInt(totalCount)})`}
            subtitle={includeDelayed ? "Showing FORWARD, REVERSE & DELAYED_DELIVERY tickets" : "DELAYED_DELIVERY hidden (excluded from EI) — tick checkbox to view"}
            className="relative"
            bodyClassName="p-0"
            actions={
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setPageIndex(0);
                  setSubmittedSearch(draftSearch.trim());
                }}
                className="flex flex-wrap items-center gap-2"
              >
                <div className="flex items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[12px] focus-within:border-[var(--accent)]">
                  <Search className="mr-1.5 h-3.5 w-3.5 shrink-0 text-[var(--ink-muted)]" />
                  <input
                    type="text"
                    value={draftSearch}
                    onChange={(e) => setDraftSearch(e.target.value)}
                    placeholder="AWB / Agent / ID / Dexter / Cat3..."
                    className="w-[180px] bg-transparent focus:outline-none sm:w-[240px]"
                  />
                  {draftSearch && (
                    <button
                      type="button"
                      onClick={() => {
                        setDraftSearch("");
                        setSubmittedSearch("");
                        setPageIndex(0);
                      }}
                      className="cursor-pointer px-1 text-[var(--ink-muted)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <select
                  value={ticketStatus}
                  onChange={(e) => {
                    setTicketStatus(e.target.value);
                    setPageIndex(0);
                  }}
                  className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1.5 text-[12px] font-semibold"
                >
                  <option value="">All Statuses</option>
                  {["OPEN", "REOPENED", "CLOSED", "RESOLVED"].map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>

                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--amber-border)] bg-[var(--amber-soft)]/60 px-2.5 py-1.5 text-[12px] font-semibold text-[var(--amber)] select-none">
                  <input
                    type="checkbox"
                    checked={includeDelayed}
                    onChange={(e) => {
                      setIncludeDelayed(e.target.checked);
                      setPageIndex(0);
                    }}
                    className="h-3.5 w-3.5 cursor-pointer accent-[var(--amber)]"
                  />
                  <span>Show DELAYED_DELIVERY</span>
                </label>

                <button
                  type="submit"
                  disabled={tickets.isFetching}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1.5 text-[12px] font-bold text-[var(--accent)] hover:opacity-90 disabled:opacity-60"
                >
                  {tickets.isFetching && <Loader2 className="h-3 w-3 animate-spin" />}
                  Search
                </button>
              </form>
            }
          >
            <LoadingOverlay active={tickets.isLoading} message="Querying ticket records..." />
            {tickets.isFetching && !tickets.isLoading && (
              <div className="h-0.5 w-full overflow-hidden bg-[var(--accent-soft)]">
                <div className="h-full w-1/3 animate-[navSlide_1s_ease-in-out_infinite] bg-[var(--accent)]" />
              </div>
            )}
            <DataTable
              data={tickets.data?.rows || []}
              columns={ticketColumns}
              defaultPageSize={pageSize}
              serverPagination={{
                totalCount,
                pageIndex,
                pageSize,
                onPageChange: setPageIndex,
                onPageSizeChange: setPageSize,
              }}
              stickyFirstCol
              maxHeightClass="max-h-[560px]"
              emptyText="No matching tickets found."
            />
          </SectionCard>
        </ErrorBoundary>
      )}

      {/* TAB 2: Backlog & Status */}
      {tab === "backlog" && (
        <ErrorBoundary name="Backlog & Status">
          <div className="relative space-y-5">
            <LoadingOverlay active={backlog.isLoading} message="Calculating backlog..." />
            {backlog.isFetching && !backlog.isLoading && (
              <div className="h-0.5 w-full overflow-hidden bg-[var(--accent-soft)]">
                <div className="h-full w-1/3 animate-[navSlide_1s_ease-in-out_infinite] bg-[var(--accent)]" />
              </div>
            )}
            {backlog.data && (
              <>
                <div className="grid grid-cols-2 divide-y divide-[var(--border-soft)] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-card sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                  <div className="border-r border-[var(--border-soft)] px-4 py-3.5 sm:border-r-0">
                    <div className="text-[12px] font-bold text-[var(--ink-secondary)]">Total Tickets</div>
                    <div className="mt-1 font-mono-num text-[22px] font-extrabold">{fmtInt(backlog.data.total_rows)}</div>
                  </div>
                  <div className="px-4 py-3.5">
                    <div className="text-[12px] font-bold text-[var(--ink-secondary)]">Open</div>
                    <div className="mt-1 font-mono-num text-[22px] font-extrabold text-[var(--rose)]">
                      {fmtInt(backlog.data.total_open)}
                    </div>
                  </div>
                  <div className="border-r border-[var(--border-soft)] px-4 py-3.5 sm:border-r-0">
                    <div className="text-[12px] font-bold text-[var(--ink-secondary)]">Open Share %</div>
                    <div className="mt-1 font-mono-num text-[22px] font-extrabold">{backlog.data.open_pct.toFixed(1)}%</div>
                  </div>
                  <div className="px-4 py-3.5">
                    <div className="text-[12px] font-bold text-[var(--ink-secondary)]">Reopened</div>
                    <div className="mt-1 font-mono-num text-[22px] font-extrabold text-[var(--amber)]">
                      {fmtInt(backlog.data.total_reopened)}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                  <SectionCard title="Ticket Status Split" className="lg:col-span-4" bodyClassName="p-4">
                    <DonutChart
                      labels={backlog.data.by_status.map((s) => s.status_status)}
                      data={backlog.data.by_status.map((s) => s.count)}
                      centerText={fmtInt(backlog.data.total_rows)}
                      centerSubtext="tickets"
                      sizeClassName="h-[176px] w-[176px]"
                      showLegend
                      legendLayout="list"
                    />
                  </SectionCard>
                  <SectionCard
                    title={`Backlog by Category 3 (${fmtInt(backlog.data.by_category_3_backlog.length)})`}
                    className="lg:col-span-8"
                    bodyClassName="p-0"
                  >
                    <DataTable
                      data={backlog.data.by_category_3_backlog}
                      initialSorting={[{ id: "open_count", desc: true }]}
                      searchable
                      searchPlaceholder="Search Category 3..."
                      defaultPageSize={15}
                      maxHeightClass="max-h-[380px]"
                      columns={[
                        { accessorKey: "category_3", header: "Category 3", cell: ({ getValue }) => <span className="font-semibold">{String(getValue() || "Unknown")}</span> },
                        { accessorKey: "leg", header: "Leg", cell: ({ getValue }) => <LegBadge leg={String(getValue() || "")} /> },
                        { accessorKey: "open_count", header: () => <span className="block text-right">Open</span>, meta: { numeric: true }, cell: ({ getValue }) => <span className="font-bold text-[var(--rose)]">{fmtInt(getValue() as number)}</span> },
                        { accessorKey: "closed_count", header: () => <span className="block text-right">Closed</span>, meta: { numeric: true }, cell: ({ getValue }) => <span className="font-semibold text-[var(--emerald)]">{fmtInt(getValue() as number)}</span> },
                        { accessorKey: "total", header: () => <span className="block text-right">Total</span>, meta: { numeric: true }, cell: ({ getValue }) => <span className="font-extrabold">{fmtInt(getValue() as number)}</span> },
                        { accessorKey: "open_pct", header: () => <span className="block text-right">Open %</span>, meta: { numeric: true }, cell: ({ getValue }) => `${Number(getValue() || 0).toFixed(1)}%` },
                      ]}
                    />
                  </SectionCard>
                </div>

                <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
                  <SectionCard title={`Backlog by AL (${fmtInt(backlog.data.by_al_backlog.length)})`} bodyClassName="p-0">
                    <DataTable
                      data={backlog.data.by_al_backlog}
                      initialSorting={[{ id: "open_count", desc: true }]}
                      searchable
                      searchPlaceholder="Search AL..."
                      defaultPageSize={15}
                      maxHeightClass="max-h-[400px]"
                      columns={[
                        {
                          accessorKey: "al",
                          header: "AL",
                          cell: ({ getValue }) => {
                            const al = String(getValue() || "");
                            return (
                              <AppLink href={`/al/${encodeURIComponent(al)}`} className="font-bold text-[var(--accent)] hover:underline">
                                {al}
                              </AppLink>
                            );
                          },
                        },
                        { accessorKey: "open_count", header: () => <span className="block text-right">Open</span>, meta: { numeric: true }, cell: ({ getValue }) => <span className="font-bold text-[var(--rose)]">{fmtInt(getValue() as number)}</span> },
                        { accessorKey: "total", header: () => <span className="block text-right">Total</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
                        { accessorKey: "open_pct", header: () => <span className="block text-right">Open %</span>, meta: { numeric: true }, cell: ({ getValue }) => `${Number(getValue() || 0).toFixed(1)}%` },
                      ]}
                    />
                  </SectionCard>
                  <SectionCard title={`Backlog by Source DC (${fmtInt(backlog.data.by_source_dc_backlog.length)})`} bodyClassName="p-0">
                    <DataTable
                      data={backlog.data.by_source_dc_backlog}
                      initialSorting={[{ id: "open_count", desc: true }]}
                      searchable
                      searchPlaceholder="Search Source DC..."
                      defaultPageSize={15}
                      maxHeightClass="max-h-[400px]"
                      columns={[
                        {
                          accessorKey: "source_dc",
                          header: "Source DC",
                          cell: ({ getValue }) => {
                            const dc = String(getValue() || "");
                            return (
                              <AppLink href={`/source-dc/${encodeURIComponent(dc)}`} className="font-bold text-[var(--accent)] hover:underline">
                                {dc}
                              </AppLink>
                            );
                          },
                        },
                        { accessorKey: "open_count", header: () => <span className="block text-right">Open</span>, meta: { numeric: true }, cell: ({ getValue }) => <span className="font-bold text-[var(--rose)]">{fmtInt(getValue() as number)}</span> },
                        { accessorKey: "total", header: () => <span className="block text-right">Total</span>, meta: { numeric: true }, cell: ({ getValue }) => fmtInt(getValue() as number) },
                        { accessorKey: "open_pct", header: () => <span className="block text-right">Open %</span>, meta: { numeric: true }, cell: ({ getValue }) => `${Number(getValue() || 0).toFixed(1)}%` },
                      ]}
                    />
                  </SectionCard>
                </div>
              </>
            )}
          </div>
        </ErrorBoundary>
      )}

      {/* TAB 3: Data Hygiene & Mapping */}
      {tab === "hygiene" && (
        <ErrorBoundary name="Data Hygiene & DC Mapping">
          <div className="space-y-3">
            <SectionCard
              title={`Hubs With Non-OK Data Status (${fmtInt(nonOkHubs.length)})`}
              subtitle="Zero-task or missing OFD/OFP denominator anomalies"
              bodyClassName="p-0"
            >
              <DataTable
                data={nonOkHubs}
                initialSorting={[{ id: "total_tasks", desc: true }]}
                searchable
                searchPlaceholder="Search hub, Source DC, AL, status..."
                defaultPageSize={20}
                maxHeightClass="max-h-[460px]"
                stickyFirstCol
                onRowClick={(r) => openHubDrawer(r.dexter)}
                columns={[
                  {
                    accessorKey: "dexter",
                    header: "Dexter",
                    cell: ({ row }) => (
                      <span className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openHubDrawer(row.original.dexter);
                          }}
                          className="cursor-pointer font-bold text-[var(--accent)] hover:underline"
                        >
                          {row.original.dexter}
                        </button>
                        {isDirectParentDc(row.original) && <DirectDcBadge />}
                      </span>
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
            </SectionCard>

            <SectionCard
              title={`Upstream DC Mapping Audit (${fmtInt(mappingRows.length)})`}
              subtitle="Cross-references mapped Source DCs and child mini DCs"
              className="relative"
              bodyClassName="p-0"
            >
              <LoadingOverlay active={mappingAudit.isLoading} message="Auditing DC mapping..." />
              <DataTable
                data={mappingRows}
                searchable
                searchPlaceholder="Search parent DC or mini DC..."
                defaultPageSize={15}
                maxHeightClass="max-h-[420px]"
                emptyText={mappingAudit.isLoading ? "Loading mapping audit..." : "No DC mapping records returned."}
                columns={[
                  {
                    accessorKey: "parent_dc",
                    header: "Parent / Source DC",
                    cell: ({ getValue }) => {
                      const dc = String(getValue() || "—");
                      return dc !== "—" ? (
                        <AppLink href={`/source-dc/${encodeURIComponent(dc)}`} className="font-bold text-[var(--accent)] hover:underline">
                          {dc}
                        </AppLink>
                      ) : (
                        <span>—</span>
                      );
                    },
                  },
                  {
                    accessorKey: "mini_count",
                    header: () => <span className="block text-right">Mini DCs</span>,
                    meta: { numeric: true },
                    cell: ({ getValue }) => fmtInt(getValue() as number),
                  },
                  {
                    accessorKey: "mini_preview",
                    header: "Mapped Hubs / Detail",
                    cell: ({ getValue }) => (
                      <span className="block max-w-[460px] truncate text-[12px] text-[var(--ink-secondary)]" title={String(getValue() || "")}>
                        {String(getValue() || "—")}
                      </span>
                    ),
                  },
                ]}
              />
            </SectionCard>
          </div>
        </ErrorBoundary>
      )}
    </div>
  );
}
