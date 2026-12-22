"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowUpRight, FileSpreadsheet, X } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useHubDetail } from "@/lib/api/hooks";
import { FWD_EI_THRESHOLD, REV_EI_THRESHOLD, type Cat3Row, type RawTicketRow } from "@/lib/contracts/escalation";
import { buildWeeklyFromDaily, calcWeightedEI, fmtDateSpan, fmtInt, fmtMrp } from "@/lib/aggregation/math";
import { ComboTrendChart, DonutChart, CHART_PALETTE } from "@/components/charts/Charts";
import { DataTable } from "@/components/data-table/DataTable";
import { CopyButton, DataStatusBadge, EiBadge, LegBadge, LoadingOverlay } from "@/components/ui/Badges";

export function HubDrawer() {
  const router = useRouter();
  const { drawerDexter, closeHubDrawer, openAgentDrawer, startDate, endDate, exportActiveXlsx, exportingXlsx, setFilter } = useWorkspace();
  const [trendMode, setTrendMode] = useState<"daily" | "weekly">("daily");

  const { data, isLoading, error } = useHubDetail(drawerDexter || "", startDate, endDate);

  useEffect(() => {
    if (!drawerDexter) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeHubDrawer();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerDexter, closeHubDrawer]);

  const weeklyRows = useMemo(() => buildWeeklyFromDaily(data?.daily_trend || []), [data?.daily_trend]);

  const ticketColumns = useMemo<ColumnDef<RawTicketRow, unknown>[]>(
    () => [
      {
        accessorKey: "report_date",
        header: "Date",
        cell: ({ getValue }) => <span className="font-mono-num text-[11px]">{String(getValue() || "—")}</span>,
      },
      {
        id: "tracking",
        header: "Tracking / AWB",
        accessorFn: (r) => r.final_tracking_no || r.fwd_tracking_no || r.rev_tracking_no || "",
        cell: ({ row }) => {
          const awb = row.original.final_tracking_no || row.original.fwd_tracking_no || row.original.rev_tracking_no || "";
          return (
            <div className="inline-flex items-center gap-1 font-mono-num text-[11px] font-semibold text-[var(--ink-primary)]">
              <span>{awb || "—"}</span>
              {awb && <CopyButton text={awb} />}
            </div>
          );
        },
      },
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
                  dc: row.original.dexter || drawerDexter || undefined,
                })
              }
              className="text-left hover:underline font-semibold text-[var(--accent)] cursor-pointer"
              title={fhr ? `Casper ID: ${fhr} — click for Agent Profile` : "Click for Agent Profile"}
            >
              {ag}
            </button>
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
          <span className="block max-w-[200px] truncate text-[11.5px]" title={String(getValue() || "")}>
            {String(getValue() || "—")}
          </span>
        ),
      },
      {
        accessorKey: "status_status",
        header: "Status",
        cell: ({ getValue }) => <span className="text-[11px] font-semibold">{String(getValue() || "—")}</span>,
      },
      {
        accessorKey: "cts_cohort",
        header: "CTS Cohort",
        cell: ({ getValue }) => <span className="font-mono-num text-[11px] text-[var(--ink-muted)]">{String(getValue() || "—")}</span>,
      },
      {
        accessorKey: "item_mrp_value",
        header: () => <span className="block text-right">MRP</span>,
        cell: ({ getValue }) => (
          <span className="block text-right font-mono-num text-[11px]">
            {fmtMrp(getValue() as number | null)}
          </span>
        ),
      },
    ],
    [drawerDexter, openAgentDrawer]
  );

  if (!drawerDexter) return null;

  const s = data?.summary;
  const hub = data?.hub;
  const fwdEI = s ? calcWeightedEI(s.total_forward_task, s.total_ofd) : null;
  const revEI = s ? calcWeightedEI(s.total_reverse_task, s.total_ofp) : null;

  const activeTrend = trendMode === "weekly" ? weeklyRows : data?.daily_trend || [];
  const topCats: Cat3Row[] = (data?.by_category_3 || []).slice(0, 6);

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-950/50 backdrop-blur-[1px]">
      <div className="absolute inset-0" onClick={closeHubDrawer} />
      <aside className="relative z-10 flex h-full w-full max-w-[900px] flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-3.5 bg-[var(--bg-subtle)]/40">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[16px] font-extrabold tracking-tight text-[var(--ink-primary)] truncate">
                {drawerDexter}
              </h2>
              {hub?.data_status && <DataStatusBadge status={hub.data_status} />}
            </div>
            <p className="mt-0.5 text-[11.5px] text-[var(--ink-muted)] truncate">
              {hub
                ? `${hub.region} · CL: ${hub.cl} · AL: ${hub.al} · Source DC: ${hub.source_dc}${hub.city ? ` · ${hub.city}` : ""}`
                : `Period ${fmtDateSpan(startDate, endDate)}`}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={exportingXlsx}
              onClick={() => exportActiveXlsx("hub_detail", { dexter: drawerDexter })}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer disabled:opacity-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--emerald)]" />
              Export Hub XLSX
            </button>
            <button
              type="button"
              onClick={() => {
                setFilter("dexter", drawerDexter);
                closeHubDrawer();
                router.push("/audit");
              }}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1.5 text-[11.5px] font-bold text-[var(--accent)] hover:opacity-90 cursor-pointer"
            >
              Open in Ticket Audit
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={closeHubDrawer}
              className="rounded-md p-1.5 text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] cursor-pointer"
              aria-label="Close hub drawer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="relative flex-1 overflow-y-auto p-5 space-y-4">
          <LoadingOverlay active={isLoading} message={`Fetching ${drawerDexter} drilldown...`} />

          {error && (
            <div className="rounded-lg border border-[var(--rose-border)] bg-[var(--rose-soft)] px-3.5 py-2.5 text-[12px] text-[var(--rose)]">
              Failed to load hub details: {String((error as Error)?.message || error)}
            </div>
          )}

          {s && (
            <>
              {/* 4-cell KPI scorecard rail */}
              <div className="grid grid-cols-2 sm:grid-cols-4 rounded-lg border border-[var(--border-hairline)] overflow-hidden bg-[var(--bg-surface)]">
                <div className="border-r border-b sm:border-b-0 border-[var(--border-soft)] p-3">
                  <div className="text-[10.5px] font-semibold text-[var(--ink-muted)]">Forward EI (/1k)</div>
                  <div className="mt-1"><EiBadge value={fwdEI} threshold={FWD_EI_THRESHOLD} /></div>
                  <div className="mt-1 font-mono-num text-[10.5px] text-[var(--ink-muted)]">
                    {fmtInt(s.total_forward_task)} Fwd / {fmtInt(s.total_ofd)} OFD
                  </div>
                </div>
                <div className="sm:border-r border-b sm:border-b-0 border-[var(--border-soft)] p-3">
                  <div className="text-[10.5px] font-semibold text-[var(--ink-muted)]">Reverse EI (/1k)</div>
                  <div className="mt-1"><EiBadge value={revEI} threshold={REV_EI_THRESHOLD} /></div>
                  <div className="mt-1 font-mono-num text-[10.5px] text-[var(--ink-muted)]">
                    {fmtInt(s.total_reverse_task)} Rev / {fmtInt(s.total_ofp)} OFP
                  </div>
                </div>
                <div className="border-r border-[var(--border-soft)] p-3">
                  <div className="text-[10.5px] font-semibold text-[var(--ink-muted)]">Total Escalations</div>
                  <div className="mt-1 font-mono-num text-[18px] font-bold text-[var(--ink-primary)]">
                    {fmtInt(s.total_tasks)}
                  </div>
                  <div className="mt-1 text-[10.5px] text-[var(--ink-muted)]">{s.dates_count}d ingested</div>
                </div>
                <div className="p-3">
                  <div className="text-[10.5px] font-semibold text-[var(--ink-muted)]">Top Category 3</div>
                  <div className="mt-1 truncate text-[12px] font-bold text-[var(--ink-primary)]" title={topCats[0]?.category_3 || "None"}>
                    {topCats[0]?.category_3 || "None"}
                  </div>
                  <div className="mt-1 font-mono-num text-[10.5px] text-[var(--ink-muted)]">
                    {topCats[0] ? `${fmtInt(topCats[0].task_count)} (${topCats[0].share_pct}%)` : "0 tickets"}
                  </div>
                </div>
              </div>

              {/* Charts Row */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="lg:col-span-2 rounded-lg border border-[var(--border-hairline)] p-3.5 bg-[var(--bg-surface)]">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h3 className="text-[12.5px] font-bold text-[var(--ink-primary)]">
                      {trendMode === "daily" ? "Daily" : "Weekly (Sun–Sat)"} EI &amp; Volume Trend
                    </h3>
                    <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11px] font-semibold">
                      {(["daily", "weekly"] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setTrendMode(m)}
                          className={`rounded px-2 py-0.5 capitalize cursor-pointer ${
                            trendMode === m ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs" : "text-[var(--ink-muted)]"
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="h-[220px]">
                    <ComboTrendChart
                      labels={activeTrend.map((r) => ("week_label" in r ? r.week_label : r.report_date))}
                      bars={activeTrend.map((r) => r.total_tasks)}
                      line1={activeTrend.map((r) => r.fwd_task_per_1k)}
                      line2={activeTrend.map((r) => r.rev_task_per_1k)}
                      yRefLines={[
                        { value: FWD_EI_THRESHOLD, label: "Fwd 2.49", color: CHART_PALETTE.amber },
                        { value: REV_EI_THRESHOLD, label: "Rev 6.1", color: CHART_PALETTE.rose },
                      ]}
                    />
                  </div>
                </div>

                <div className="rounded-lg border border-[var(--border-hairline)] p-3.5 bg-[var(--bg-surface)]">
                  <h3 className="text-[12.5px] font-bold text-[var(--ink-primary)] mb-2">Category 3 Split</h3>
                  <div className="h-[220px]">
                    <DonutChart
                      labels={topCats.map((c) => c.category_3)}
                      data={topCats.map((c) => c.task_count)}
                      centerText={fmtInt(s.total_cat3_tasks || s.total_tasks)}
                      emptyText="No Category 3 rows"
                    />
                  </div>
                </div>
              </div>

              {/* Raw Tickets Table */}
              <div className="rounded-lg border border-[var(--border-hairline)] p-3.5 bg-[var(--bg-surface)] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[12.5px] font-bold text-[var(--ink-primary)]">
                    Escalation Tickets ({fmtInt((data?.raw_rows || []).length)})
                  </h3>
                  <span className="text-[11px] text-[var(--ink-muted)]">
                    Showing up to 500 latest tickets in range
                  </span>
                </div>
                <DataTable
                  data={data?.raw_rows || []}
                  columns={ticketColumns}
                  defaultPageSize={15}
                  maxHeightClass="max-h-[320px]"
                  emptyText="No raw escalation tickets found for this Dexter."
                />
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
