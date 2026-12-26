"use client";

import React from "react";
import { AppLink } from "@/components/layout/PreserveQueryLink";
import type { TopAgentRow } from "@/lib/contracts/escalation";
import { fmtInt } from "@/lib/aggregation/math";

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

export function TopAgentsTable({
  agents,
  showDexter = false,
  showSourceDc = false,
}: {
  agents: TopAgentRow[];
  showDexter?: boolean;
  showSourceDc?: boolean;
}) {
  if (!agents.length) {
    return (
      <div className="rounded-lg border border-dashed border-[var(--border-hairline)] px-4 py-8 text-center text-[12.5px] text-[var(--ink-muted)]">
        No attributed agent tasks in this range. Agent attribution is mapped directly from the Raw sheet&apos;s FWD/REV agent columns.
      </div>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[13px]">
        <thead>
          <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/70 text-[12px] text-[var(--ink-muted)]">
            <th className="px-3 py-2 text-left font-semibold">#</th>
            <th className="px-3 py-2 text-left font-semibold">Agent</th>
            <th className="px-3 py-2 text-left font-semibold">Casper ID</th>
            {showDexter && <th className="px-3 py-2 text-left font-semibold">Dexter</th>}
            {showSourceDc && <th className="px-3 py-2 text-left font-semibold">Source DC</th>}
            <th className="px-3 py-2 text-right font-semibold">Forward (incl. Delayed)</th>
            <th className="px-3 py-2 text-right font-semibold">Reverse</th>
            <th className="px-3 py-2 text-right font-semibold">Total Tasks</th>
            <th className="px-3 py-2 text-right font-semibold">Share</th>
            <th className="px-3 py-2 text-left font-semibold">Top Category 3</th>
          </tr>
        </thead>
        <tbody>
          {agents.map((a, idx) => (
            <tr
              key={`${a.casper_fhr_id}-${a.agent_name}`}
              className="border-b border-[var(--border-soft)] last:border-b-0 hover:bg-[var(--bg-subtle)]/50"
            >
              <td className="px-3 py-2 font-mono-num text-[var(--ink-muted)]">{a.rank || idx + 1}</td>
              <td className="px-3 py-2">
                <AppLink
                  href={agentProfileHref(a)}
                  className="font-semibold text-[var(--accent)] hover:underline"
                >
                  {a.agent_name}
                </AppLink>
              </td>
              <td className="px-3 py-2 font-mono-num text-[12px] text-[var(--ink-secondary)]">
                {a.casper_fhr_id && a.casper_fhr_id !== "NA" ? a.casper_fhr_id : "—"}
              </td>
              {showDexter && <td className="px-3 py-2 text-[var(--ink-secondary)]">{a.dexter || "—"}</td>}
              {showSourceDc && <td className="px-3 py-2 text-[var(--ink-secondary)]">{a.source_dc || "—"}</td>}
              <td className="px-3 py-2 text-right font-mono-num">{fmtInt(a.forward_task)}</td>
              <td className="px-3 py-2 text-right font-mono-num">{fmtInt(a.reverse_task)}</td>
              <td className="px-3 py-2 text-right font-mono-num font-bold text-[var(--ink-primary)]">
                {fmtInt(a.total_task)}
              </td>
              <td className="px-3 py-2 text-right font-mono-num text-[var(--ink-muted)]">
                {Number(a.share_pct || 0).toFixed(1)}%
              </td>
              <td className="max-w-[220px] truncate px-3 py-2 text-[12px] text-[var(--ink-secondary)]" title={a.top_category_3 || ""}>
                {a.top_category_3 || "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
