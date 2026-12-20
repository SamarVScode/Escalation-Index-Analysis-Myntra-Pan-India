"use client";

import React, { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  RefreshCw,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import { useHealthStatus } from "@/lib/api/hooks";
import { runSummaryInvariants } from "@/lib/aggregation/filterEngine";
import { FWD_EI_THRESHOLD, REV_EI_THRESHOLD } from "@/lib/contracts/escalation";
import { fmtInt } from "@/lib/aggregation/math";
import { diagnosticsStore } from "@/lib/diagnostics/store";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useTheme, useToast } from "@/components/providers/AppProviders";
import { CHART_PALETTE, DonutChart, GroupedBarChart, HorizontalBarChart } from "@/components/charts/Charts";

export function DiagnosticsPanel({ inDrawer = false }: { inDrawer?: boolean }) {
  const pathname = usePathname();
  const { theme } = useTheme();
  const { showToast } = useToast();
  const {
    startDate,
    endDate,
    activePreset,
    filters,
    globalQuery,
    filteredModel,
    summaryError,
    setDiagnosticsOpen,
  } = useWorkspace();
  const health = useHealthStatus();

  const snapshot = useSyncExternalStore(
    diagnosticsStore.subscribe,
    diagnosticsStore.getSnapshot,
    diagnosticsStore.getSnapshot
  );

  const [tab, setTab] = useState<"charts" | "health" | "traces" | "drifts" | "state">("charts");
  const [copiedBundle, setCopiedBundle] = useState(false);

  const invariants = filteredModel
    ? runSummaryInvariants(filteredModel)
    : snapshot.invariants;

  const failedInvariants = invariants.filter((c) => !c.passed).length;

  // Diagnostic telemetry derived from filteredModel & snapshot
  const diagCharts = useMemo(() => {
    const dexters = filteredModel?.by_dexter || [];
    let healthy = 0;
    let fwdOnly = 0;
    let revOnly = 0;
    let dualBreach = 0;
    const statusMap = new Map<string, number>();

    for (const h of dexters) {
      const fBreach = h.fwd_task_per_1k !== null && h.fwd_task_per_1k > FWD_EI_THRESHOLD;
      const rBreach = h.rev_task_per_1k !== null && h.rev_task_per_1k > REV_EI_THRESHOLD;
      if (fBreach && rBreach) dualBreach += 1;
      else if (fBreach) fwdOnly += 1;
      else if (rBreach) revOnly += 1;
      else healthy += 1;

      const st = h.data_status || "OK";
      statusMap.set(st, (statusMap.get(st) || 0) + 1);
    }

    const recentTraces = [...snapshot.traces].slice(0, 12).reverse();
    const traceLabels = recentTraces.map((t) => t.endpoint.replace("e2e-task/", ""));
    const clientMs = recentTraces.map((t) => t.durationMs);
    const upstreamMs = recentTraces.map((t) => t.upstreamMs ?? 0);

    const okCalls = snapshot.traces.filter((t) => t.ok).length;
    const errCalls = snapshot.traces.length - okCalls;

    const epAgg = new Map<string, { sum: number; count: number }>();
    for (const t of snapshot.traces) {
      const k = t.endpoint.replace("e2e-task/", "");
      const cur = epAgg.get(k) || { sum: 0, count: 0 };
      cur.sum += t.durationMs;
      cur.count += 1;
      epAgg.set(k, cur);
    }
    const epAvg = Array.from(epAgg.entries())
      .map(([ep, v]) => ({ ep, avgMs: Math.round(v.sum / v.count) }))
      .sort((a, b) => b.avgMs - a.avgMs);

    return {
      slaLabels: ["Healthy (Within SLA)", "Fwd Only (>2.49)", "Rev Only (>6.10)", "Dual Breach"],
      slaCounts: [healthy, fwdOnly, revOnly, dualBreach],
      dataStatusLabels: Array.from(statusMap.keys()),
      dataStatusCounts: Array.from(statusMap.values()),
      traceLabels,
      clientMs,
      upstreamMs,
      okCalls,
      errCalls,
      epAvg,
      totalDexters: dexters.length,
    };
  }, [filteredModel?.by_dexter, snapshot.traces]);

  const handleCopyBundle = async () => {
    const bundle = {
      generatedAt: new Date().toISOString(),
      route: pathname,
      theme,
      dateRange: { startDate, endDate, activePreset },
      filters,
      globalQuery,
      summaryError,
      health: health.data,
      invariants,
      recentTraces: snapshot.traces.slice(0, 30),
      schemaDrifts: snapshot.drifts.slice(0, 20),
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(bundle, null, 2));
      setCopiedBundle(true);
      showToast("Diagnostics JSON bundle copied", "emerald");
      setTimeout(() => setCopiedBundle(false), 1800);
    } catch {
      showToast("Clipboard write denied by browser", "rose");
    }
  };

  return (
    <div className="flex flex-col h-full bg-[var(--bg-surface)] text-[var(--ink-primary)]">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] px-4 py-3 bg-[var(--bg-subtle)]/40">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
            <Activity className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-[13px] font-bold tracking-tight truncate">
              Runtime Diagnostics &amp; Observability
            </h2>
            <p className="text-[10.5px] text-[var(--ink-muted)] truncate">
              Diagnostic charts · API traces · Zod schema drift · mathematical invariants
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => health.refetch()}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <RefreshCw className={`h-3 w-3 ${health.isFetching ? "animate-spin" : ""}`} />
            Ping Upstream
          </button>
          <button
            type="button"
            onClick={handleCopyBundle}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-1 text-[11px] font-bold text-[var(--accent)] hover:opacity-90 cursor-pointer"
          >
            {copiedBundle ? <ClipboardCheck className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            Copy Debug JSON
          </button>
          <button
            type="button"
            onClick={() => {
              diagnosticsStore.clear();
              showToast("Cleared trace & drift buffers", "default");
            }}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--ink-muted)] hover:text-[var(--rose)] cursor-pointer"
            title="Clear logs"
          >
            <Trash2 className="h-3 w-3" />
          </button>
          {inDrawer && (
            <button
              type="button"
              onClick={() => setDiagnosticsOpen(false)}
              className="rounded-md p-1 text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] cursor-pointer"
              aria-label="Close diagnostics"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center gap-1 border-b border-[var(--border-hairline)] px-4 pt-2 bg-[var(--bg-surface)]">
        {[
          { id: "charts", label: "Diagnostic Charts", icon: BarChart3 },
          { id: "health", label: `Health & Invariants (${invariants.length - failedInvariants}/${invariants.length})` },
          { id: "traces", label: `API Traces (${snapshot.traces.length})` },
          { id: "drifts", label: `Schema Drift (${snapshot.drifts.length})` },
          { id: "state", label: "Active State" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[11.5px] font-semibold border-b-2 transition-colors cursor-pointer ${
              tab === t.id
                ? "border-[var(--accent)] text-[var(--accent)]"
                : "border-transparent text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
            }`}
          >
            {t.icon && <t.icon className="h-3.5 w-3.5" />}
            {t.label}
          </button>
        ))}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {tab === "charts" && (
          <div className="space-y-4">
            {/* SLA & Health Quick Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/30 overflow-hidden">
              <div className="border-r border-b sm:border-b-0 border-[var(--border-soft)] p-3">
                <div className="text-[10px] font-semibold text-[var(--ink-muted)]">Upstream Ping</div>
                <div className="mt-0.5 font-mono-num text-[17px] font-bold">
                  {health.data?.ok ? `${health.data.latencyMs} ms` : health.isLoading ? "..." : "Down"}
                </div>
              </div>
              <div className="sm:border-r border-b sm:border-b-0 border-[var(--border-soft)] p-3">
                <div className="text-[10px] font-semibold text-[var(--ink-muted)]">Invariants Passing</div>
                <div className="mt-0.5 font-mono-num text-[17px] font-bold text-[var(--emerald)]">
                  {invariants.length - failedInvariants} / {invariants.length}
                </div>
              </div>
              <div className="border-r border-[var(--border-soft)] p-3">
                <div className="text-[10px] font-semibold text-[var(--ink-muted)]">Fwd &gt;2.49 / Rev &gt;6.1 Hubs</div>
                <div className="mt-0.5 font-mono-num text-[17px] font-bold text-[var(--rose)]">
                  {fmtInt(diagCharts.slaCounts[1] + diagCharts.slaCounts[3])} /{" "}
                  {fmtInt(diagCharts.slaCounts[2] + diagCharts.slaCounts[3])}
                </div>
              </div>
              <div className="p-3">
                <div className="text-[10px] font-semibold text-[var(--ink-muted)]">API Traces (OK / Err)</div>
                <div className="mt-0.5 font-mono-num text-[17px] font-bold">
                  {fmtInt(diagCharts.okCalls)}{" "}
                  <span className="text-[12px] text-[var(--rose)]">/ {fmtInt(diagCharts.errCalls)}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Chart 1: Network EI SLA Compliance (Fwd vs Rev vs Dual) */}
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
                <h3 className="text-[12.5px] font-bold text-[var(--ink-primary)]">
                  Dexter EI Compliance Split (Fwd ≤2.49 &amp; Rev ≤6.10)
                </h3>
                <p className="text-[11px] text-[var(--ink-muted)] mb-2">
                  Live classification across {fmtInt(diagCharts.totalDexters)} hubs in active scope
                </p>
                <div className="h-[230px]">
                  <DonutChart
                    labels={diagCharts.slaLabels}
                    data={diagCharts.slaCounts}
                    colors={[CHART_PALETTE.emerald, CHART_PALETTE.amber, CHART_PALETTE.cobalt, CHART_PALETTE.rose]}
                    centerText={fmtInt(diagCharts.totalDexters)}
                    emptyText="Load summary data to check SLA split"
                  />
                </div>
              </div>

              {/* Chart 2: Hub Data Status Integrity */}
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
                <h3 className="text-[12.5px] font-bold text-[var(--ink-primary)]">
                  Hub Data Integrity &amp; Zero-Denominator Split
                </h3>
                <p className="text-[11px] text-[var(--ink-muted)] mb-2">
                  Detects missing OFD/OFP (`No Self OFD/OFP` or `Zero OFP/OFD`)
                </p>
                <div className="h-[230px]">
                  <DonutChart
                    labels={diagCharts.dataStatusLabels}
                    data={diagCharts.dataStatusCounts}
                    colors={[CHART_PALETTE.emerald, CHART_PALETTE.amber, CHART_PALETTE.rose, CHART_PALETTE.cobalt, CHART_PALETTE.slate]}
                    centerText={fmtInt(diagCharts.totalDexters)}
                    emptyText="Waiting for Dexter data status"
                  />
                </div>
              </div>

              {/* Chart 3: Recent API Latency */}
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
                <h3 className="text-[12.5px] font-bold text-[var(--ink-primary)]">
                  Recent API Latency (Client Total vs Render Upstream ms)
                </h3>
                <p className="text-[11px] text-[var(--ink-muted)] mb-2">
                  Last {diagCharts.traceLabels.length} proxied requests through Next.js BFF
                </p>
                <div className="h-[230px]">
                  <GroupedBarChart
                    labels={diagCharts.traceLabels}
                    series={[
                      { label: "Total Client (ms)", data: diagCharts.clientMs, color: CHART_PALETTE.cobalt },
                      { label: "Render Upstream (ms)", data: diagCharts.upstreamMs, color: CHART_PALETTE.teal },
                    ]}
                    valueSuffix=" ms"
                    emptyText="No API traces captured yet"
                  />
                </div>
              </div>

              {/* Chart 4: Average Latency by Endpoint */}
              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
                <h3 className="text-[12.5px] font-bold text-[var(--ink-primary)]">
                  Average Endpoint Latency Breakdown (ms)
                </h3>
                <p className="text-[11px] text-[var(--ink-muted)] mb-2">
                  Pinpoints slow upstream routes ({fmtInt(diagCharts.okCalls)} OK / {fmtInt(diagCharts.errCalls)} failed)
                </p>
                <HorizontalBarChart
                  labels={diagCharts.epAvg.map((e) => e.ep)}
                  data={diagCharts.epAvg.map((e) => e.avgMs)}
                  colors={diagCharts.epAvg.map((e) => (e.avgMs > 2500 ? CHART_PALETTE.rose : CHART_PALETTE.cobalt))}
                  label="Avg Latency (ms)"
                  valueSuffix=" ms"
                  decimals={0}
                  emptyText="No endpoint timings recorded yet"
                />
              </div>
            </div>
          </div>
        )}

        {tab === "health" && (
          <>
            {/* Upstream BFF ping */}
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/30 p-3.5">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Render Backend &amp; BFF Proxy
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                    health.data?.ok
                      ? "border-[var(--emerald-border)] bg-[var(--emerald-soft)] text-[var(--emerald)]"
                      : "border-[var(--rose-border)] bg-[var(--rose-soft)] text-[var(--rose)]"
                  }`}
                >
                  {health.data?.ok ? "UPSTREAM HEALTHY" : health.isLoading ? "CHECKING..." : "DEGRADED / DOWN"}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-[11.5px]">
                <div>
                  <div className="text-[10px] text-[var(--ink-muted)]">HTTP Status</div>
                  <div className="font-mono-num font-bold">{health.data?.status ?? "—"}</div>
                </div>
                <div>
                  <div className="text-[10px] text-[var(--ink-muted)]">Ping Latency</div>
                  <div className="font-mono-num font-bold">{health.data?.latencyMs ?? "—"} ms</div>
                </div>
                <div>
                  <div className="text-[10px] text-[var(--ink-muted)]">Server Key Configured</div>
                  <div className="font-mono-num font-bold">{health.data?.apiKeyConfigured ? "Yes (Server-only)" : "Missing"}</div>
                </div>
                <div>
                  <div className="text-[10px] text-[var(--ink-muted)]">Upstream Host</div>
                  <div className="font-mono-num truncate text-[10.5px]" title={health.data?.upstreamUrl}>
                    {health.data?.upstreamUrl || "—"}
                  </div>
                </div>
              </div>
              {health.data?.error && (
                <div className="mt-2 rounded border border-[var(--rose-border)] bg-[var(--rose-soft)] px-2.5 py-1.5 text-[11px] text-[var(--rose)] font-mono-num">
                  {health.data.error}
                </div>
              )}
            </div>

            {/* Mathematical Invariants */}
            <div className="rounded-lg border border-[var(--border-hairline)] overflow-hidden">
              <div className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 px-3.5 py-2 flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                  Reconciliation &amp; Threshold Invariants
                </span>
                <span className="text-[10.5px] font-mono-num text-[var(--ink-muted)]">
                  {invariants.length} checks
                </span>
              </div>
              <div className="divide-y divide-[var(--border-soft)]">
                {invariants.length === 0 ? (
                  <div className="px-3.5 py-4 text-[12px] text-[var(--ink-muted)]">
                    Waiting for summary model to load...
                  </div>
                ) : (
                  invariants.map((chk) => (
                    <div key={chk.name} className="flex items-start gap-2.5 px-3.5 py-2.5 text-[12px]">
                      {chk.passed ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--emerald)] mt-0.5" />
                      ) : (
                        <XCircle className="h-4 w-4 shrink-0 text-[var(--rose)] mt-0.5" />
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-[var(--ink-primary)]">{chk.name}</div>
                        <div className="font-mono-num text-[11px] text-[var(--ink-muted)] break-all">
                          {chk.detail}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        )}

        {tab === "traces" && (
          <div className="rounded-lg border border-[var(--border-hairline)] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[11.5px] border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[10.5px] font-bold uppercase text-[var(--ink-muted)]">
                    <th className="px-2.5 py-2">Time</th>
                    <th className="px-2.5 py-2">Endpoint</th>
                    <th className="px-2.5 py-2">Status</th>
                    <th className="px-2.5 py-2 text-right">Client ms</th>
                    <th className="px-2.5 py-2 text-right">Render ms</th>
                    <th className="px-2.5 py-2">Req ID / Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-soft)]">
                  {snapshot.traces.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-6 text-center text-[var(--ink-muted)]">
                        No API traces recorded yet.
                      </td>
                    </tr>
                  ) : (
                    snapshot.traces.map((t) => (
                      <tr key={t.id} className="hover:bg-[var(--bg-subtle)]/40">
                        <td className="px-2.5 py-1.5 font-mono-num text-[10.5px] text-[var(--ink-muted)] whitespace-nowrap">
                          {t.timestamp.slice(11, 19)}
                        </td>
                        <td className="px-2.5 py-1.5 font-mono-num font-semibold text-[var(--ink-primary)] whitespace-nowrap">
                          {t.endpoint}
                          {t.query && <span className="text-[10px] font-normal text-[var(--ink-muted)]">?{t.query}</span>}
                        </td>
                        <td className="px-2.5 py-1.5 whitespace-nowrap">
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono-num text-[10px] font-bold ${
                              t.ok
                                ? "bg-[var(--emerald-soft)] text-[var(--emerald)]"
                                : "bg-[var(--rose-soft)] text-[var(--rose)]"
                            }`}
                          >
                            {t.status}
                          </span>
                        </td>
                        <td className="px-2.5 py-1.5 text-right font-mono-num whitespace-nowrap">{t.durationMs}</td>
                        <td className="px-2.5 py-1.5 text-right font-mono-num text-[var(--ink-muted)] whitespace-nowrap">
                          {t.upstreamMs ?? "—"}
                        </td>
                        <td className="px-2.5 py-1.5 font-mono-num text-[10.5px] text-[var(--ink-muted)] max-w-[260px] truncate">
                          {t.error ? <span className="text-[var(--rose)]">{t.error}</span> : t.requestId || "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "drifts" && (
          <div className="space-y-2.5">
            {snapshot.drifts.length === 0 ? (
              <div className="rounded-lg border border-[var(--emerald-border)] bg-[var(--emerald-soft)] p-3.5 text-[12px] text-[var(--emerald)] flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                Zero Zod schema drift warnings recorded. All server payloads match strict TypeScript contracts.
              </div>
            ) : (
              snapshot.drifts.map((d) => (
                <div key={d.id} className="rounded-lg border border-[var(--amber-border)] bg-[var(--amber-soft)] p-3">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-[var(--amber)]">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {d.endpoint}
                    </span>
                    <span className="font-mono-num text-[10px] text-[var(--ink-muted)]">{d.timestamp}</span>
                  </div>
                  <ul className="list-disc pl-5 font-mono-num text-[10.5px] text-[var(--ink-primary)] space-y-0.5">
                    {d.issues.map((iss, idx) => (
                      <li key={idx}>{iss}</li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </div>
        )}

        {tab === "state" && (
          <pre className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3.5 font-mono-num text-[11px] overflow-x-auto text-[var(--ink-primary)] leading-relaxed">
            {JSON.stringify(
              {
                route: pathname,
                theme,
                startDate,
                endDate,
                activePreset,
                filters,
                globalQuery,
                summaryError,
                modelFlags: filteredModel
                  ? {
                      catFilterFallbackUsed: filteredModel.catFilterFallbackUsed,
                      cat3IsApprox: filteredModel.cat3IsApprox,
                      trendIsApprox: filteredModel.trendIsApprox,
                      usingExactScopedTrend: filteredModel.usingExactScopedTrend,
                      dexterCount: filteredModel.by_dexter.length,
                      sourceDcCount: filteredModel.by_source_dc.length,
                      alCount: filteredModel.by_al.length,
                      clCount: filteredModel.by_cl.length,
                    }
                  : null,
              },
              null,
              2
            )}
          </pre>
        )}
      </div>
    </div>
  );
}

export function DiagnosticsDrawer() {
  const { diagnosticsOpen, setDiagnosticsOpen } = useWorkspace();

  useEffect(() => {
    if (!diagnosticsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDiagnosticsOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [diagnosticsOpen, setDiagnosticsOpen]);

  if (!diagnosticsOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-[1px]">
      <div className="absolute inset-0" onClick={() => setDiagnosticsOpen(false)} />
      <aside className="relative z-10 w-full max-w-[820px] h-full border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl">
        <DiagnosticsPanel inDrawer />
      </aside>
    </div>
  );
}
