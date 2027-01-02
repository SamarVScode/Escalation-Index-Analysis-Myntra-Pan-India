"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Check, Copy } from "lucide-react";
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
  simpleTicketsOnly = false,
  loading = false,
  fetching = false,
}: {
  rows: RawTicketRow[];
  emptyText?: string;
  maxHeightClass?: string;
  defaultPageSize?: number;
  simpleTicketsOnly?: boolean;
  loading?: boolean;
  fetching?: boolean;
}) {
  const [legFilter, setLegFilter] = useState<LegFilter>("ALL");
  const [includeDelayed, setIncludeDelayed] = useState(false);
  const [copiedAll, setCopiedAll] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const visibleBase = useMemo(
    () =>
      simpleTicketsOnly || includeDelayed
        ? rows
        : rows.filter((r) => normalizeLeg(r.leg_flag) !== "DELAYED_DELIVERY"),
    [rows, simpleTicketsOnly, includeDelayed]
  );

  const legCounts = useMemo(() => {
    const counts = { ALL: visibleBase.length, FORWARD: 0, REVERSE: 0, DELAYED_DELIVERY: 0 };
    for (const r of rows) {
      const l = normalizeLeg(r.leg_flag);
      if (l === "DELAYED_DELIVERY") counts.DELAYED_DELIVERY += 1;
      else counts[l] += 1;
    }
    return counts;
  }, [rows, visibleBase.length]);

  const filteredRows = useMemo(() => {
    if (simpleTicketsOnly || legFilter === "ALL") return visibleBase;
    return visibleBase.filter((r) => normalizeLeg(r.leg_flag) === legFilter);
  }, [visibleBase, simpleTicketsOnly, legFilter]);

  const uniqueTrackingIds = useMemo(() => {
    const seen = new Set<string>();
    const ids: string[] = [];
    for (const r of filteredRows) {
      const id = String(r.final_tracking_no || r.fwd_tracking_no || r.rev_tracking_no || "").trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      ids.push(id);
    }
    return ids;
  }, [filteredRows]);

  const handleCopyAllIds = useCallback(async () => {
    if (uniqueTrackingIds.length === 0) return;
    const text = uniqueTrackingIds.join("\n");
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      try {
        copied = document.execCommand("copy");
      } catch {
        copied = false;
      } finally {
        document.body.removeChild(ta);
      }
    }
    if (copied) {
      setCopiedAll(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedAll(false);
        copyTimerRef.current = null;
      }, 2000);
    }
  }, [uniqueTrackingIds]);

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
    ...(includeDelayed ? [{ id: "DELAYED_DELIVERY" as const, label: "Delayed", count: legCounts.DELAYED_DELIVERY }] : []),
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
        <div className="flex flex-wrap items-center gap-2">
          {!simpleTicketsOnly && (
            <>
              <div className="inline-flex flex-wrap items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5 text-[11px] font-semibold">
                {legTabs.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setLegFilter(t.id)}
                    className={`inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-1 transition-colors ${
                      legFilter === t.id
                        ? t.id === "REVERSE"
                          ? "border-[var(--teal-border)] bg-[var(--teal-soft)] text-[var(--teal)]"
                          : t.id === "DELAYED_DELIVERY"
                          ? "border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--amber)]"
                          : "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                        : "border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    <span>{t.label}</span>
                    <span className="font-mono-num text-[10px] opacity-80">{fmtInt(t.count)}</span>
                  </button>
                ))}
              </div>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--amber-border)] bg-[var(--amber-soft)]/60 px-2 py-1 text-[11px] font-semibold text-[var(--amber)] select-none">
                <input
                  type="checkbox"
                  checked={includeDelayed}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setIncludeDelayed(next);
                    if (!next && legFilter === "DELAYED_DELIVERY") setLegFilter("ALL");
                  }}
                  className="h-3.5 w-3.5 cursor-pointer accent-[var(--amber)]"
                />
                <span>Delayed ({fmtInt(legCounts.DELAYED_DELIVERY)})</span>
              </label>
            </>
          )}
          <button
            type="button"
            disabled={uniqueTrackingIds.length === 0}
            onClick={() => void handleCopyAllIds()}
            title={
              uniqueTrackingIds.length > 0
                ? `Copy ${fmtInt(uniqueTrackingIds.length)} unique tracking IDs (newline-separated)`
                : "No tracking IDs to copy"
            }
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
              copiedAll
                ? "border-[var(--emerald-border)] bg-[var(--emerald-soft)] text-[var(--emerald)]"
                : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:border-[var(--accent-border)] hover:text-[var(--accent)]"
            }`}
          >
            {copiedAll ? (
              <>
                <Check className="h-3.5 w-3.5 shrink-0" />
                <span>Copied {fmtInt(uniqueTrackingIds.length)} IDs!</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 shrink-0" />
                <span>Copy all IDs ({fmtInt(uniqueTrackingIds.length)})</span>
              </>
            )}
          </button>
        </div>
      }
    />
  );
}
