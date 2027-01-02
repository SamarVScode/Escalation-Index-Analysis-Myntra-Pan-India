"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { ArrowDownRight, ArrowRight, ArrowUpRight, CalendarDays, Search, X } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useWeeklyMatrix } from "@/lib/api/hooks";
import {
  FWD_EI_THRESHOLD,
  REV_EI_THRESHOLD,
  type WeeklyCell,
  type WeeklyChipCounts,
  type WeeklyDayMeta,
  type WeeklyEntityRow,
} from "@/lib/contracts/escalation";
import { fmtInt } from "@/lib/aggregation/math";
import { DataTable } from "@/components/data-table/DataTable";
import { AppLink } from "@/components/layout/PreserveQueryLink";
import { PageHeader, SectionCard } from "@/components/layout/PageChrome";
import { EiBadge, LoadingOverlay } from "@/components/ui/Badges";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";

const WEEKLY_INITIAL_LIMIT = 15;
const WEEKLY_LOAD_MORE_STEP = 30;

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY_NAMES_SUN = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

type Dimension = "dexter" | "source_dc" | "al" | "cl";
type MetricMode = "fwd_ei" | "rev_ei" | "both" | "tasks";
type BreachChip =
  | "all"
  | "chronic"
  | "new_breach"
  | "recovered"
  | "worsening"
  | "high_fwd"
  | "high_rev";

interface WeeklyAccState {
  key: string;
  rows: WeeklyEntityRow[];
  totalCount: number;
  daysMeta: WeeklyDayMeta[];
  chipCounts?: WeeklyChipCounts;
  weekStart?: string;
  weekEnd?: string;
  weekLabel?: string;
  ingestedDays?: number;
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

function weeklyEntityHref(dimension: Dimension, entity: string): string {
  const enc = encodeURIComponent(entity);
  if (dimension === "dexter") return `/dexters/${enc}`;
  if (dimension === "source_dc") return `/source-dc/${enc}`;
  if (dimension === "al") return `/al/${enc}`;
  return `/cl/${enc}`;
}

function formatShortMonthDay(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd || "");
  if (!m) return ymd || "";
  const monthIdx = Number(m[2]) - 1;
  const mon = MONTHS_SHORT[monthIdx] || m[2];
  return `${mon} ${m[3]}`;
}

function formatShortDayNum(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd || "");
  if (!m) return ymd || "";
  return String(Number(m[3]));
}

function buildWeekSkeleton(anchorYmd: string): WeeklyDayMeta[] {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(anchorYmd || "");
  if (!m) {
    return DAY_NAMES_SUN.map((dayName) => ({
      date: dayName,
      day_name: dayName,
      short_date: "—",
      has_data: false,
    }));
  }
  const anchorUtc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const anchorDow = new Date(anchorUtc).getUTCDay();
  const sunUtc = anchorUtc - anchorDow * 86_400_000;
  return DAY_NAMES_SUN.map((dayName, idx) => {
    const dt = new Date(sunUtc + idx * 86_400_000);
    const y = dt.getUTCFullYear();
    const mo = String(dt.getUTCMonth() + 1).padStart(2, "0");
    const da = String(dt.getUTCDate()).padStart(2, "0");
    return {
      date: `${y}-${mo}-${da}`,
      day_name: dayName,
      short_date: String(dt.getUTCDate()),
      has_data: false,
    };
  });
}

function resolveDayDate(day: WeeklyDayMeta): string {
  return day.date || day.report_date || day.day_key || "";
}

function resolveDayName(day: WeeklyDayMeta, fallbackIdx: number): string {
  const raw = (day.day_name || day.short_label || "").trim();
  if (raw) return raw.slice(0, 3);
  const d = resolveDayDate(day);
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d);
  if (m) {
    const dow = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
    return DAY_NAMES_SUN[dow] || DAY_NAMES_SUN[fallbackIdx] || "";
  }
  return DAY_NAMES_SUN[fallbackIdx] || "";
}

