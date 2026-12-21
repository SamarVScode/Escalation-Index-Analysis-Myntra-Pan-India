import { describe, expect, it } from "vitest";
import {
  buildMonthlyFromDaily,
  buildWeeklyFromDaily,
  calcWeightedEI,
  computeDatePresetRange,
  isDelayedEntry,
  isSafetyCat3,
} from "../src/lib/aggregation/math";
import { applyFiltersToSummary, EMPTY_FILTERS, runSummaryInvariants } from "../src/lib/aggregation/filterEngine";
import { EscalationSummarySchema, type EscalationSummary, type MatrixResponse } from "../src/lib/contracts/escalation";

describe("Escalation Math & Date Presets", () => {
  it("computes 1D, 1W (Sun-Sat), 2W, 4W, MONTH, PREV_MONTH accurately", () => {
    // 2026-12-18 is a Friday -> Sunday 2026-12-13..Saturday 2026-12-19
    expect(computeDatePresetRange("1D", "2026-12-18")).toEqual({ start: "2026-12-18", end: "2026-12-18" });
    expect(computeDatePresetRange("1W", "2026-12-18")).toEqual({ start: "2026-12-13", end: "2026-12-19" });
    expect(computeDatePresetRange("2W", "2026-12-18")).toEqual({ start: "2026-12-06", end: "2026-12-19" });
    expect(computeDatePresetRange("4W", "2026-12-18")).toEqual({ start: "2026-11-22", end: "2026-12-19" });
    expect(computeDatePresetRange("MONTH", "2026-12-18")).toEqual({ start: "2026-12-01", end: "2026-12-31" });
    expect(computeDatePresetRange("PREV_MONTH", "2026-12-18")).toEqual({ start: "2026-11-01", end: "2026-11-30" });
  });

  it("handles leap-year February and Sunday/Saturday week edges", () => {
    // 2024-03-05 -> PREV_MONTH is Feb 2024 (29 days)
    expect(computeDatePresetRange("PREV_MONTH", "2024-03-05")).toEqual({ start: "2024-02-01", end: "2024-02-29" });
    // Sunday 2026-12-20 starts its own week Sun 2026-12-20..Sat 2026-12-26
    expect(computeDatePresetRange("1W", "2026-12-20")).toEqual({ start: "2026-12-20", end: "2026-12-26" });
    // Saturday 2026-12-19 closes Sun 2026-12-13..Sat 2026-12-19
    expect(computeDatePresetRange("1W", "2026-12-19")).toEqual({ start: "2026-12-13", end: "2026-12-19" });
  });

  it("calculates weighted EI and handles zero denominators safely", () => {
    expect(calcWeightedEI(5, 2000)).toBeCloseTo(2.5, 4);
    expect(calcWeightedEI(0, 1000)).toBe(0);
    expect(calcWeightedEI(3, 0)).toBeNull();
    expect(calcWeightedEI(null, 500)).toBe(0);
  });

  it("flags DELAYED_DELIVERY and safety categories cleanly", () => {
    expect(isDelayedEntry("DELAYED_DELIVERY")).toBe(true);
    expect(isDelayedEntry("Delayed Delivery")).toBe(true);
    expect(isDelayedEntry("Promise Date Crossed")).toBe(true);
    expect(isDelayedEntry("Misbehavior")).toBe(false);

    expect(isSafetyCat3("Physical / Verbal Abuse")).toBe(true);
    expect(isSafetyCat3("Fake Remark")).toBe(false);
  });

  it("rolls daily trends into Sun-Sat weeks and calendar months weighted by denominator", () => {
    const daily = [
      { report_date: "2026-12-12", ofd: 500, forward_task: 1, ofp: 50, reverse_task: 0, fwd_task_per_1k: 2, rev_task_per_1k: 0, total_tasks: 1, cat3_tasks: 1 },
      { report_date: "2026-12-13", ofd: 1000, forward_task: 3, ofp: 100, reverse_task: 1, fwd_task_per_1k: 3, rev_task_per_1k: 10, total_tasks: 4, cat3_tasks: 4 },
      { report_date: "2026-12-15", ofd: 1000, forward_task: 1, ofp: 100, reverse_task: 0, fwd_task_per_1k: 1, rev_task_per_1k: 0, total_tasks: 1, cat3_tasks: 1 },
    ];
    const weekly = buildWeeklyFromDaily(daily);
    expect(weekly).toHaveLength(2);
    expect(weekly[0].start_date).toBe("2026-12-06");
    expect(weekly[0].end_date).toBe("2026-12-12");
    expect(weekly[1].start_date).toBe("2026-12-13");
    expect(weekly[1].end_date).toBe("2026-12-19");
    expect(weekly[1].days_count).toBe(2);
    expect(weekly[1].fwd_task_per_1k).toBeCloseTo(2.0, 2); // Weighted (3+1)/(1000+1000)*1000 = 2.0
    expect(weekly[1].rev_task_per_1k).toBeCloseTo(5.0, 2);

    const monthly = buildMonthlyFromDaily(daily);
    expect(monthly).toHaveLength(1);
    expect(monthly[0].month_key).toBe("2026-12");
    expect(monthly[0].fwd_task_per_1k).toBeCloseTo(2.0, 2);
  });
});

