import type {
  ALRow,
  CLRow,
  Cat3Row,
  DailyTrendRow,
  DexterRow,
  EscalationSummary,
  MatrixResponse,
  RegionRow,
  ScopedTrendResponse,
  SourceDCRow,
  SummaryKpi,
} from "@/lib/contracts/escalation";
import type { InvariantCheckResult } from "@/lib/diagnostics/store";
import {
  buildMonthlyFromDaily,
  buildWeeklyFromDaily,
  calcWeightedEI,
  isDelayedEntry,
} from "./math";

export interface GlobalFilters {
  region: string;
  cl: string;
  al: string;
  source_dc: string;
  dexter: string;
  leg: string;
  data_status: string;
  category_3: string;
}

export const EMPTY_FILTERS: GlobalFilters = {
  region: "",
  cl: "",
  al: "",
  source_dc: "",
  dexter: "",
  leg: "",
  data_status: "",
  category_3: "",
};

export interface FilteredModel extends EscalationSummary {
  catFilterFallbackUsed: boolean;
  cat3IsApprox: boolean;
  trendIsApprox: boolean;
  usingExactScopedTrend: boolean;
}

function recomputeCat3Shares(rows: Cat3Row[]): Cat3Row[] {
  const total = rows.reduce((a, r) => a + (Number(r.task_count) || 0), 0);
  return rows.map((r) => ({
    ...r,
    share_pct: total > 0 ? Number((((Number(r.task_count) || 0) / total) * 100).toFixed(2)) : 0,
  }));
}

function pickTopCat(catMap: Map<string, number>): { name: string | null; count: number } {
  let best: string | null = null;
  let max = 0;
  catMap.forEach((cnt, name) => {
    if (cnt > max) {
      max = cnt;
      best = name;
    }
  });
  return { name: best, count: max };
}