function resolveDayShortDate(day: WeeklyDayMeta): string {
  if (day.short_date) return day.short_date;
  if (day.day_num !== undefined && day.day_num !== null && String(day.day_num) !== "") {
    return String(day.day_num);
  }
  const d = resolveDayDate(day);
  if (/^\d{4}-\d{2}-\d{2}/.test(d)) return formatShortDayNum(d);
  return "—";
}

function resolveDayCell(row: WeeklyEntityRow, day: WeeklyDayMeta): WeeklyCell | null {
  const daysMap = row.days;
  if (!daysMap) return null;
  const keys = [day.date, day.report_date, day.day_key, day.day_name, day.short_label].filter(
    (k): k is string => Boolean(k)
  );
  for (const k of keys) {
    const hit = daysMap[k];
    if (hit !== undefined && hit !== null) return hit;
  }
  return null;
}

function formatEi(val: number | null | undefined): string {
  return val !== null && val !== undefined && Number.isFinite(val) ? val.toFixed(2) : "—";
}

function chipActiveClass(id: BreachChip): string {
  if (id === "chronic" || id === "worsening") {
    return "border-[var(--rose-border)] bg-[var(--rose-soft)] text-[var(--rose)]";
  }
  if (id === "new_breach") {
    return "border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--amber)]";
  }
  if (id === "recovered") {
    return "border-[var(--emerald-border)] bg-[var(--emerald-soft)] text-[var(--emerald)]";
  }
  return "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]";
}