describe("Filter Engine & Reconciliation Invariants", () => {
  const sampleBase: EscalationSummary = {
    success: true,
    summary: {
      total_ofd: 3000,
      total_forward_task: 9,
      fwd_task_per_1k: 3,
      total_ofp: 200,
      total_reverse_task: 2,
      rev_task_per_1k: 10,
      total_tasks: 11,
      total_cat3_tasks: 11,
      unique_source_dcs: 2,
      unique_dexters: 2,
      dates_count: 1,
    },
    by_region: [],
    by_cl: [],
    by_al: [],
    by_source_dc: [],
    by_dexter: [
      {
        dexter: "GRM-UBL",
        source_dc: "GRM-HUB",
        region: "North",
        city: "Gurgaon",
        al: "AL One",
        cl: "CL One",
        data_status: "OK",
        ofd: 1000,
        forward_task: 5,
        ofp: 100,
        reverse_task: 1,
        fwd_task_per_1k: 5,
        rev_task_per_1k: 10,
        total_tasks: 6,
        top_category_3: "Incorrectly marked as delivered",
        top_category_count: 5,
      },
      {
        dexter: "BLR-KRM",
        source_dc: "BLR-HUB",
        region: "South",
        city: "Bengaluru",
        al: "AL Two",
        cl: "CL Two",
        data_status: "OK",
        ofd: 2000,
        forward_task: 4,
        ofp: 100,
        reverse_task: 1,
        fwd_task_per_1k: 2,
        rev_task_per_1k: 10,
        total_tasks: 5,
        top_category_3: "DELAYED_DELIVERY",
        top_category_count: 4,
      },
    ],
    by_category_3: [
      { category_3: "Incorrectly marked as delivered", leg: "FORWARD", task_count: 9, share_pct: 81.82, dexter_count: 2 },
      { category_3: "Pickup Issue", leg: "REVERSE", task_count: 2, share_pct: 18.18, dexter_count: 2 },
      { category_3: "DELAYED_DELIVERY", leg: "FORWARD", task_count: 4, share_pct: 0, dexter_count: 1 },
    ],
    daily_trend: [],
    weekly_trend: [],
    monthly_trend: [],
    region_daily_trend: [],
    cat3_daily_trend: [],
  };

  it("validates Zod contract and runs reconciliation invariants cleanly", () => {
    const parsed = EscalationSummarySchema.parse(sampleBase);
    const dexterMatrix: MatrixResponse = {
      success: true,
      dimension: "dexter",
      columns: ["Incorrectly marked as delivered", "Pickup Issue", "DELAYED_DELIVERY"],
      rows: [
        {
          entity: "GRM-UBL",
          meta: {},
          counts: { "Incorrectly marked as delivered": 5, "Pickup Issue": 1 },
          total: 6,
        },
        {
          entity: "BLR-KRM",
          meta: {},
          counts: { "Incorrectly marked as delivered": 4, "Pickup Issue": 1, DELAYED_DELIVERY: 4 },
          total: 9,
        },
      ],
      col_totals: { "Incorrectly marked as delivered": 9, "Pickup Issue": 2, DELAYED_DELIVERY: 4 },
      grand_total: 15,
    };
    const filtered = applyFiltersToSummary(parsed, { ...EMPTY_FILTERS, region: "North" }, "", { dexterMatrix });
    expect(filtered).not.toBeNull();
    expect(filtered!.summary.total_ofd).toBe(1000);
    expect(filtered!.summary.total_forward_task).toBe(5);
    expect(filtered!.summary.fwd_task_per_1k).toBeCloseTo(5.0, 2);
    // DELAYED_DELIVERY should always be excluded
    expect(filtered!.by_category_3.some((c) => isDelayedEntry(c.category_3))).toBe(false);

    const checks = runSummaryInvariants(filtered!);
    expect(checks).toHaveLength(8);
    expect(checks.every((c) => c.passed)).toBe(true);
    const revCheck = checks.find((c) => c.name.includes("Reverse EI"));
    expect(revCheck?.detail).toContain("10.00");
    expect(revCheck?.detail).toContain("1 hubs > 6.10");
  });
});