export function applyFiltersToSummary(
  base: EscalationSummary | undefined,
  filters: GlobalFilters,
  globalQuery: string,
  options?: {
    dexterMatrix?: MatrixResponse;
    scopedTrend?: ScopedTrendResponse;
  }
): FilteredModel | null {
  if (!base) return null;

  const legF = (filters.leg || "").toUpperCase();
  const catF = (filters.category_3 || "").trim();
  const gQuery = (globalQuery || "").trim().toLowerCase();

  let dextersWithCat: Set<string> | null = null;
  let catFilterFallbackUsed = false;
  if (catF) {
    const dm = options?.dexterMatrix;
    if (dm && Array.isArray(dm.rows)) {
      dextersWithCat = new Set<string>();
      for (const r of dm.rows) {
        if (r.counts && Number(r.counts[catF]) > 0) dextersWithCat.add(r.entity);
      }
    } else {
      catFilterFallbackUsed = true;
    }
  }

  const rawDex = (base.by_dexter || []).filter((h) => {
    if (filters.region && h.region !== filters.region) return false;
    if (filters.cl && h.cl !== filters.cl) return false;
    if (filters.al && h.al !== filters.al) return false;
    if (filters.source_dc && h.source_dc !== filters.source_dc) return false;
    if (filters.dexter && h.dexter !== filters.dexter) return false;
    if (filters.data_status && h.data_status !== filters.data_status) return false;
    if (catF) {
      if (dextersWithCat) {
        if (!dextersWithCat.has(h.dexter)) return false;
      } else if (h.top_category_3 !== catF) {
        return false;
      }
    }
    if (gQuery) {
      const hay = [h.dexter, h.source_dc, h.region, h.city, h.al, h.cl, h.top_category_3]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(gQuery)) return false;
    }
    return true;
  });

  const dexRows: DexterRow[] = rawDex.map((h) => {
    const fwd = legF === "REVERSE" ? 0 : Number(h.forward_task) || 0;
    const rev = legF === "FORWARD" ? 0 : Number(h.reverse_task) || 0;
    return {
      ...h,
      forward_task: fwd,
      reverse_task: rev,
      fwd_task_per_1k: calcWeightedEI(fwd, h.ofd),
      rev_task_per_1k: calcWeightedEI(rev, h.ofp),
      total_tasks: fwd + rev,
    };
  });

  const hasSubDCFilter = Boolean(filters.dexter || filters.data_status || catF || gQuery);
  const hasAnySpatialFilter = Boolean(
    filters.region || filters.cl || filters.al || filters.source_dc || hasSubDCFilter
  );

  // Source DCs
  let by_source_dc: SourceDCRow[];
  if (!hasSubDCFilter && Array.isArray(base.by_source_dc) && base.by_source_dc.length) {
    by_source_dc = base.by_source_dc
      .filter((dc) => {
        if (filters.region && dc.region !== filters.region) return false;
        if (filters.cl && dc.cl !== filters.cl) return false;
        if (filters.al && dc.al !== filters.al) return false;
        if (filters.source_dc && dc.source_dc !== filters.source_dc) return false;
        return true;
      })
      .map((dc) => {
        const fwd = legF === "REVERSE" ? 0 : Number(dc.forward_task) || 0;
        const rev = legF === "FORWARD" ? 0 : Number(dc.reverse_task) || 0;
        return {
          ...dc,
          forward_task: fwd,
          reverse_task: rev,
          fwd_task_per_1k: calcWeightedEI(fwd, dc.ofd),
          rev_task_per_1k: calcWeightedEI(rev, dc.ofp),
          total_tasks: fwd + rev,
        };
      });
  } else {
    const dcMap = new Map<
      string,
      SourceDCRow & { cats: Map<string, number>; childCount: number }
    >();
    for (const h of dexRows) {
      const k = h.source_dc || "Unassigned";
      let b = dcMap.get(k);
      if (!b) {
        b = {
          source_dc: k,
          region: h.region || "Unassigned",
          al: h.al || "Unassigned",
          cl: h.cl || "Unassigned",
          ofd: 0,
          forward_task: 0,
          ofp: 0,
          reverse_task: 0,
          fwd_task_per_1k: null,
          rev_task_per_1k: null,
          total_tasks: 0,
          dexter_count: 0,
          childCount: 0,
          top_category_3: null,
          top_category_count: 0,
          cats: new Map(),
        };
        dcMap.set(k, b);
      }
      b.ofd += Number(h.ofd) || 0;
      b.forward_task += h.forward_task;
      b.ofp += Number(h.ofp) || 0;
      b.reverse_task += h.reverse_task;
      b.dexter_count += 1;
      if ((h.dexter || "").toUpperCase() !== k.toUpperCase()) {
        b.childCount += 1;
      }
      if (h.top_category_3 && (Number(h.top_category_count) || 0) > 0) {
        b.cats.set(
          h.top_category_3,
          (b.cats.get(h.top_category_3) || 0) + (Number(h.top_category_count) || 0)
        );
      }
    }
    by_source_dc = Array.from(dcMap.values())
      .map((b) => {
        const top = pickTopCat(b.cats);
        return {
          source_dc: b.source_dc,
          region: b.region,
          al: b.al,
          cl: b.cl,
          ofd: b.ofd,
          forward_task: b.forward_task,
          ofp: b.ofp,
          reverse_task: b.reverse_task,
          fwd_task_per_1k: calcWeightedEI(b.forward_task, b.ofd),
          rev_task_per_1k: calcWeightedEI(b.reverse_task, b.ofp),
          total_tasks: b.forward_task + b.reverse_task,
          dexter_count: b.dexter_count,
          child_dexter_count: b.childCount,
          top_category_3: top.name,
          top_category_count: top.count,
        };
      })
      .sort((a, b) => b.total_tasks - a.total_tasks);
  }

  // ALs
  const alMap = new Map<
    string,
    {
      al: string;
      cl: string;
      regions: Set<string>;
      dcs: Set<string>;
      dexters: Set<string>;
      ofd: number;
      forward_task: number;
      ofp: number;
      reverse_task: number;
      cats: Map<string, number>;
    }
  >();
  for (const h of dexRows) {
    const k = h.al || "Unassigned";
    let b = alMap.get(k);
    if (!b) {
      b = {
        al: k,
        cl: h.cl || "Unassigned",
        regions: new Set(),
        dcs: new Set(),
        dexters: new Set(),
        ofd: 0,
        forward_task: 0,
        ofp: 0,
        reverse_task: 0,
        cats: new Map(),
      };
      alMap.set(k, b);
    }
    if (h.region) b.regions.add(h.region);
    if (h.source_dc) b.dcs.add(h.source_dc);
    b.dexters.add(h.dexter);
    if (hasSubDCFilter) {
      b.ofd += Number(h.ofd) || 0;
      b.forward_task += h.forward_task;
      b.ofp += Number(h.ofp) || 0;
      b.reverse_task += h.reverse_task;
    }
    if (h.top_category_3 && (Number(h.top_category_count) || 0) > 0) {
      b.cats.set(
        h.top_category_3,
        (b.cats.get(h.top_category_3) || 0) + (Number(h.top_category_count) || 0)
      );
    }
  }
  if (!hasSubDCFilter) {
    for (const d of by_source_dc) {
      const k = d.al || "Unassigned";
      const b = alMap.get(k);
      if (b) {
        b.ofd += Number(d.ofd) || 0;
        b.forward_task += d.forward_task;
        b.ofp += Number(d.ofp) || 0;
        b.reverse_task += d.reverse_task;
      }
    }
  }
  const by_al: ALRow[] = Array.from(alMap.values())
    .map((b) => {
      const top = pickTopCat(b.cats);
      return {
        al: b.al,
        cl: b.cl,
        regions: Array.from(b.regions).sort(),
        source_dc_count: b.dcs.size,
        dexter_count: b.dexters.size,
        ofd: b.ofd,
        forward_task: b.forward_task,
        fwd_task_per_1k: calcWeightedEI(b.forward_task, b.ofd),
        ofp: b.ofp,
        reverse_task: b.reverse_task,
        rev_task_per_1k: calcWeightedEI(b.reverse_task, b.ofp),
        total_tasks: b.forward_task + b.reverse_task,
        top_category_3: top.name,
        top_category_count: top.count,
      };
    })
    .sort((a, b) => b.total_tasks - a.total_tasks);

  // CLs
  const clMap = new Map<
    string,
    {
      cl: string;
      regions: Set<string>;
      als: Set<string>;
      dcs: Set<string>;
      dexters: Set<string>;
      ofd: number;
      forward_task: number;
      ofp: number;
      reverse_task: number;
      cats: Map<string, number>;
    }
  >();
  for (const h of dexRows) {
    const k = h.cl || "Unassigned";
    let b = clMap.get(k);
    if (!b) {
      b = {
        cl: k,
        regions: new Set(),
        als: new Set(),
        dcs: new Set(),
        dexters: new Set(),
        ofd: 0,
        forward_task: 0,
        ofp: 0,
        reverse_task: 0,
        cats: new Map(),
      };
      clMap.set(k, b);
    }
    if (h.region) b.regions.add(h.region);
    if (h.al) b.als.add(h.al);
    if (h.source_dc) b.dcs.add(h.source_dc);
    b.dexters.add(h.dexter);
    if (hasSubDCFilter) {
      b.ofd += Number(h.ofd) || 0;
      b.forward_task += h.forward_task;
      b.ofp += Number(h.ofp) || 0;
      b.reverse_task += h.reverse_task;
    }
    if (h.top_category_3 && (Number(h.top_category_count) || 0) > 0) {
      b.cats.set(
        h.top_category_3,
        (b.cats.get(h.top_category_3) || 0) + (Number(h.top_category_count) || 0)
      );
    }
  }
  if (!hasSubDCFilter) {
    for (const d of by_source_dc) {
      const k = d.cl || "Unassigned";
      const b = clMap.get(k);
      if (b) {
        b.ofd += Number(d.ofd) || 0;
        b.forward_task += d.forward_task;
        b.ofp += Number(d.ofp) || 0;
        b.reverse_task += d.reverse_task;
      }
    }
  }
  const by_cl: CLRow[] = Array.from(clMap.values())
    .map((b) => {
      const top = pickTopCat(b.cats);
      return {
        cl: b.cl,
        regions: Array.from(b.regions).sort(),
        al_count: b.als.size,
        source_dc_count: b.dcs.size,
        dexter_count: b.dexters.size,
        ofd: b.ofd,
        forward_task: b.forward_task,
        fwd_task_per_1k: calcWeightedEI(b.forward_task, b.ofd),
        ofp: b.ofp,
        reverse_task: b.reverse_task,
        rev_task_per_1k: calcWeightedEI(b.reverse_task, b.ofp),
        total_tasks: b.forward_task + b.reverse_task,
        top_category_3: top.name,
        top_category_count: top.count,
      };
    })
    .sort((a, b) => b.total_tasks - a.total_tasks);

  // Regions
  const regMap = new Map<
    string,
    {
      region: string;
      dcs: Set<string>;
      dexters: Set<string>;
      ofd: number;
      forward_task: number;
      ofp: number;
      reverse_task: number;
      cats: Map<string, number>;
    }
  >();
  for (const h of dexRows) {
    const k = h.region || "Unassigned";
    let b = regMap.get(k);
    if (!b) {
      b = {
        region: k,
        dcs: new Set(),
        dexters: new Set(),
        ofd: 0,
        forward_task: 0,
        ofp: 0,
        reverse_task: 0,
        cats: new Map(),
      };
      regMap.set(k, b);
    }
    if (h.source_dc) b.dcs.add(h.source_dc);
    b.dexters.add(h.dexter);
    if (hasSubDCFilter) {
      b.ofd += Number(h.ofd) || 0;
      b.forward_task += h.forward_task;
      b.ofp += Number(h.ofp) || 0;
      b.reverse_task += h.reverse_task;
    }
    if (h.top_category_3 && (Number(h.top_category_count) || 0) > 0) {
      b.cats.set(
        h.top_category_3,
        (b.cats.get(h.top_category_3) || 0) + (Number(h.top_category_count) || 0)
      );
    }
  }
  if (!hasSubDCFilter) {
    for (const d of by_source_dc) {
      const k = d.region || "Unassigned";
      const b = regMap.get(k);
      if (b) {
        b.ofd += Number(d.ofd) || 0;
        b.forward_task += d.forward_task;
        b.ofp += Number(d.ofp) || 0;
        b.reverse_task += d.reverse_task;
      }
    }
  }
  const by_region: RegionRow[] = Array.from(regMap.values())
    .map((b) => {
      const top = pickTopCat(b.cats);
      return {
        region: b.region,
        ofd: b.ofd,
        forward_task: b.forward_task,
        fwd_task_per_1k: calcWeightedEI(b.forward_task, b.ofd),
        ofp: b.ofp,
        reverse_task: b.reverse_task,
        rev_task_per_1k: calcWeightedEI(b.reverse_task, b.ofp),
        total_tasks: b.forward_task + b.reverse_task,
        dexter_count: b.dexters.size,
        source_dc_count: b.dcs.size,
        top_category_3: top.name,
        top_category_count: top.count,
      };
    })
    .sort((a, b) => b.total_tasks - a.total_tasks);

  // Scoped trend & Cat-3
  const scopedTrend = options?.scopedTrend;
  let by_category_3: Cat3Row[] = [];
  let cat3IsApprox = false;
  let daily_trend: DailyTrendRow[] | null = null;
  let weekly_trend = base.weekly_trend || [];
  let monthly_trend = base.monthly_trend || [];
  let cat3_daily_trend = base.cat3_daily_trend || [];
  let trendIsApprox = false;
  let usingExactScopedTrend = false;

  if (scopedTrend && Array.isArray(scopedTrend.daily_trend)) {
    usingExactScopedTrend = true;
    daily_trend = scopedTrend.daily_trend.map((r) => {
      const fwd = legF === "REVERSE" ? 0 : Number(r.forward_task) || 0;
      const rev = legF === "FORWARD" ? 0 : Number(r.reverse_task) || 0;
      return {
        ...r,
        forward_task: fwd,
        reverse_task: rev,
        fwd_task_per_1k: calcWeightedEI(fwd, r.ofd),
        rev_task_per_1k: calcWeightedEI(rev, r.ofp),
        total_tasks: fwd + rev,
      };
    });
    weekly_trend = buildWeeklyFromDaily(daily_trend);
    monthly_trend = buildMonthlyFromDaily(daily_trend);

    if (Array.isArray(scopedTrend.by_category_3)) {
      const legCat = new Map<string, string>();
      (base.by_category_3 || []).forEach((c) => legCat.set(c.category_3, c.leg || ""));
      by_category_3 = recomputeCat3Shares(
        scopedTrend.by_category_3.filter((c) => {
          if (!c) return false;
          if (catF && c.category_3 !== catF) return false;
          const lc = String(c.leg || legCat.get(c.category_3) || "").toUpperCase();
          if (legF && lc && lc !== legF) return false;
          return true;
        })
      );
    }
    if (Array.isArray(scopedTrend.cat3_daily_trend)) {
      cat3_daily_trend = scopedTrend.cat3_daily_trend;
    }
  }

  if (!usingExactScopedTrend) {
    if (!hasAnySpatialFilter && !gQuery) {
      by_category_3 = recomputeCat3Shares(
        (base.by_category_3 || []).filter((c) => {
          if (!c) return false;
          if (catF && c.category_3 !== catF) return false;
          if (legF && String(c.leg || "").toUpperCase() !== legF) return false;
          return true;
        })
      );
    } else if (options?.dexterMatrix && Array.isArray(options.dexterMatrix.rows)) {
      const allowedDex = new Set(dexRows.map((h) => h.dexter));
      const catLegLookup = new Map<string, string>();
      (base.by_category_3 || []).forEach((c) => catLegLookup.set(c.category_3, c.leg || "FORWARD"));
      const catAgg = new Map<string, { category_3: string; leg: string; task_count: number; dexters: Set<string> }>();
      for (const mr of options.dexterMatrix.rows) {
        if (!allowedDex.has(mr.entity)) continue;
        Object.entries(mr.counts || {}).forEach(([catName, cnt]) => {
          if (catF && catName !== catF) return;
          const n = Number(cnt) || 0;
          if (n <= 0) return;
          const legVal = catLegLookup.get(catName) || "FORWARD";
          if (legF && legVal.toUpperCase() !== legF) return;
          let b = catAgg.get(catName);
          if (!b) {
            b = { category_3: catName, leg: legVal, task_count: 0, dexters: new Set() };
            catAgg.set(catName, b);
          }
          b.task_count += n;
          b.dexters.add(mr.entity);
        });
      }
      by_category_3 = recomputeCat3Shares(
        Array.from(catAgg.values())
          .map((x) => ({ category_3: x.category_3, leg: x.leg, task_count: x.task_count, share_pct: 0, dexter_count: x.dexters.size }))
          .sort((a, b) => b.task_count - a.task_count)
      );
    } else {
      cat3IsApprox = true;
      const catLegLookup = new Map<string, string>();
      (base.by_category_3 || []).forEach((c) => catLegLookup.set(c.category_3, c.leg || "FORWARD"));
      const approxMap = new Map<string, { category_3: string; leg: string; task_count: number; dexters: Set<string> }>();
      for (const h of dexRows) {
        const cn = h.top_category_3;
        const cnt = Number(h.top_category_count) || 0;
        if (!cn || cnt <= 0) continue;
        if (catF && cn !== catF) continue;
        const legVal = catLegLookup.get(cn) || "FORWARD";
        if (legF && legVal.toUpperCase() !== legF) continue;
        let b = approxMap.get(cn);
        if (!b) {
          b = { category_3: cn, leg: legVal, task_count: 0, dexters: new Set() };
          approxMap.set(cn, b);
        }
        b.task_count += cnt;
        b.dexters.add(h.dexter);
      }
      by_category_3 = recomputeCat3Shares(
        Array.from(approxMap.values())
          .map((x) => ({ category_3: x.category_3, leg: x.leg, task_count: x.task_count, share_pct: 0, dexter_count: x.dexters.size }))
          .sort((a, b) => b.task_count - a.task_count)
      );
    }
  }

  // Summary KPI
  let summary: SummaryKpi;
  if (!hasAnySpatialFilter && base.summary) {
    const bs = base.summary;
    const ofd = Number(bs.total_ofd) || 0;
    const ofp = Number(bs.total_ofp) || 0;
    const fwd = legF === "REVERSE" ? 0 : Number(bs.total_forward_task) || 0;
    const rev = legF === "FORWARD" ? 0 : Number(bs.total_reverse_task) || 0;
    summary = {
      ...bs,
      total_ofd: ofd,
      total_ofp: ofp,
      total_forward_task: fwd,
      total_reverse_task: rev,
      fwd_task_per_1k: calcWeightedEI(fwd, ofd),
      rev_task_per_1k: calcWeightedEI(rev, ofp),
      total_tasks: fwd + rev,
      total_cat3_tasks: by_category_3.reduce((a, c) => a + (Number(c.task_count) || 0), 0),
      unique_source_dcs: by_source_dc.length || bs.unique_source_dcs,
      unique_dexters: dexRows.length || bs.unique_dexters,
    };
  } else {
    const aggSource = !hasSubDCFilter && by_source_dc.length ? by_source_dc : dexRows;
    const ofd = aggSource.reduce((a, r) => a + (Number(r.ofd) || 0), 0);
    const ofp = aggSource.reduce((a, r) => a + (Number(r.ofp) || 0), 0);
    const fwd = aggSource.reduce((a, r) => a + r.forward_task, 0);
    const rev = aggSource.reduce((a, r) => a + r.reverse_task, 0);
    summary = {
      total_ofd: ofd,
      total_forward_task: fwd,
      fwd_task_per_1k: calcWeightedEI(fwd, ofd),
      total_ofp: ofp,
      total_reverse_task: rev,
      rev_task_per_1k: calcWeightedEI(rev, ofp),
      total_tasks: fwd + rev,
      total_cat3_tasks: by_category_3.reduce((a, c) => a + (Number(c.task_count) || 0), 0),
      unique_source_dcs: by_source_dc.length,
      unique_dexters: dexRows.length,
      dates_count: base.summary?.dates_count || 0,
      start_date: base.summary?.start_date,
      end_date: base.summary?.end_date,
    };
  }

  if (!daily_trend) {
    if (
      filters.region &&
      !filters.cl &&
      !filters.al &&
      !filters.source_dc &&
      !hasSubDCFilter &&
      Array.isArray(base.region_daily_trend) &&
      base.region_daily_trend.length
    ) {
      daily_trend = base.region_daily_trend
        .filter((r) => r.region === filters.region)
        .map((r) => {
          const fwd = legF === "REVERSE" ? 0 : Number(r.forward_task) || 0;
          const rev = legF === "FORWARD" ? 0 : Number(r.reverse_task) || 0;
          return {
            report_date: r.report_date,
            ofd: Number(r.ofd) || 0,
            forward_task: fwd,
            ofp: Number(r.ofp) || 0,
            reverse_task: rev,
            cat3_tasks: fwd + rev,
            fwd_task_per_1k: calcWeightedEI(fwd, r.ofd),
            rev_task_per_1k: calcWeightedEI(rev, r.ofp),
            total_tasks: fwd + rev,
          };
        });
      weekly_trend = buildWeeklyFromDaily(daily_trend);
      monthly_trend = buildMonthlyFromDaily(daily_trend);
    } else {
      const baseDays = base.daily_trend || [];
      if (!hasAnySpatialFilter) {
        daily_trend = baseDays.map((r) => {
          const fwd = legF === "REVERSE" ? 0 : Number(r.forward_task) || 0;
          const rev = legF === "FORWARD" ? 0 : Number(r.reverse_task) || 0;
          return {
            ...r,
            forward_task: fwd,
            reverse_task: rev,
            fwd_task_per_1k: calcWeightedEI(fwd, r.ofd),
            rev_task_per_1k: calcWeightedEI(rev, r.ofp),
            total_tasks: fwd + rev,
          };
        });
        weekly_trend = buildWeeklyFromDaily(daily_trend);
        monthly_trend = buildMonthlyFromDaily(daily_trend);
      } else {
        trendIsApprox = true;
        const baseTot = (base.summary?.total_tasks || 1);
        const ratio = Math.min(1, summary.total_tasks / baseTot);
        daily_trend = baseDays.map((r) => {
          const ofd = Math.round((Number(r.ofd) || 0) * ratio);
          const ofp = Math.round((Number(r.ofp) || 0) * ratio);
          const fwd = legF === "REVERSE" ? 0 : Math.round((Number(r.forward_task) || 0) * ratio);
          const rev = legF === "FORWARD" ? 0 : Math.round((Number(r.reverse_task) || 0) * ratio);
          return {
            report_date: r.report_date,
            ofd,
            forward_task: fwd,
            ofp,
            reverse_task: rev,
            cat3_tasks: fwd + rev,
            fwd_task_per_1k: calcWeightedEI(fwd, ofd),
            rev_task_per_1k: calcWeightedEI(rev, ofp),
            total_tasks: fwd + rev,
          };
        });
        weekly_trend = buildWeeklyFromDaily(daily_trend);
        monthly_trend = buildMonthlyFromDaily(daily_trend);
      }
    }
  }

  return {
    success: true,
    summary,
    by_region,
    by_cl,
    by_al,
    by_source_dc,
    by_dexter: dexRows,
    by_category_3,
    daily_trend,
    weekly_trend,
    monthly_trend,
    region_daily_trend: base.region_daily_trend || [],
    cat3_daily_trend,
    catFilterFallbackUsed,
    cat3IsApprox,
    trendIsApprox,
    usingExactScopedTrend,
  };
}