export function WeeklyView() {
  const { anchorYmd, anchorReady, filters } = useWorkspace();

  const [dimension, setDimension] = useState<Dimension>("dexter");
  const [metric, setMetric] = useState<MetricMode>("fwd_ei");
  const [minVol, setMinVol] = useState<0 | 100 | 500>(0);
  const [breachChip, setBreachChip] = useState<BreachChip>("all");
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
        anchorYmd,
        breachChip,
        minVol,
        metric,
        debouncedQuery,
        filters.region || "",
        filters.cl || "",
        filters.al || "",
        filters.source_dc || "",
        filters.dexter || "",
      ].join("|"),
    [
      dimension,
      anchorYmd,
      breachChip,
      minVol,
      metric,
      debouncedQuery,
      filters.region,
      filters.cl,
      filters.al,
      filters.source_dc,
      filters.dexter,
    ]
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
    daysMeta: [],
    chipCounts: undefined,
    exhausted: false,
  });

  const queryEnabled = Boolean(anchorReady && anchorYmd);

  const weeklyQuery = useWeeklyMatrix(
    {
      dimension,
      anchor_date: anchorYmd,
      mode: "daily",
      breach_status: breachChip,
      min_vol: minVol > 0 ? minVol : undefined,
      vol_metric: metric,
      region: filters.region || undefined,
      cl: filters.cl || undefined,
      al: filters.al || undefined,
      source_dc: filters.source_dc || undefined,
      dexter: filters.dexter || undefined,
      q: debouncedQuery || undefined,
      limit: effectiveLimit,
      offset: effectiveOffset,
    },
    queryEnabled
  );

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
        daysMeta: data.days || [],
        chipCounts: data.chip_counts,
        weekStart: data.week_start,
        weekEnd: data.week_end,
        weekLabel: data.week_label,
        ingestedDays: data.ingested_days,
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
        daysMeta: data.days && data.days.length > 0 ? data.days : prev.daysMeta,
        chipCounts: data.chip_counts ?? prev.chipCounts,
        weekStart: data.week_start ?? prev.weekStart,
        weekEnd: data.week_end ?? prev.weekEnd,
        weekLabel: data.week_label ?? prev.weekLabel,
        ingestedDays: data.ingested_days ?? prev.ingestedDays,
        exhausted: incoming.length === 0 || additions.length === 0 || nextRows.length >= nextTotal,
      };
    });
  }, [data, isPlaceholderData, filterKey, effectiveOffset]);

  const isFreshFirstPage = effectiveOffset === 0 && !isPlaceholderData && Boolean(data);
  const rawDaysMeta = useMemo(
    () => (acc.key === filterKey ? acc.daysMeta : isFreshFirstPage ? data?.days || [] : []),
    [acc.key, acc.daysMeta, filterKey, isFreshFirstPage, data?.days]
  );
  const daysMeta = useMemo(
    () => (rawDaysMeta.length > 0 ? rawDaysMeta : buildWeekSkeleton(anchorYmd)),
    [rawDaysMeta, anchorYmd]
  );
  const rows = useMemo(
    () => (acc.key === filterKey ? acc.rows : isFreshFirstPage ? dedupeWeeklyRows(data?.rows || []) : []),
    [acc.key, acc.rows, filterKey, isFreshFirstPage, data?.rows]
  );
  const totalCount =
    acc.key === filterKey ? acc.totalCount : isFreshFirstPage ? (data?.total_count ?? rows.length) : 0;
  const chipCounts =
    acc.key === filterKey ? acc.chipCounts : isFreshFirstPage ? data?.chip_counts : undefined;
  const weekStartMeta =
    acc.key === filterKey ? acc.weekStart : isFreshFirstPage ? data?.week_start : undefined;
  const weekEndMeta =
    acc.key === filterKey ? acc.weekEnd : isFreshFirstPage ? data?.week_end : undefined;
  const weekLabelMeta =
    acc.key === filterKey ? acc.weekLabel : isFreshFirstPage ? data?.week_label : undefined;
  const ingestedDaysMeta =
    acc.key === filterKey ? acc.ingestedDays : isFreshFirstPage ? data?.ingested_days : undefined;

  const exhausted = acc.key === filterKey ? acc.exhausted : false;
  const hasMore = !exhausted && rows.length < totalCount;
  const isInitialLoading =
    !queryEnabled || isLoading || (isFetching && effectiveOffset === 0 && rows.length === 0);
  const isLoadingMore = isFetching && effectiveOffset > 0 && rows.length > 0;

  const handleLoadMore = useCallback(() => {
    if (!queryEnabled || isLoading || isFetching || !hasMore) return;
    setPagination({
      key: filterKey,
      offset: rows.length,
      limit: WEEKLY_LOAD_MORE_STEP,
    });
  }, [queryEnabled, isLoading, isFetching, hasMore, filterKey, rows.length]);

  const weekSpanPillText = useMemo(() => {
    const startStr = weekStartMeta || resolveDayDate(daysMeta[0]);
    const endStr = weekEndMeta || resolveDayDate(daysMeta[daysMeta.length - 1]);
    const span =
      startStr && endStr && /^\d{4}-\d{2}-\d{2}/.test(startStr) && /^\d{4}-\d{2}-\d{2}/.test(endStr)
        ? `${formatShortMonthDay(startStr)} – ${formatShortMonthDay(endStr)}`
        : weekLabelMeta || "Current Week (Sun–Sat)";
    if (rawDaysMeta.length === 0) return span;
    const totalDays = rawDaysMeta.length;
    const ingested =
      typeof ingestedDaysMeta === "number"
        ? ingestedDaysMeta
        : rawDaysMeta.filter((d) => d.has_data !== false).length;
    return `${span} · ${ingested}/${totalDays} days ingested`;
  }, [daysMeta, rawDaysMeta, weekStartMeta, weekEndMeta, weekLabelMeta, ingestedDaysMeta]);

  const hasActiveFilters = breachChip !== "all" || minVol > 0 || Boolean(debouncedQuery);

  const chipItems = useMemo<Array<{ id: BreachChip; label: string; count?: number }>>(
    () => [
      { id: "all", label: "All", count: chipCounts?.all ?? (breachChip === "all" && !isInitialLoading ? totalCount : undefined) },
      { id: "chronic", label: "Chronic", count: chipCounts?.chronic },
      { id: "new_breach", label: "New Breach", count: chipCounts?.new_breach ?? chipCounts?.new },
      { id: "recovered", label: "Recovered", count: chipCounts?.recovered },
      { id: "worsening", label: "Worsening ↑", count: chipCounts?.worsening },
      { id: "high_fwd", label: "Fwd > 2.49", count: chipCounts?.high_fwd },
      { id: "high_rev", label: "Rev > 6.1", count: chipCounts?.high_rev },
    ],
    [chipCounts, breachChip, totalCount, isInitialLoading]
  );

  const columns = useMemo<ColumnDef<WeeklyEntityRow, unknown>[]>(() => {
    const entityCol: ColumnDef<WeeklyEntityRow, unknown> = {
      accessorKey: "entity",
      header: () => <div className="whitespace-nowrap">Entity</div>,
      cell: ({ row }) => (
        <AppLink
          href={weeklyEntityHref(dimension, row.original.entity)}
          title={row.original.entity}
          className="block max-w-[155px] truncate font-bold text-[var(--accent)] hover:underline"
        >
          {row.original.entity}
        </AppLink>
      ),
    };

    const weekTotalGroup: ColumnDef<WeeklyEntityRow, unknown> = {
      id: "week_total",
      header: () => (
        <div className="w-full text-center text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)] whitespace-nowrap">
          Week Total
        </div>
      ),
      columns: [
        {
          accessorKey: "total_ofd",
          header: () => <div className="w-full text-center whitespace-nowrap">OFD</div>,
          meta: { numeric: true },
          cell: ({ getValue }) => (
            <div className="text-center font-mono-num text-[11.5px] font-medium">
              {fmtInt(getValue() as number)}
            </div>
          ),
        },
        {
          accessorKey: "total_fwd_ei",
          header: () => <div className="w-full text-center whitespace-nowrap">Fwd EI</div>,
          meta: { numeric: true },
          cell: ({ getValue }) => (
            <div className="flex justify-center">
              <EiBadge value={getValue() as number | null} threshold={FWD_EI_THRESHOLD} />
            </div>
          ),
        },
        {
          accessorKey: "total_ofp",
          header: () => <div className="w-full text-center whitespace-nowrap">OFP</div>,
          meta: { numeric: true },
          cell: ({ getValue }) => (
            <div className="text-center font-mono-num text-[11.5px] font-medium">
              {fmtInt(getValue() as number)}
            </div>
          ),
        },
        {
          accessorKey: "total_rev_ei",
          header: () => <div className="w-full text-center whitespace-nowrap">Rev EI</div>,
          meta: { numeric: true },
          cell: ({ getValue }) => (
            <div className="flex justify-center">
              <EiBadge value={getValue() as number | null} threshold={REV_EI_THRESHOLD} />
            </div>
          ),
        },
      ],
    };

    const statusCol: ColumnDef<WeeklyEntityRow, unknown> = {
      accessorKey: "breach_status",
      header: () => <div className="w-full text-center whitespace-nowrap">Status</div>,
      cell: ({ row }) => {
        const st = row.original.breach_status;
        const trend = row.original.trend_dir;
        const breachDays = row.original.breach_days ?? 0;
        const fwdBreachDays = row.original.fwd_breach_days ?? 0;
        const revBreachDays = row.original.rev_breach_days ?? 0;
        const activeDays = row.original.active_days ?? 0;

        let badgeCls =
          "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-muted)]";
        let label = "OK";

        if (st === "chronic") {
          badgeCls = "border-[var(--rose-border)] bg-[var(--rose-soft)] text-[var(--rose)]";
          label = breachDays > 0 ? `Chronic · ${breachDays}d` : "Chronic";
        } else if (st === "new_breach") {
          badgeCls = "border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--amber)]";
          label = "New Breach";
        } else if (st === "recovered") {
          badgeCls =
            "border-[var(--emerald-border)] bg-[var(--emerald-soft)] text-[var(--emerald)]";
          label = "Recovered";
        }

        const tooltip = `Fwd breach: ${fwdBreachDays}d · Rev breach: ${revBreachDays}d · Active: ${activeDays}d`;

        return (
          <div className="flex justify-center">
            <span
              title={tooltip}
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-bold ${badgeCls}`}
            >
              {label}
              {trend === "worsening" && (
                <ArrowUpRight className="h-3 w-3 shrink-0 text-[var(--rose)]" aria-label="Worsening" />
              )}
              {trend === "improving" && (
                <ArrowDownRight className="h-3 w-3 shrink-0 text-[var(--emerald)]" aria-label="Improving" />
              )}
              {trend === "stable" && (
                <ArrowRight className="h-2.5 w-2.5 shrink-0 opacity-60" aria-label="Stable" />
              )}
            </span>
          </div>
        );
      },
    };

    const dayCols: ColumnDef<WeeklyEntityRow, unknown>[] = daysMeta.map((day, idx) => {
      const dayDate = resolveDayDate(day);
      const dayName = resolveDayName(day, idx);
      const shortDate = resolveDayShortDate(day);
      const hasData = day.has_data !== false;

      return {
        id: `day_${dayDate || `${dayName}_${idx}`}`,
        accessorFn: (row) => {
          if (!hasData) return undefined;
          const cell = resolveDayCell(row, day);
          if (!cell) return undefined;
          if (metric === "rev_ei") return cell.rev_task_per_1k ?? undefined;
          if (metric === "tasks") return cell.total_tasks;
          return cell.fwd_task_per_1k ?? undefined;
        },
        sortUndefined: "last",
        header: () => (
          <div
            className={`mx-auto flex flex-col items-center justify-center text-center leading-tight whitespace-nowrap ${
              !hasData ? "text-[var(--ink-faint)] opacity-65" : ""
            }`}
            title={
              !hasData
                ? `${dayName}${dayDate ? ` ${formatShortMonthDay(dayDate)}` : ""} — Not yet ingested`
                : `${dayName}${dayDate ? ` ${formatShortMonthDay(dayDate)}` : ""}`
            }
          >
            <span className="text-[10.5px] font-bold">{dayName}</span>
            <span className="mt-0.5 font-mono-num text-[10px] font-medium text-[var(--ink-faint)]">
              {shortDate}
            </span>
          </div>
        ),
        meta: { numeric: true },
        cell: ({ row }) => {
          if (!hasData) {
            return (
              <div className="flex justify-center">
                <span className="text-[var(--ink-faint)] opacity-55">—</span>
              </div>
            );
          }
          const cell = resolveDayCell(row.original, day);
          if (!cell) {
            return (
              <div className="flex justify-center">
                <span className="text-[var(--ink-faint)] opacity-60">—</span>
              </div>
            );
          }

          const tooltip = `Fwd: ${fmtInt(cell.forward_task)} / OFD ${fmtInt(cell.ofd)} (EI ${formatEi(
            cell.fwd_task_per_1k
          )}) · Rev: ${fmtInt(cell.reverse_task)} / OFP ${fmtInt(cell.ofp)} (EI ${formatEi(
            cell.rev_task_per_1k
          )})`;

          if (metric === "fwd_ei") {
            return (
              <div title={tooltip} className="flex justify-center">
                <EiBadge value={cell.fwd_task_per_1k} threshold={FWD_EI_THRESHOLD} />
              </div>
            );
          }
          if (metric === "rev_ei") {
            return (
              <div title={tooltip} className="flex justify-center">
                <EiBadge value={cell.rev_task_per_1k} threshold={REV_EI_THRESHOLD} />
              </div>
            );
          }
          if (metric === "tasks") {
            return (
              <div title={tooltip} className="flex justify-center">
                <span className="font-mono-num text-[11.5px] font-bold text-[var(--ink-primary)]">
                  {fmtInt(cell.total_tasks)}
                </span>
              </div>
            );
          }
          return (
            <div title={tooltip} className="flex flex-col items-center gap-0.5 leading-none">
              <div className="inline-flex items-center gap-1">
                <span className="w-2.5 text-[9px] font-bold text-[var(--ink-faint)]">F</span>
                <EiBadge value={cell.fwd_task_per_1k} threshold={FWD_EI_THRESHOLD} />
              </div>
              <div className="inline-flex items-center gap-1">
                <span className="w-2.5 text-[9px] font-bold text-[var(--ink-faint)]">R</span>
                <EiBadge value={cell.rev_task_per_1k} threshold={REV_EI_THRESHOLD} />
              </div>
            </div>
          );
        },
      };
    });

    return [entityCol, weekTotalGroup, statusCol, ...dayCols];
  }, [dimension, metric, daysMeta]);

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
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <PageHeader
          title="Weekly Matrix"
          subtitle="This week's daily hub health (Sun–Sat). Compare day-by-day EI and spot chronic, new, or recovered hubs."
        />
        <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1 text-[11.5px] font-semibold font-mono-num text-[var(--ink-secondary)] shadow-2xs whitespace-nowrap">
          <CalendarDays className="h-3.5 w-3.5 text-[var(--accent)]" />
          <span>{weekSpanPillText}</span>
        </div>
      </div>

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
                  onClick={() => setDimension(d.id as Dimension)}
                  className={`rounded px-2.5 py-1 cursor-pointer ${
                    dimension === d.id
                      ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs"
                      : "text-[var(--ink-muted)]"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>

            {/* Metric & Min Volume switchers */}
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
                    onClick={() => setMetric(m.id as MetricMode)}
                    className={`rounded px-2 py-1 cursor-pointer ${
                      metric === m.id
                        ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs"
                        : "text-[var(--ink-muted)]"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <div className="inline-flex rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 text-[11px] font-semibold">
                {[
                  { v: 0, label: "All Vol" },
                  {
                    v: 100,
                    label: metric === "rev_ei" ? "≥100 OFP" : metric === "fwd_ei" ? "≥100 OFD" : "≥100 Vol",
                  },
                  {
                    v: 500,
                    label: metric === "rev_ei" ? "≥500 OFP" : metric === "fwd_ei" ? "≥500 OFD" : "≥500 Vol",
                  },
                ].map((opt) => (
                  <button
                    key={opt.v}
                    type="button"
                    onClick={() => setMinVol(opt.v as 0 | 100 | 500)}
                    className={`rounded px-2 py-1 cursor-pointer ${
                      minVol === opt.v
                        ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs"
                        : "text-[var(--ink-muted)]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Breach Status Chips (server-side exact counts) */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 border-t border-[var(--border-soft)]">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {chipItems.map((c) => {
                const isActive = breachChip === c.id;
                const text =
                  typeof c.count === "number" ? `${c.label} (${fmtInt(c.count)})` : c.label;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setBreachChip(c.id)}
                    className={`rounded-full border px-2.5 py-0.5 font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                      isActive
                        ? chipActiveClass(c.id)
                        : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    {text}
                  </button>
                );
              })}
            </div>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setBreachChip("all");
                  setMinVol(0);
                  setDraftQuery("");
                  setDebouncedQuery("");
                }}
                className="cursor-pointer text-[11px] font-semibold text-[var(--accent)] hover:underline whitespace-nowrap"
              >
                Reset filters
              </button>
            )}
          </div>
        </SectionCard>
      </ErrorBoundary>

      <ErrorBoundary name="Weekly Matrix Table">
        <SectionCard
          title={`Daily Hub Ledger (${fmtInt(totalCount)})`}
          subtitle={weekSpanPillText}
          className="relative"
          bodyClassName="p-0"
        >
          <LoadingOverlay active={isInitialLoading} message="Loading Sun–Sat daily hub health..." />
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
            data={rows}
            columns={columns}
            stickyFirstCol
            maxHeightClass="max-h-[560px]"
            loading={isInitialLoading}
            fetching={isFetching && !isLoadingMore}
            emptyText="No entities match the selected filters for this week."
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
