"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Search, X } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useWeeklyMatrix } from "@/lib/api/hooks";
import { FWD_EI_THRESHOLD, REV_EI_THRESHOLD, type WeeklyEntityRow } from "@/lib/contracts/escalation";
import { fmtInt } from "@/lib/aggregation/math";
import { DataTable } from "@/components/data-table/DataTable";
import { AppLink } from "@/components/layout/PreserveQueryLink";
import { PageHeader, SectionCard } from "@/components/layout/PageChrome";
import { EiBadge, LoadingOverlay } from "@/components/ui/Badges";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";

const WEEKLY_INITIAL_LIMIT = 15;
const WEEKLY_LOAD_MORE_STEP = 30;

type WeeklyWeeksMeta = NonNullable<ReturnType<typeof useWeeklyMatrix>["data"]>["weeks"];

interface WeeklyAccState {
  key: string;
  rows: WeeklyEntityRow[];
  totalCount: number;
  weeksMeta: WeeklyWeeksMeta;
  exhausted: boolean;
}

function dedupeWeeklyRows(rows: WeeklyEntityRow[]): WeeklyEntityRow[] {
  const seen = new Set<string>();
  const out: WeeklyEntityRow[] = [];
  for (const r of rows) {
    const k = String(r.entity || "").trim().toUpperCase();
    if (!seen.has(k)) {
      seen.add(k);
      out.push(r);
    }
  }
  return out;
}

function weeklyEntityHref(dimension: "dexter" | "source_dc" | "al" | "cl", entity: string): string {
  const enc = encodeURIComponent(entity);
  if (dimension === "dexter") return `/dexters/${enc}`;
  if (dimension === "source_dc") return `/source-dc/${enc}`;
  if (dimension === "al") return `/al/${enc}`;
  return `/cl/${enc}`;
}

