"use client";

import React, { createContext, Suspense, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import {
  useEscalationMatrix,
  useEscalationSummary,
  useFiltersMeta,
  useIngestedDates,
  usePeriodEiMatrix,
  useScopedTrend,
} from "@/lib/api/hooks";
import { downloadEscXlsx, type ExportQueueProgress } from "@/lib/api/client";
import {
  clearSessionCache,
  readSessionCacheVersion,
  syncSessionCacheVersion,
} from "@/lib/api/sessionCache";
import {
  applyFiltersToSummary,
  EMPTY_FILTERS,
  runSummaryInvariants,
  type FilteredModel,
  type GlobalFilters,
} from "@/lib/aggregation/filterEngine";
import {
  computeDatePresetRange,
  getDefaultD1IstYmd,
  type DatePresetKey,
} from "@/lib/aggregation/math";
import type { DateRow, FiltersMeta, MatrixResponse, PeriodEiMatrixResponse } from "@/lib/contracts/escalation";
import { diagnosticsStore } from "@/lib/diagnostics/store";
import { useNavigationActions } from "@/components/shell/NavigationProgress";
import { useToast } from "./AppProviders";

export interface PivotModalContext {
  dimension: string;
  entity: string;
  focusCat?: string;
}

export interface AgentDrawerTarget {
  casper_fhr_id?: string;
  agent_name?: string;
  dc?: string;
}

interface WorkspaceContextValue {
  startDate: string;
  endDate: string;
  activePreset: DatePresetKey | "";
  setDateRange: (start: string, end: string, preset?: DatePresetKey | "") => void;
  applyPreset: (preset: DatePresetKey) => void;
  datesList: string[];
  dateRows: DateRow[];
  datesReady: boolean;
  anchorYmd: string;
  periodEiMatrix: PeriodEiMatrixResponse | undefined;
  periodEiLoading: boolean;

  filters: GlobalFilters;
  setFilter: (key: keyof GlobalFilters, value: string) => void;
  clearFilter: (key: keyof GlobalFilters | "_global") => void;
  resetAllFilters: () => void;
  activeFilterCount: number;

  globalQuery: string;
  setGlobalQuery: (q: string) => void;

  filtersMeta: FiltersMeta | undefined;
  cascadingOptions: {
    regions: string[];
    cls: string[];
    als: string[];
    source_dcs: string[];
    dexters: string[];
    data_statuses: string[];
    categories: string[];
  };

  filteredModel: FilteredModel | null;
  allDexters: FilteredModel["by_dexter"];
  summaryLoading: boolean;
  summaryFetching: boolean;
  summaryError: string | null;

  dexterMatrix: MatrixResponse | undefined;
  loadingScopedTrend: boolean;

  drawerDexter: string | null;
  openHubDrawer: (dexter: string) => void;
  closeHubDrawer: () => void;

  drawerAgent: AgentDrawerTarget | null;
  openAgentDrawer: (agent: AgentDrawerTarget) => void;
  closeAgentDrawer: () => void;

  pivotModal: PivotModalContext | null;
  openPivotModal: (ctx: PivotModalContext) => void;
  closePivotModal: () => void;

  diagnosticsOpen: boolean;
  setDiagnosticsOpen: (open: boolean) => void;

  refreshAll: () => Promise<void>;
  exportActiveXlsx: (overrideView?: string, extra?: Record<string, string | number | undefined>) => Promise<void>;
  exportingXlsx: boolean;
  exportQueueProgress: ExportQueueProgress | null;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);
const PreservedQueryContext = createContext<string | null>(null);

export function usePreservedQueryString(): string | null {
  return useContext(PreservedQueryContext);
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return ctx;
}

function WorkspaceProviderInner({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const searchStr = searchParams.toString();
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const { startTransition } = useNavigationActions();

  // Derive date range + filters + drawer from URL cleanly with fallbacks
  const datesQuery = useIngestedDates(60);
  const dateRows = useMemo(() => datesQuery.data?.dates || [], [datesQuery.data?.dates]);
  const datesList = useMemo(() => {
    const done = dateRows.filter((d) => (d.status || "done").toLowerCase() === "done");
    const usable = done.length ? done : dateRows;
    return Array.from(new Set(usable.map((d) => d.report_date.slice(0, 10)).filter(Boolean))).sort();
  }, [dateRows]);

  const anchorYmd = useMemo(() => {
    return datesList.length ? datesList[datesList.length - 1] : getDefaultD1IstYmd();
  }, [datesList]);

  // Auto-invalidate cached daily data when a newer daily ingest date arrives (and sync session cache version)
  const latestIngestedDate = datesList.length ? datesList[datesList.length - 1] : "";
  const lastSeenIngestDateRef = useRef<string | null>(null);
  useEffect(() => {
    if (!latestIngestedDate) return;
    const prevSeen = lastSeenIngestDateRef.current;
    const storedVersion = readSessionCacheVersion();
    const hadStaleStoredVersion = storedVersion !== null && storedVersion !== latestIngestedDate;
    const cleared = syncSessionCacheVersion(latestIngestedDate);
    lastSeenIngestDateRef.current = latestIngestedDate;

    if (prevSeen === null) {
      if (hadStaleStoredVersion) {
        void queryClient.invalidateQueries({
          predicate: (q) => q.queryKey[0] === "esc" && q.queryKey[1] !== "dates" && q.queryKey[1] !== "health",
        });
        showToast(`New daily data detected (${latestIngestedDate}) — refreshing`, "cobalt");
      }
      return;
    }
    if (latestIngestedDate > prevSeen || cleared) {
      if (!cleared) {
        clearSessionCache();
        syncSessionCacheVersion(latestIngestedDate);
      }
      void queryClient.invalidateQueries({
        predicate: (q) => q.queryKey[0] === "esc" && q.queryKey[1] !== "dates" && q.queryKey[1] !== "health",
      });
      showToast(`New daily data detected (${latestIngestedDate}) — refreshing`, "cobalt");
    }
  }, [latestIngestedDate, queryClient, showToast]);

  const default1D = useMemo(() => computeDatePresetRange("1D", anchorYmd), [anchorYmd]);

  const urlStart = searchParams.get("start") || "";
  const urlEnd = searchParams.get("end") || "";
  const urlPreset = (searchParams.get("preset") as DatePresetKey | null) || "";

  // Wait for datesQuery before falling back to today's D-1 when URL omits dates,
  // preventing a double API wave (e.g. 2026-12-27 followed by 2026-12-26).
  const datesReady = Boolean(urlStart && urlEnd) || !datesQuery.isLoading;
  const startDate = urlStart || (datesReady ? default1D.start : "");
  const endDate = urlEnd || (datesReady ? default1D.end : "");
  const activePreset: DatePresetKey | "" = urlPreset || (!urlStart && !urlEnd ? "1D" : "");

  const regionParam = searchParams.get("region") || "";
  const clParam = searchParams.get("cl") || "";
  const alParam = searchParams.get("al") || "";
  const sourceDcParam = searchParams.get("source_dc") || "";
  const dexterParam = searchParams.get("dexter") || "";
  const legParam = searchParams.get("leg") || "";
  const dataStatusParam = searchParams.get("data_status") || "";
  const category3Param = searchParams.get("category_3") || "";

  const filters: GlobalFilters = useMemo(
    () => ({
      region: regionParam,
      cl: clParam,
      al: alParam,
      source_dc: sourceDcParam,
      dexter: dexterParam,
      leg: legParam,
      data_status: dataStatusParam,
      category_3: category3Param,
    }),
    [regionParam, clParam, alParam, sourceDcParam, dexterParam, legParam, dataStatusParam, category3Param]
  );

  const globalQuery = searchParams.get("q") || "";
  const drawerDexter = searchParams.get("hub") || null;
  const agentIdParam = searchParams.get("agent_id") || "";
  const agentNameParam = searchParams.get("agent_name") || "";
  const agentDcParam = searchParams.get("agent_dc") || "";
  const drawerAgent: AgentDrawerTarget | null = useMemo(
    () =>
      agentIdParam || agentNameParam
        ? {
            casper_fhr_id: agentIdParam || undefined,
            agent_name: agentNameParam || undefined,
            dc: agentDcParam || undefined,
          }
        : null,
    [agentIdParam, agentNameParam, agentDcParam]
  );

  const [pivotModal, setPivotModal] = useState<PivotModalContext | null>(null);
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [exportingXlsx, setExportingXlsx] = useState(false);
  const [exportQueueProgress, setExportQueueProgress] = useState<ExportQueueProgress | null>(null);

  // Global keyboard shortcut: Ctrl+Shift+D for Diagnostics
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "d") {
        e.preventDefault();
        setDiagnosticsOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const updateUrlParams = useCallback(
    (mutate: (sp: URLSearchParams) => void, pushHistory = false) => {
      const base =
        typeof window !== "undefined"
          ? window.location.search.replace(/^\?/, "")
          : searchStr;
      const sp = new URLSearchParams(base);
      mutate(sp);
      const qs = sp.toString();
      const curPath = typeof window !== "undefined" ? window.location.pathname : pathname;
      const cur = base ? `${curPath}?${base}` : curPath;
      const target = qs ? `${curPath}?${qs}` : curPath;
      if (target === cur) return;
      if (pushHistory) router.push(target, { scroll: false });
      else router.replace(target, { scroll: false });
    },
    [pathname, router, searchStr]
  );

  const setDateRange = useCallback(
    (start: string, end: string, preset: DatePresetKey | "" = "") => {
      if (start === startDate && end === endDate && preset === activePreset) return;
      const label = preset ? `Loading ${preset} data...` : "Loading date range...";
      startTransition(label, "filter", `${start} → ${end}`);
      updateUrlParams((sp) => {
        if (start) sp.set("start", start);
        else sp.delete("start");
        if (end) sp.set("end", end);
        else sp.delete("end");
        if (preset) sp.set("preset", preset);
        else sp.delete("preset");
      });
    },
    [startDate, endDate, activePreset, startTransition, updateUrlParams]
  );

  const applyPreset = useCallback(
    (preset: DatePresetKey) => {
      const r = computeDatePresetRange(preset, anchorYmd);
      setDateRange(r.start, r.end, preset);
    },
    [anchorYmd, setDateRange]
  );

  const setFilter = useCallback(
    (key: keyof GlobalFilters, value: string) => {
      const clean = value.trim();
      if (clean === filters[key]) return;
      startTransition(
        clean ? `Filtering by ${key.replace(/_/g, " ").toUpperCase()}: ${clean}` : `Clearing ${key.replace(/_/g, " ")} filter...`,
        "filter"
      );
      updateUrlParams((sp) => {
        if (clean) sp.set(key, clean);
        else sp.delete(key);
        // Reset downstream selections cleanly when parent changes
        if (key === "region") {
          sp.delete("cl");
          sp.delete("al");
          sp.delete("source_dc");
          sp.delete("dexter");
        } else if (key === "cl") {
          sp.delete("al");
          sp.delete("source_dc");
          sp.delete("dexter");
        } else if (key === "al") {
          sp.delete("source_dc");
          sp.delete("dexter");
        } else if (key === "source_dc") {
          sp.delete("dexter");
        }
      });
    },
    [filters, startTransition, updateUrlParams]
  );

  const clearFilter = useCallback(
    (key: keyof GlobalFilters | "_global") => {
      if (key === "_global" ? !globalQuery : !filters[key]) return;
      const base =
        typeof window !== "undefined" ? window.location.search.replace(/^\?/, "") : searchStr;
      const curPath = typeof window !== "undefined" ? window.location.pathname : pathname;
      const sp = new URLSearchParams(base);
      if (key === "_global") sp.delete("q");
      else sp.delete(key);
      const qs = sp.toString();
      const cur = base ? `${curPath}?${base}` : curPath;
      const target = qs ? `${curPath}?${qs}` : curPath;
      if (target === cur) return;
      startTransition(
        key === "_global" ? "Clearing search..." : `Clearing ${key.replace(/_/g, " ")} filter...`,
        "filter",
        undefined,
        target
      );
      router.replace(target, { scroll: false });
    },
    [filters, globalQuery, pathname, router, searchStr, startTransition]
  );

  const resetAllFilters = useCallback(() => {
    const hasAny =
      (Object.keys(filters) as (keyof GlobalFilters)[]).some((k) => Boolean(filters[k])) ||
      Boolean(globalQuery);
    if (!hasAny) return;
    startTransition("Resetting all filters...", "filter");
    updateUrlParams((sp) => {
      (Object.keys(EMPTY_FILTERS) as (keyof GlobalFilters)[]).forEach((k) => sp.delete(k));
      sp.delete("q");
    });
  }, [filters, globalQuery, startTransition, updateUrlParams]);

  const setGlobalQuery = useCallback(
    (q: string) => {
      const clean = q.trim();
      if (clean === globalQuery) return;
      startTransition(clean ? `Searching "${clean}"...` : "Clearing search...", "filter");
      updateUrlParams((sp) => {
        if (clean) sp.set("q", clean);
        else sp.delete("q");
      });
    },
    [globalQuery, startTransition, updateUrlParams]
  );

  const openHubDrawer = useCallback(
    (dexter: string) => {
      if (!dexter) return;
      const base =
        typeof window !== "undefined" ? window.location.search.replace(/^\?/, "") : searchStr;
      const curPath = typeof window !== "undefined" ? window.location.pathname : pathname;
      const cur = base ? `${curPath}?${base}` : curPath;
      const sp = new URLSearchParams(base);
      ["hub", "agent_id", "agent_name", "agent_dc"].forEach((k) => sp.delete(k));
      const qs = sp.toString();
      const target = `/dexters/${encodeURIComponent(dexter)}${qs ? `?${qs}` : ""}`;
      if (target === cur) return;
      startTransition(
        `Loading Dexter profile: ${dexter}`,
        "nav",
        "Fetching profile metrics from database...",
        target
      );
      router.push(target);
    },
    [pathname, router, searchStr, startTransition]
  );

  const closeHubDrawer = useCallback(() => undefined, []);

  const openAgentDrawer = useCallback(
    (agent: AgentDrawerTarget) => {
      const cid = (agent.casper_fhr_id || "").trim();
      const aname = (agent.agent_name || "").trim();
      if (!cid && !aname) return;
      const id = cid && cid.toUpperCase() !== "NA" ? cid : aname;
      const base =
        typeof window !== "undefined" ? window.location.search.replace(/^\?/, "") : searchStr;
      const curPath = typeof window !== "undefined" ? window.location.pathname : pathname;
      const cur = base ? `${curPath}?${base}` : curPath;
      const sp = new URLSearchParams(base);
      ["hub", "agent_id", "agent_dc"].forEach((k) => sp.delete(k));
      sp.delete("agent_name");
      if (aname && aname.toUpperCase() !== "NA") sp.set("name", aname);
      if (agent.dc) sp.set("dc", agent.dc.trim());
      const qs = sp.toString();
      const target = `/agents/${encodeURIComponent(id)}${qs ? `?${qs}` : ""}`;
      if (target === cur) return;
      startTransition(
        `Loading Agent profile: ${aname || cid}`,
        "nav",
        "Fetching profile metrics from database...",
        target
      );
      router.push(target);
    },
    [pathname, router, searchStr, startTransition]
  );

  const closeAgentDrawer = useCallback(() => undefined, []);

  const openPivotModal = useCallback((ctx: PivotModalContext) => setPivotModal(ctx), []);
  const closePivotModal = useCallback(() => setPivotModal(null), []);

  // Standalone focused profiles fetch their own detail endpoint and never read Pan-India summary/filters
  const isStandaloneProfile = useMemo(() => {
    if (
      pathname.startsWith("/source-dc/") ||
      pathname.startsWith("/dexters/") ||
      pathname.startsWith("/hubs/") ||
      pathname.startsWith("/cat3/")
    ) {
      return true;
    }
    if (pathname.startsWith("/agents/")) {
      const seg = pathname.slice("/agents/".length).split("/")[0] || "";
      const AGENT_SUBDIRS = new Set(["al", "cl", "dexter", "region", "source-dc"]);
      return Boolean(seg && !AGENT_SUBDIRS.has(seg));
    }
    return false;
  }, [pathname]);

  // Core queries (skipped on standalone focused profiles)
  const filtersQuery = useFiltersMeta(startDate, endDate, !isStandaloneProfile);
  const summaryQuery = useEscalationSummary(startDate, endDate, !isStandaloneProfile);
  const periodEiQuery = usePeriodEiMatrix(anchorYmd, false, datesReady && !isStandaloneProfile);

  // Run reconciliation invariants automatically when base summary arrives
  useEffect(() => {
    if (summaryQuery.data) {
      diagnosticsStore.setInvariants(runSummaryInvariants(summaryQuery.data));
    }
  }, [summaryQuery.data]);

  // Lazy dexter matrix when filtering by category_3 OR spatial+cat3 exactness needed
  const hasAnySpatialFilter = Boolean(
    filters.region || filters.cl || filters.al || filters.source_dc || filters.dexter || filters.data_status
  );
  const needDexterMatrix = Boolean(filters.category_3 || (hasAnySpatialFilter && !globalQuery));
  const dexterMatrixQuery = useEscalationMatrix("dexter", startDate, endDate, needDexterMatrix && Boolean(summaryQuery.data));

  // Lazy exact scoped trend whenever any filter or query is active
  const needScopedTrend = Boolean(
    hasAnySpatialFilter || filters.category_3 || globalQuery
  );
  const scopedTrendQuery = useScopedTrend(
    {
      start_date: startDate,
      end_date: endDate,
      region: filters.region,
      cl: filters.cl,
      al: filters.al,
      source_dc: filters.source_dc,
      dexter: filters.dexter,
      category_3: filters.category_3,
      leg: filters.leg,
      data_status: filters.data_status,
      include_cat3: true,
    },
    needScopedTrend && Boolean(summaryQuery.data)
  );

  const filteredModel = useMemo(() => {
    return applyFiltersToSummary(summaryQuery.data, filters, globalQuery, {
      dexterMatrix: dexterMatrixQuery.data,
      scopedTrend: needScopedTrend ? scopedTrendQuery.data : undefined,
    });
  }, [summaryQuery.data, filters, globalQuery, dexterMatrixQuery.data, needScopedTrend, scopedTrendQuery.data]);

  // Cascading dropdown options computed instantaneously from base summary + filters
  const cascadingOptions = useMemo(() => {
    const baseDex = summaryQuery.data?.by_dexter || [];
    const meta = filtersQuery.data;
    const regions = Array.from(new Set((meta?.regions?.length ? meta.regions : baseDex.map((h) => h.region)).filter(Boolean))).sort();

    const byReg = baseDex.filter((h) => !filters.region || h.region === filters.region);
    const cls = Array.from(new Set(byReg.map((h) => h.cl).filter(Boolean))).sort();

    const byCL = byReg.filter((h) => !filters.cl || h.cl === filters.cl);
    const als = Array.from(new Set(byCL.map((h) => h.al).filter(Boolean))).sort();

    const byAL = byCL.filter((h) => !filters.al || h.al === filters.al);
    const source_dcs = Array.from(new Set(byAL.map((h) => h.source_dc).filter(Boolean))).sort();

    const byDC = byAL.filter((h) => !filters.source_dc || h.source_dc === filters.source_dc);
    const dexters = Array.from(new Set(byDC.map((h) => h.dexter).filter(Boolean))).sort();

    const data_statuses = Array.from(
      new Set((meta?.data_statuses?.length ? meta.data_statuses : baseDex.map((h) => h.data_status)).filter(Boolean))
    ).sort();

    const baseCats = (summaryQuery.data?.by_category_3 || []).map((c) => c.category_3);
    const categories = Array.from(new Set([...(meta?.categories || []), ...baseCats].filter(Boolean))).sort();

    return { regions, cls, als, source_dcs, dexters, data_statuses, categories };
  }, [summaryQuery.data, filtersQuery.data, filters.region, filters.cl, filters.al, filters.source_dc]);

  const activeFilterCount = useMemo(() => {
    let cnt = (Object.keys(filters) as (keyof GlobalFilters)[]).filter((k) => Boolean(filters[k])).length;
    if (globalQuery) cnt += 1;
    return cnt;
  }, [filters, globalQuery]);

  const refreshAll = useCallback(async () => {
    startTransition("Refreshing latest data...", "refresh", "Syncing fresh records from database...");
    showToast("Refreshing data from server...", "cobalt");
    clearSessionCache();
    if (latestIngestedDate) {
      syncSessionCacheVersion(latestIngestedDate);
    }
    await queryClient.invalidateQueries({ queryKey: ["esc"] });
    showToast("Fresh data synced", "emerald");
  }, [latestIngestedDate, queryClient, showToast, startTransition]);

  const exportActiveXlsx = useCallback(
    async (overrideView?: string, extra?: Record<string, string | number | undefined>) => {
      if (!startDate || !endDate) return;
      const seg = (prefix: string) => {
        const raw = pathname.slice(prefix.length).split("/")[0] || "";
        if (!raw) return "";
        try {
          return decodeURIComponent(raw);
        } catch {
          return raw;
        }
      };

      const AGENT_SUBDIRS = new Set(["al", "cl", "dexter", "region", "source-dc", "profile"]);
      let inferredView = overrideView || "overview";
      let isProfileExport = false;
      let scopedExtra: Record<string, string | number | undefined> = {};

      if (!overrideView) {
        if (pathname.startsWith("/regions/")) {
          inferredView = "region_detail";
          isProfileExport = true;
          scopedExtra = { region: seg("/regions/") };
        } else if (pathname.startsWith("/regions")) {
          inferredView = "hierarchy";
        } else if (pathname.startsWith("/cl/")) {
          inferredView = "cl_detail";
          isProfileExport = true;
          scopedExtra = { cl: seg("/cl/") };
        } else if (pathname.startsWith("/cl")) {
          inferredView = "cl";
        } else if (pathname.startsWith("/al/")) {
          inferredView = "al_detail";
          isProfileExport = true;
          scopedExtra = { al: seg("/al/") };
        } else if (pathname.startsWith("/al")) {
          inferredView = "al";
        } else if (pathname.startsWith("/source-dc/")) {
          inferredView = "source_dc_detail";
          isProfileExport = true;
          scopedExtra = { source_dc: seg("/source-dc/") };
        } else if (pathname.startsWith("/source-dc")) {
          inferredView = "source_dc";
        } else if (pathname.startsWith("/dexters/")) {
          inferredView = "hub_detail";
          isProfileExport = true;
          scopedExtra = { dexter: seg("/dexters/") };
        } else if (pathname.startsWith("/dexters")) {
          inferredView = "hubs";
        } else if (pathname.startsWith("/weekly")) {
          inferredView = "weekly";
        } else if (pathname.startsWith("/agents/")) {
          const id = seg("/agents/");
          if (id && !AGENT_SUBDIRS.has(id)) {
            inferredView = "agent_detail";
            isProfileExport = true;
            const nameParam = searchParams.get("name") || "";
            const dcParam = searchParams.get("dc") || "";
            const looksCasper = Boolean(nameParam || /^\d+$/.test(id));
            scopedExtra = {
              casper_fhr_id: looksCasper ? id : undefined,
              agent_name: nameParam || (!looksCasper ? id : undefined),
              dc: dcParam || undefined,
            };
          } else {
            inferredView = "agents";
          }
        } else if (pathname.startsWith("/agents")) {
          inferredView = "agents";
        } else if (pathname.startsWith("/cat3/")) {
          inferredView = "cat3";
          isProfileExport = true;
          scopedExtra = { category_3: seg("/cat3/") };
        } else if (pathname.startsWith("/cat3")) {
          inferredView = "cat3";
        }
      }

      setExportingXlsx(true);
      setExportQueueProgress({ status: "queued", position: 1, ahead: 0, queueLength: 1 });
      try {
        const baseFilters = isProfileExport
          ? {}
          : {
              region: filters.region,
              cl: filters.cl,
              al: filters.al,
              source_dc: filters.source_dc,
              dexter: filters.dexter,
              data_status: filters.data_status,
              category_3: filters.category_3,
              leg: filters.leg,
            };
        const fname = await downloadEscXlsx(
          {
            view: inferredView,
            start_date: startDate,
            end_date: endDate,
            ...baseFilters,
            ...scopedExtra,
            ...extra,
          },
          (progress) => setExportQueueProgress(progress)
        );
        showToast(`Downloaded ${fname}`, "emerald");
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Export failed", "rose");
      } finally {
        setExportingXlsx(false);
        setExportQueueProgress(null);
      }
    },
    [startDate, endDate, pathname, searchParams, filters, showToast]
  );

  const summaryError = summaryQuery.error
    ? summaryQuery.error instanceof Error
      ? summaryQuery.error.message
      : String(summaryQuery.error)
    : null;

  const allDexters = useMemo(() => summaryQuery.data?.by_dexter || [], [summaryQuery.data?.by_dexter]);
  const summaryLoading = summaryQuery.isLoading || (!datesReady && !isStandaloneProfile);
  const summaryFetching = summaryQuery.isFetching || (!datesReady && !isStandaloneProfile);
  const loadingScopedTrend = needScopedTrend && scopedTrendQuery.isFetching;

  const value: WorkspaceContextValue = useMemo(
    () => ({
      startDate,
      endDate,
      activePreset,
      setDateRange,
      applyPreset,
      datesList,
      dateRows,
      datesReady,
      anchorYmd,
      periodEiMatrix: periodEiQuery.data,
      periodEiLoading: periodEiQuery.isLoading,
      filters,
      setFilter,
      clearFilter,
      resetAllFilters,
      activeFilterCount,
      globalQuery,
      setGlobalQuery,
      filtersMeta: filtersQuery.data,
      cascadingOptions,
      filteredModel,
      allDexters,
      summaryLoading,
      summaryFetching,
      summaryError,
      dexterMatrix: dexterMatrixQuery.data,
      loadingScopedTrend,
      drawerDexter,
      openHubDrawer,
      closeHubDrawer,
      drawerAgent,
      openAgentDrawer,
      closeAgentDrawer,
      pivotModal,
      openPivotModal,
      closePivotModal,
      diagnosticsOpen,
      setDiagnosticsOpen,
      refreshAll,
      exportActiveXlsx,
      exportingXlsx,
      exportQueueProgress,
    }),
    [
      startDate,
      endDate,
      activePreset,
      setDateRange,
      applyPreset,
      datesList,
      dateRows,
      datesReady,
      anchorYmd,
      periodEiQuery.data,
      periodEiQuery.isLoading,
      filters,
      setFilter,
      clearFilter,
      resetAllFilters,
      activeFilterCount,
      globalQuery,
      setGlobalQuery,
      filtersQuery.data,
      cascadingOptions,
      filteredModel,
      allDexters,
      summaryLoading,
      summaryFetching,
      summaryError,
      dexterMatrixQuery.data,
      loadingScopedTrend,
      drawerDexter,
      openHubDrawer,
      closeHubDrawer,
      drawerAgent,
      openAgentDrawer,
      closeAgentDrawer,
      pivotModal,
      openPivotModal,
      closePivotModal,
      diagnosticsOpen,
      refreshAll,
      exportActiveXlsx,
      exportingXlsx,
      exportQueueProgress,
    ]
  );

  return (
    <PreservedQueryContext.Provider value={searchStr}>
      <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
    </PreservedQueryContext.Provider>
  );
}

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="p-6 text-xs text-slate-500">Initializing Escalation Workspace...</div>}>
      <WorkspaceProviderInner>{children}</WorkspaceProviderInner>
    </Suspense>
  );
}
