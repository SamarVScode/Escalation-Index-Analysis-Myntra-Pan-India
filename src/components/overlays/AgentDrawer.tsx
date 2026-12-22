"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowLeft, ArrowUpRight, Download, ExternalLink, FileSpreadsheet, UserCheck, X } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useAgentDetail } from "@/lib/api/hooks";
import { FWD_EI_THRESHOLD, REV_EI_THRESHOLD, type Cat3Row, type RawTicketRow } from "@/lib/contracts/escalation";
import { fmtDateSpan, fmtInt, fmtMrp } from "@/lib/aggregation/math";
import { DonutChart } from "@/components/charts/Charts";
import { DataTable } from "@/components/data-table/DataTable";
import { CopyButton, EiBadge, LegBadge, LoadingOverlay } from "@/components/ui/Badges";

function csvCell(val: unknown): string {
  const s = val === null || val === undefined ? "" : String(val);
  if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function AgentProfileBody({
  casperFhrId,
  agentName,
  dc,
  onCloseDrawer,
  fullPage = false,
}: {
  casperFhrId: string;
  agentName: string;
  dc?: string;
  onCloseDrawer?: () => void;
  fullPage?: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    openHubDrawer,
    startDate,
    endDate,
    exportActiveXlsx,
    exportingXlsx,
    setFilter,
  } = useWorkspace();

  const [periodTab, setPeriodTab] = useState<"daily" | "weekly">("daily");

  const hasValidCasper = Boolean(casperFhrId && casperFhrId.toUpperCase() !== "NA");
  const { data, isLoading, error } = useAgentDetail(
    casperFhrId,
    agentName,
    // Omit dc when casper_fhr_id is known so multi-DC agents reflect all shipments, OFD, OFP, and EI.
    hasValidCasper ? undefined : dc,
    startDate,
    endDate
  );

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
          const awb =
            row.original.final_tracking_no ||
            row.original.fwd_tracking_no ||
            row.original.rev_tracking_no ||
            "";
          return (
            <div className="inline-flex items-center gap-1 font-mono-num text-[11px] font-semibold text-[var(--ink-primary)]">
              <span>{awb || "—"}</span>
              {awb && <CopyButton text={awb} />}
            </div>
          );
        },
      },
      {
        accessorKey: "dexter",
        header: "Dexter",
        cell: ({ getValue }) => {
          const d = String(getValue() || "");
          return d ? (
            <button
              type="button"
              onClick={() => openHubDrawer(d)}
              className="font-semibold text-[var(--accent)] hover:underline cursor-pointer"
            >
              {d}
            </button>
          ) : (
            "—"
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
        cell: ({ getValue }) => (
          <span className="font-mono-num text-[11px] text-[var(--ink-muted)]">{String(getValue() || "—")}</span>
        ),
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
    [openHubDrawer]
  );

  const s = data?.summary;
  const ag = data?.agent;
  const displayName = ag?.agent_name || agentName || "Agent Profile";
  const displayId = ag?.casper_fhr_id || casperFhrId || "NA";
  const cats: Cat3Row[] = data?.by_category_3 || [];
  const periodRows = periodTab === "weekly" ? data?.weekly_trend || [] : data?.daily_trend || [];

  const rawRows = useMemo(() => data?.raw_rows || [], [data?.raw_rows]);

  const handleDownloadRawCsv = () => {
    if (!rawRows.length) return;
    const headers = [
      "report_date",
      "final_tracking_no",
      "fwd_tracking_no",
      "rev_tracking_no",
      "leg_flag",
      "category_3",
      "status_status",
      "source_dc",
      "dexter",
      "cts_cohort",
      "item_mrp_value",
      "agent_name",
      "casper_fhr_id",
    ] as const;
    const lines = [
      headers.join(","),
      ...rawRows.map((row) => headers.map((h) => csvCell(row[h])).join(",")),
    ];
    const blob = new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeId = (displayId || displayName || "agent").replace(/[^a-zA-Z0-9_-]+/g, "_");
    a.href = url;
    a.download = `agent_${safeId}_${startDate}_${endDate}_raw.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const qsClean = useMemo(() => {
    const sp = new URLSearchParams(searchParams.toString());
    sp.delete("agent_id");
    sp.delete("agent_name");
    sp.delete("agent_dc");
    const q = sp.toString();
    return q ? `?${q}` : "";
  }, [searchParams]);

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div
        className={`flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-hairline)] ${
          fullPage ? "px-5 py-4 bg-[var(--bg-surface)] rounded-t-xl" : "px-5 py-3.5 bg-[var(--bg-subtle)]/40"
        }`}
      >
        <div className="min-w-0">
          {fullPage && (
            <Link
              href={`/agents${qsClean}`}
              className="mb-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--ink-muted)] hover:text-[var(--accent)]"
            >
              <ArrowLeft className="h-3 w-3" /> Back to Agents
            </Link>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <UserCheck className="h-4 w-4 text-[var(--accent)] shrink-0" />
            <h2 className="text-[16px] font-extrabold tracking-tight text-[var(--ink-primary)] truncate">
              {displayName}
            </h2>
            <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 font-mono-num text-[10.5px] font-bold text-[var(--accent)]">
              Casper ID: {displayId}
            </span>
          </div>
          <p className="mt-0.5 text-[11.5px] text-[var(--ink-muted)] truncate">
            {ag
              ? `${ag.region || "Unassigned"} · CL: ${ag.cl} · AL: ${ag.al} · Source DC: ${ag.source_dc || "—"}${
                  ag.dexter ? ` · Dexter: ${ag.dexter}` : ""
                }${ag.city ? ` · ${ag.city}` : ""}`
              : `Period ${fmtDateSpan(startDate, endDate)}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {rawRows.length > 0 && (
            <button
              type="button"
              onClick={handleDownloadRawCsv}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              title="Download raw ticket rows as CSV"
            >
              <Download className="h-3.5 w-3.5 text-[var(--accent)]" />
              Raw CSV
            </button>
          )}
          {displayId && displayId !== "NA" && (
            <button
              type="button"
              disabled={exportingXlsx}
              onClick={() =>
                exportActiveXlsx("agents", {
                  casper_fhr_id: displayId,
                  dimension: periodTab,
                })
              }
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer disabled:opacity-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--emerald)]" />
              Export Agent XLSX
            </button>
          )}
          {!fullPage && displayId && displayId !== "NA" && (
            <Link
              href={`/agents/profile/${encodeURIComponent(displayId)}${qsClean}`}
              onClick={() => onCloseDrawer?.()}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
            >
              Full Page
              <ExternalLink className="h-3 w-3" />
            </Link>
          )}
          {ag?.dexter && (
            <Link
              href={`/hubs/${encodeURIComponent(ag.dexter)}${qsClean}`}
              onClick={() => onCloseDrawer?.()}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
            >
              Dexter Profile
            </Link>
          )}
          <button
            type="button"
            onClick={() => {
              if (ag?.dexter) setFilter("dexter", ag.dexter);
              onCloseDrawer?.();
              router.push("/tickets");
            }}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1.5 text-[11.5px] font-bold text-[var(--accent)] hover:opacity-90 cursor-pointer"
          >
            Open in Ticket Search
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
          {onCloseDrawer && (
            <button
              type="button"
              onClick={onCloseDrawer}
              className="rounded-md p-1.5 text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] cursor-pointer"
              aria-label="Close agent drawer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      <div className={`relative flex-1 ${fullPage ? "p-5" : "overflow-y-auto p-5"} space-y-4`}>
        <LoadingOverlay active={isLoading} message={`Fetching profile for ${displayName}...`} />

        {error && (
          <div className="rounded-lg border border-[var(--rose-border)] bg-[var(--rose-soft)] px-3.5 py-2.5 text-[12px] text-[var(--rose)]">
            Failed to load agent profile: {String((error as Error)?.message || error)}
          </div>
        )}

        {s && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 rounded-lg border border-[var(--border-hairline)] overflow-hidden bg-[var(--bg-surface)]">
              <div className="border-r border-b lg:border-b-0 border-[var(--border-soft)] p-3">
                <div className="text-[10.5px] font-semibold text-[var(--ink-muted)]">Total OFD (Fwd)</div>
                <div className="mt-1 font-mono-num text-[17px] font-bold text-[var(--ink-primary)]">
                  {fmtInt(s.total_ofd)}
                </div>
                <div className="mt-1 font-mono-num text-[10px] text-[var(--ink-muted)]">
                  Out for delivery
                </div>
              </div>
              <div className="sm:border-r border-b lg:border-b-0 border-[var(--border-soft)] p-3">
                <div className="text-[10.5px] font-semibold text-[var(--ink-muted)]">Forward EI (/1k)</div>
                <div className="mt-1 flex items-center gap-2">
                  <EiBadge value={s.fwd_task_per_1k} threshold={FWD_EI_THRESHOLD} />
                </div>
                <div className="mt-1 font-mono-num text-[10.5px] text-[var(--accent)]">
                  {fmtInt(s.total_forward_task)} Fwd tasks
                </div>
              </div>
              <div className="border-r border-b lg:border-b-0 border-[var(--border-soft)] p-3">
                <div className="text-[10.5px] font-semibold text-[var(--ink-muted)]">Total OFP (Rev)</div>
                <div className="mt-1 font-mono-num text-[17px] font-bold text-[var(--ink-primary)]">
                  {fmtInt(s.total_ofp)}
                </div>
                <div className="mt-1 font-mono-num text-[10px] text-[var(--ink-muted)]">
                  Out for pickup
                </div>
              </div>
              <div className="sm:border-r border-b sm:border-b-0 border-[var(--border-soft)] p-3">
                <div className="text-[10.5px] font-semibold text-[var(--ink-muted)]">Reverse EI (/1k)</div>
                <div className="mt-1 flex items-center gap-2">
                  <EiBadge value={s.rev_task_per_1k} threshold={REV_EI_THRESHOLD} />
                </div>
                <div className="mt-1 font-mono-num text-[10.5px] text-[var(--teal)]">
                  {fmtInt(s.total_reverse_task)} Rev tasks
                </div>
              </div>
              <div className="border-r border-[var(--border-soft)] p-3">
                <div className="text-[10.5px] font-semibold text-[var(--ink-muted)]">Total Escalations</div>
                <div className="mt-1 font-mono-num text-[17px] font-bold text-[var(--ink-primary)]">
                  {fmtInt(s.total_tasks)}
                </div>
                <div className="mt-1 text-[10.5px] text-[var(--ink-muted)]">
                  {s.active_days} active day{s.active_days === 1 ? "" : "s"}
                </div>
              </div>
              <div className="p-3">
                <div className="text-[10.5px] font-semibold text-[var(--ink-muted)]">Top Category 3</div>
                <div
                  className="mt-1 truncate text-[11.5px] font-bold text-[var(--ink-primary)]"
                  title={cats[0]?.category_3 || "None"}
                >
                  {cats[0]?.category_3 || "None"}
                </div>
                <div className="mt-1 font-mono-num text-[10.5px] text-[var(--ink-muted)]">
                  {cats[0] ? `${fmtInt(cats[0].task_count)} (${cats[0].share_pct}%)` : "0 tickets"}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="rounded-lg border border-[var(--border-hairline)] p-3.5 bg-[var(--bg-surface)]">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-[12.5px] font-bold text-[var(--ink-primary)]">
                    Category 3 Chart
                  </h3>
                  <span className="font-mono-num text-[10.5px] text-[var(--ink-muted)]">
                    Top {Math.min(6, cats.length)}
                  </span>
                </div>
                <div className="h-[225px]">
                  <DonutChart
                    labels={cats.slice(0, 6).map((c) => c.category_3)}
                    data={cats.slice(0, 6).map((c) => c.task_count)}
                    centerText={fmtInt(s.total_cat3_tasks || s.total_tasks)}
                    emptyText="No Category 3 counts"
                  />
                </div>
              </div>

              <div className="rounded-lg border border-[var(--border-hairline)] p-3.5 bg-[var(--bg-surface)]">
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="text-[12.5px] font-bold text-[var(--ink-primary)]">
                    Category 3 List ({cats.length})
                  </h3>
                  <span className="font-mono-num text-[11px] text-[var(--ink-muted)]">
                    {fmtInt(s.total_cat3_tasks || s.total_tasks)} tagged
                  </span>
                </div>
                <div className="max-h-[225px] overflow-y-auto space-y-1.5 pr-1">
                  {cats.map((c) => (
                    <div
                      key={c.category_3}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 px-2.5 py-1.5 text-[11.5px]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <LegBadge leg={c.leg} />
                        <span className="truncate font-medium text-[var(--ink-primary)]" title={c.category_3}>
                          {c.category_3}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 font-mono-num">
                        <span className="font-bold text-[var(--ink-primary)]">{fmtInt(c.task_count)}</span>
                        <span className="text-[10.5px] text-[var(--ink-muted)]">({c.share_pct}%)</span>
                      </div>
                    </div>
                  ))}
                  {cats.length === 0 && (
                    <div className="py-6 text-center text-xs text-[var(--ink-faint)]">
                      No Category 3 counts recorded in this range.
                    </div>
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-[var(--border-hairline)] p-3.5 bg-[var(--bg-surface)]">
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <h3 className="text-[12.5px] font-bold text-[var(--ink-primary)]">
                    {periodTab === "daily" ? "Daily" : "Weekly (Sun–Sat)"} Split
                  </h3>
                  <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11px] font-semibold">
                    {(["daily", "weekly"] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setPeriodTab(m)}
                        className={`rounded px-2 py-0.5 capitalize cursor-pointer ${
                          periodTab === m ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs" : "text-[var(--ink-muted)]"
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="max-h-[225px] overflow-y-auto space-y-1.5 pr-1">
                  {[...periodRows].reverse().map((r) => {
                    const label = "week_label" in r ? r.week_label : r.report_date;
                    return (
                      <div
                        key={label}
                        className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 px-2.5 py-1.5 text-[11px]"
                      >
                        <span className="font-semibold text-[var(--ink-primary)] font-mono-num">{label}</span>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono-num text-[10.5px]">
                          <span className="text-[var(--accent)]">
                            Fwd <b>{r.forward_task}</b>
                            <span className="text-[var(--ink-muted)]">/{fmtInt(r.ofd)} OFD</span>
                          </span>
                          <span className="text-[var(--teal)]">
                            Rev <b>{r.reverse_task}</b>
                            <span className="text-[var(--ink-muted)]">/{fmtInt(r.ofp)} OFP</span>
                          </span>
                          <span className="text-[var(--ink-primary)]">Tot <b>{r.total_tasks}</b></span>
                        </div>
                      </div>
                    );
                  })}
                  {periodRows.length === 0 && (
                    <div className="py-6 text-center text-xs text-[var(--ink-faint)]">
                      No daily records found in selected range.
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-[var(--border-hairline)] p-3.5 bg-[var(--bg-surface)] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[12.5px] font-bold text-[var(--ink-primary)]">
                  Tracking Numbers ({fmtInt((data?.raw_rows || []).length)})
                </h3>
                <span className="text-[11px] text-[var(--ink-muted)]">
                  Non-delayed raw tickets (10d tracking retention · up to 500 latest)
                </span>
              </div>
              <DataTable
                data={data?.raw_rows || []}
                columns={ticketColumns}
                defaultPageSize={15}
                maxHeightClass={fullPage ? "max-h-[460px]" : "max-h-[340px]"}
                emptyText="No raw tracking numbers stored for this agent in the active 10-day raw window."
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function AgentDrawer() {
  const { drawerAgent, closeAgentDrawer } = useWorkspace();

  useEffect(() => {
    if (!drawerAgent) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAgentDrawer();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerAgent, closeAgentDrawer]);

  if (!drawerAgent) return null;

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-950/50 backdrop-blur-[1px]">
      <div className="absolute inset-0" onClick={closeAgentDrawer} />
      <aside className="relative z-10 flex h-full w-full max-w-[920px] flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl">
        <AgentProfileBody
          casperFhrId={drawerAgent.casper_fhr_id || ""}
          agentName={drawerAgent.agent_name || ""}
          dc={drawerAgent.dc}
          onCloseDrawer={closeAgentDrawer}
        />
      </aside>
    </div>
  );
}

export function AgentProfileView({
  casperFhrId,
  agentName = "",
  dc,
}: {
  casperFhrId: string;
  agentName?: string;
  dc?: string;
}) {
  return (
    <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-[var(--shadow-card)]">
      <AgentProfileBody
        casperFhrId={casperFhrId}
        agentName={agentName}
        dc={dc}
        fullPage
      />
    </div>
  );
}