export function WeeklyView() {
  const { startDate, endDate, filters } = useWorkspace();

  const [dimension, setDimension] = useState<"dexter" | "source_dc" | "al" | "cl">("dexter");
  const [metric, setMetric] = useState<"fwd_ei" | "rev_ei" | "both" | "tasks">("fwd_ei");
  const [minVol, setMinVol] = useState<0 | 100 | 500>(0);
  const [breachChip, setBreachChip] = useState<
    "all" | "chronic" | "new" | "recovered" | "worsening" | "high_fwd" | "high_rev"
  >("all");
  const [draftQuery, setDraftQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");

  useEffect(() => {
    const trimmed = draftQuery.trim();
    const timer = window.setTimeout(() => {
      setDebouncedQuery((prev) => (prev === trimmed ? prev : trimmed));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [draftQuery]);

  const filterKey = useMemo(
    () =>
      [
        dimension,
        startDate,
        endDate,
        filters.region || "",
        filters.cl || "",
        filters.al || "",
        filters.source_dc || "",
        filters.dexter || "",
        debouncedQuery,
      ].join("|"),
    [dimension, startDate, endDate, filters.region, filters.cl, filters.al, filters.source_dc, filters.dexter, debouncedQuery]
  );

  // Synchronously reset pagination offset/limit when filterKey changes (no stale offset fetch)
  const [pagination, setPagination] = useState<{ key: string; offset: number; limit: number }>({
    key: filterKey,
    offset: 0,
    limit: WEEKLY_INITIAL_LIMIT,
  });
  const effectiveOffset = pagination.key === filterKey ? pagination.offset : 0;
  const effectiveLimit = pagination.key === filterKey ? pagination.limit : WEEKLY_INITIAL_LIMIT;

  const [acc, setAcc] = useState<WeeklyAccState>({
    key: "",
    rows: [],
    totalCount: 0,
    weeksMeta: [],
    exhausted: false,
  });

  const weeklyQuery = useWeeklyMatrix({
    dimension,
    start_date: startDate,
    end_date: endDate,
    region: filters.region || undefined,
    cl: filters.cl || undefined,
    al: filters.al || undefined,
    source_dc: filters.source_dc || undefined,
    dexter: filters.dexter || undefined,
    q: debouncedQuery || undefined,
    limit: effectiveLimit,
    offset: effectiveOffset,
  });

  const { data, isLoading, isFetching, isPlaceholderData, isError, error, refetch } = weeklyQuery;

  useEffect(() => {
    if (!data || isPlaceholderData) return;
    const incoming = data.rows || [];
    const incomingTotal = data.total_count ?? incoming.length;

    if (effectiveOffset === 0) {
      const unique = dedupeWeeklyRows(incoming);
      setAcc({
        key: filterKey,
        rows: unique,
        totalCount: incomingTotal,
        weeksMeta: data.weeks || [],
        exhausted: incoming.length === 0 || unique.length >= incomingTotal,
      });
      return;
    }

    setAcc((prev) => {
      if (prev.key !== filterKey) return prev;
      const seen = new Set(prev.rows.map((r) => String(r.entity || "").trim().toUpperCase()));
      const additions: WeeklyEntityRow[] = [];
      for (const r of incoming) {
        const k = String(r.entity || "").trim().toUpperCase();
        if (!seen.has(k)) {
          seen.add(k);
          additions.push(r);
        }
      }
      const nextRows = additions.length > 0 ? [...prev.rows, ...additions] : prev.rows;
      const nextTotal = Math.max(prev.totalCount, incomingTotal);
      return {
        key: filterKey,
        rows: nextRows,
        totalCount: nextTotal,
        weeksMeta: (data.weeks && data.weeks.length > 0 ? data.weeks : prev.weeksMeta),
        exhausted: incoming.length === 0 || additions.length === 0 || nextRows.length >= nextTotal,
      };
    });
  }, [data, isPlaceholderData, filterKey, effectiveOffset]);

  const isFreshFirstPage = effectiveOffset === 0 && !isPlaceholderData && Boolean(data);
  const weeksMeta = useMemo(
    () => (acc.key === filterKey ? acc.weeksMeta : isFreshFirstPage ? data?.weeks || [] : []),
    [acc.key, acc.weeksMeta, filterKey, isFreshFirstPage, data?.weeks]
  );
  const rows = useMemo(
    () => (acc.key === filterKey ? acc.rows : isFreshFirstPage ? dedupeWeeklyRows(data?.rows || []) : []),
    [acc.key, acc.rows, filterKey, isFreshFirstPage, data?.rows]
  );
  const totalCount =
    acc.key === filterKey ? acc.totalCount : isFreshFirstPage ? (data?.total_count ?? rows.length) : 0;
  const exhausted = acc.key === filterKey ? acc.exhausted : false;
  const hasMore = !exhausted && rows.length < totalCount;
  const isInitialLoading = isLoading || (isFetching && effectiveOffset === 0 && rows.length === 0);
  const isLoadingMore = isFetching && effectiveOffset > 0 && rows.length > 0;

  const handleLoadMore = useCallback(() => {
    if (isLoading || isFetching || !hasMore) return;
    setPagination({
      key: filterKey,
      offset: rows.length,
      limit: WEEKLY_LOAD_MORE_STEP,
    });
  }, [isLoading, isFetching, hasMore, filterKey, rows.length]);

  const hasClientFilter = minVol > 0 || breachChip !== "all";

  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      if (minVol > 0) {
        const vol =
          metric === "rev_ei"
            ? r.total_ofp || 0
            : metric === "fwd_ei"
            ? r.total_ofd || 0
            : Math.max(r.total_ofd || 0, r.total_ofp || 0);
        if (vol < minVol) return false;
      }
      if (breachChip === "chronic" && r.breach_status !== "chronic") return false;
      if (breachChip === "new" && r.breach_status !== "new") return false;
      if (breachChip === "recovered" && r.breach_status !== "recovered") return false;
      if (breachChip === "worsening" && r.trend_dir !== "up") return false;
      if (breachChip === "high_fwd" && (r.total_fwd_ei === null || r.total_fwd_ei <= FWD_EI_THRESHOLD)) return false;
      if (breachChip === "high_rev" && (r.total_rev_ei === null || r.total_rev_ei <= REV_EI_THRESHOLD)) return false;
      return true;
    });
  }, [rows, minVol, metric, breachChip]);

  const columns = useMemo<ColumnDef<WeeklyEntityRow, unknown>[]>(() => {
    const baseCols: ColumnDef<WeeklyEntityRow, unknown>[] = [
      {
        accessorKey: "entity",
        header: dimension.replace("_", " ").toUpperCase(),
        cell: ({ row }) => (
          <AppLink
            href={weeklyEntityHref(dimension, row.original.entity)}
            className="font-bold text-[var(--accent)] hover:underline"
          >
            {row.original.entity}
          </AppLink>
        ),
      },
      {
        accessorKey: "total_ofd",
        header: () => <span className="block text-right">OFD (Fwd)</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => fmtInt(getValue() as number),
      },
      {
        accessorKey: "total_fwd_ei",
        header: () => <span className="block text-right">Fwd EI (/1k)</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} />,
      },
      {
        accessorKey: "total_ofp",
        header: () => <span className="block text-right">OFP (Rev)</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => fmtInt(getValue() as number),
      },
      {
        accessorKey: "total_rev_ei",
        header: () => <span className="block text-right">Rev EI (/1k)</span>,
        meta: { numeric: true },
        cell: ({ getValue }) => <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} />,
      },
      {
        accessorKey: "breach_status",
        header: "Breach Status",
        cell: ({ row }) => {
          const st = row.original.breach_status;
          const badgeCls =
            st === "chronic"
              ? "border-[var(--rose-border)] bg-[var(--rose-soft)] text-[var(--rose)]"
              : st === "new" || st === "breaching"
              ? "border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--amber)]"
              : st === "recovered"
              ? "border-[var(--emerald-border)] bg-[var(--emerald-soft)] text-[var(--emerald)]"
              : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-muted)]";
          return (
            <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${badgeCls}`}>
              {st}
              {row.original.trend_dir === "up" && <ArrowUpRight className="h-3 w-3 text-[var(--rose)]" />}
              {row.original.trend_dir === "down" && <ArrowDownRight className="h-3 w-3 text-[var(--emerald)]" />}
              {row.original.trend_dir === "flat" && <ArrowRight className="h-2.5 w-2.5 opacity-60" />}
            </span>
          );
        },
      },
    ];

    const weekCols: ColumnDef<WeeklyEntityRow, unknown>[] = weeksMeta.map((wk) => ({
      id: `wk_${wk.week_key}`,
      accessorFn: (row) => {
        const cell = row.weeks?.[wk.week_key];
        if (!cell) return undefined;
        if (metric === "rev_ei") return cell.rev_task_per_1k ?? undefined;
        if (metric === "tasks") return cell.total_tasks;
        return cell.fwd_task_per_1k ?? undefined;
      },
      sortUndefined: "last",
      header: () => (
        <div className="text-right">
          <div>{wk.short_label || wk.week_label}</div>
          <div className="text-[10px] font-mono-num text-[var(--ink-faint)]">
            {wk.days_count < 7 ? `${wk.days_count}/7d` : "7/7d"}
          </div>
        </div>
      ),
      meta: { numeric: true },
      cell: ({ row }) => {
        const cell = row.original.weeks?.[wk.week_key];
        if (!cell) return <span className="text-[var(--ink-faint)]">—</span>;
        if (metric === "fwd_ei") return <EiBadge value={cell.fwd_task_per_1k} threshold={FWD_EI_THRESHOLD} />;
        if (metric === "rev_ei") return <EiBadge value={cell.rev_task_per_1k} threshold={REV_EI_THRESHOLD} />;
        if (metric === "tasks") return <span className="font-mono-num font-bold">{fmtInt(cell.total_tasks)}</span>;
        return (
          <div className="inline-flex items-center gap-1 justify-end">
            <EiBadge value={cell.fwd_task_per_1k} threshold={FWD_EI_THRESHOLD} />
            <span className="text-[var(--ink-faint)]">/</span>
            <EiBadge value={cell.rev_task_per_1k} threshold={REV_EI_THRESHOLD} />
          </div>
        );
      },
    }));

    return [...baseCols, ...weekCols];
  }, [dimension, metric, weeksMeta]);

  const searchBox = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setDebouncedQuery(draftQuery.trim());
      }}
      className="flex items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-[11.5px]"
    >
      <Search className="mr-1.5 h-3.5 w-3.5 text-[var(--ink-muted)]" />
      <input
        type="text"
        value={draftQuery}
        onChange={(e) => setDraftQuery(e.target.value)}
        placeholder="Search entity / AL..."
        className="w-[175px] bg-transparent text-[11.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-faint)] focus:outline-none"
      />
      {draftQuery && (
        <button
          type="button"
          onClick={() => {
            setDraftQuery("");
            setDebouncedQuery("");
          }}
          aria-label="Clear search"
          className="cursor-pointer px-1 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
        >
          <X className="h-3 w-3" />
        </button>
      )}
    </form>
  );

  return (
    <div className="space-y-3">
      <PageHeader
        title="Weekly Matrix"
        subtitle="Sun–Sat weekly cohort grid. Click any entity to open its full profile."
      />
      <ErrorBoundary name="Weekly Controls">
        <SectionCard className="space-y-3" bodyClassName="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {/* Dimension switcher */}
            <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11.5px] font-semibold">
              {[
                { id: "dexter", label: "Dexter Hubs" },
                { id: "source_dc", label: "Source DCs" },
                { id: "al", label: "Area Leads (AL)" },
                { id: "cl", label: "Cluster Leads (CL)" },
              ].map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    setDimension(d.id as typeof dimension);
                  }}
                  className={`rounded px-2.5 py-1 cursor-pointer ${
                    dimension === d.id ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs" : "text-[var(--ink-muted)]"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>

            {/* Metric switcher */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11px] font-semibold">
                {[
                  { id: "fwd_ei", label: "Fwd EI" },
                  { id: "rev_ei", label: "Rev EI" },
                  { id: "both", label: "Both EI" },
                  { id: "tasks", label: "Tasks" },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMetric(m.id as typeof metric)}
                    className={`rounded px-2 py-1 cursor-pointer ${
                      metric === m.id ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs" : "text-[var(--ink-muted)]"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {/* Min Volume (OFD for Forward, OFP for Reverse) */}
              <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11px] font-semibold">
                {[
                  { v: 0, label: "All Vol" },
                  { v: 100, label: metric === "rev_ei" ? "≥100 OFP" : metric === "fwd_ei" ? "≥100 OFD" : "≥100 Vol" },
                  { v: 500, label: metric === "rev_ei" ? "≥500 OFP" : metric === "fwd_ei" ? "≥500 OFD" : "≥500 Vol" },
                ].map((opt) => (
                  <button
                    key={opt.v}
                    type="button"
                    onClick={() => setMinVol(opt.v as typeof minVol)}
                    className={`rounded px-2 py-1 cursor-pointer ${
                      minVol === opt.v ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs" : "text-[var(--ink-muted)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Breach Chips */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 border-t border-[var(--border-soft)]">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {[
                { id: "all", label: `All (${fmtInt(totalCount)})` },
                { id: "chronic", label: "Chronic" },
                { id: "new", label: "New Breach" },
                { id: "recovered", label: "Recovered" },
                { id: "worsening", label: "Worsening ↑" },
                { id: "high_fwd", label: "Fwd > 2.49" },
                { id: "high_rev", label: "Rev > 6.1" },
              ].map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setBreachChip(c.id as typeof breachChip)}
                  className={`rounded-full border px-2.5 py-0.5 font-semibold cursor-pointer ${
                    breachChip === c.id
                      ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
            {hasClientFilter && (
              <span className="text-[11px] text-[var(--ink-muted)]">
                Refining loaded rows ({fmtInt(filteredRows.length)} of {fmtInt(rows.length)} loaded)
              </span>
            )}
          </div>
        </SectionCard>
      </ErrorBoundary>

      <ErrorBoundary name="Weekly Matrix Table">
        <SectionCard
          title={
            hasClientFilter
              ? `Cohort Ledger (${fmtInt(filteredRows.length)} shown · ${fmtInt(totalCount)} total)`
              : `Cohort Ledger (${fmtInt(totalCount)})`
          }
          subtitle={`${weeksMeta.length} Sun–Sat week${weeksMeta.length === 1 ? "" : "s"} in range`}
          className="relative"
          bodyClassName="p-0"
        >
          <LoadingOverlay active={isInitialLoading} message="Computing Sun–Sat weekly cohorts..." />
          {isFetching && !isInitialLoading && !isLoadingMore && (
            <div className="h-0.5 w-full overflow-hidden bg-[var(--accent-soft)]">
              <div className="h-full w-1/3 animate-[navSlide_1s_ease-in-out_infinite] bg-[var(--accent)]" />
            </div>
          )}
          {isError && (
            <div className="m-4 flex items-center justify-between gap-2 rounded border border-[var(--rose-border)] bg-[var(--rose-soft)] p-2.5 text-[12px] text-[var(--rose)]">
              <span>Weekly matrix error: {error instanceof Error ? error.message : String(error)}</span>
              <button
                type="button"
                onClick={() => void refetch()}
                className="cursor-pointer rounded border border-[var(--rose-border)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-bold hover:opacity-90"
              >
                Retry
              </button>
            </div>
          )}
          <DataTable
            data={filteredRows}
            columns={columns}
            stickyFirstCol
            maxHeightClass="max-h-[540px]"
            loading={isInitialLoading}
            fetching={isFetching && !isLoadingMore}
            emptyText="No entities match the selected weekly criteria."
            toolbarExtra={searchBox}
            serverInfinite={{
              totalCount,
              hasMore,
              isLoadingMore,
              onLoadMore: handleLoadMore,
            }}
          />
        </SectionCard>
      </ErrorBoundary>
    </div>
  );
}