export function runSummaryInvariants(data: EscalationSummary): InvariantCheckResult[] {
  const sumTotal = Number(data.summary?.total_tasks) || 0;
  const regTotal = (data.by_region || []).reduce((a, r) => a + (Number(r.total_tasks) || 0), 0);
  const dcTotal = (data.by_source_dc || []).reduce((a, r) => a + (Number(r.total_tasks) || 0), 0);
  const dexTotal = (data.by_dexter || []).reduce((a, r) => a + (Number(r.total_tasks) || 0), 0);
  const catTotal = (data.by_category_3 || []).reduce((a, r) => a + (Number(r.task_count) || 0), 0);
  const delayedCats = (data.by_category_3 || []).filter(
    (c) => c.is_delayed || isDelayedEntry(c.category_3)
  );
  const delayedBadLeg = delayedCats.filter((c) => String(c.leg || "").toUpperCase() !== "FORWARD");
  const delayedCount = delayedCats.reduce((a, c) => a + (Number(c.task_count) || 0), 0);

  const ofd = Number(data.summary?.total_ofd) || 0;
  const fwd = Number(data.summary?.total_forward_task) || 0;
  const ofp = Number(data.summary?.total_ofp) || 0;
  const rev = Number(data.summary?.total_reverse_task) || 0;
  const weightedFwdEI = calcWeightedEI(fwd, ofd);
  const weightedRevEI = calcWeightedEI(rev, ofp);
  const bogusZeroRateHubs = (data.by_dexter || []).filter(
    (h) => (h.ofd <= 0 && h.fwd_task_per_1k !== null) || (h.ofp <= 0 && h.rev_task_per_1k !== null)
  );
  const revBreachHubs = (data.by_dexter || []).filter((h) => h.rev_task_per_1k !== null && h.rev_task_per_1k > 6.1).length;
  const fwdBreachHubs = (data.by_dexter || []).filter((h) => h.fwd_task_per_1k !== null && h.fwd_task_per_1k > 2.49).length;

  return [
    {
      name: "Region rollup === summary.total_tasks",
      passed: regTotal === sumTotal,
      detail: `${regTotal.toLocaleString()} vs ${sumTotal.toLocaleString()}`,
    },
    {
      name: "Source DC rollup === summary.total_tasks",
      passed: dcTotal === sumTotal,
      detail: `${dcTotal.toLocaleString()} vs ${sumTotal.toLocaleString()}`,
    },
    {
      name: "Dexter rollup === summary.total_tasks",
      passed: dexTotal === sumTotal,
      detail: `${dexTotal.toLocaleString()} vs ${sumTotal.toLocaleString()}`,
    },
    {
      name: "Category 3 sum === summary.total_tasks",
      passed: catTotal === sumTotal,
      detail: `${catTotal.toLocaleString()} vs ${sumTotal.toLocaleString()}`,
    },
    {
      name: "Delayed Delivery counted in Forward",
      passed: delayedBadLeg.length === 0,
      detail:
        delayedBadLeg.length === 0
          ? `${delayedCount.toLocaleString()} delayed tasks included in Forward`
          : `${delayedBadLeg.length} delayed categories not mapped to FORWARD`,
    },
    {
      name: "Weighted Forward EI vs 2.49 SLA check",
      passed: ofd === 0 || weightedFwdEI !== null,
      detail: `Weighted Fwd EI: ${weightedFwdEI === null ? "—" : weightedFwdEI.toFixed(2)} (${fwdBreachHubs} hubs > 2.49)`,
    },
    {
      name: "Weighted Reverse EI vs 6.10 SLA check",
      passed: ofp === 0 || weightedRevEI !== null,
      detail: `Weighted Rev EI: ${weightedRevEI === null ? "—" : weightedRevEI.toFixed(2)} (${revBreachHubs} hubs > 6.10)`,
    },
    {
      name: "Zero-denominator EI safety guard (OFD/OFP = 0)",
      passed: bogusZeroRateHubs.length === 0,
      detail:
        bogusZeroRateHubs.length === 0
          ? "0 finite EI values on zero OFD/OFP hubs"
          : `${bogusZeroRateHubs.length} hubs leaked non-null EI with 0 denominator`,
    },
  ];
}
