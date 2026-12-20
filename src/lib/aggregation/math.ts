import type { DailyTrendRow, MonthlyTrendRow, WeeklyTrendRow } from "@/lib/contracts/escalation";

export type DatePresetKey = "1D" | "1W" | "2W" | "4W" | "MONTH" | "PREV_MONTH";

export function isDelayedEntry(val: unknown): boolean {
  if (!val) return false;
  const s = String(val).trim().toUpperCase();
  return (
    s === "DELAYED_DELIVERY" ||
    s === "DELAYED DELIVERY" ||
    s.includes("DELAYED_DELIVERY") ||
    s.includes("DELAYED DELIVERY") ||
    s.includes("PROMISE DATE CROSSED") ||
    s.includes("PROMISE_DATE_CROSSED")
  );
}

export function isSafetyCat3(catName: unknown): boolean {
  const s = String(catName || "").toLowerCase();
  return /abuse|harassment|children|trespass|racial|religious|physical|verbal|non-official|threat/.test(s);
}

export function calcWeightedEI(tasks: number | null | undefined, volume: number | null | undefined): number | null {
  const t = Number(tasks) || 0;
  const v = Number(volume) || 0;
  if (v <= 0) return null;
  return (t / v) * 1000;
}

export function fmtInt(n: number | null | undefined): string {
  const num = Number(n);
  if (n === null || n === undefined || Number.isNaN(num)) return "0";
  return Math.round(num).toLocaleString("en-IN");
}

export function fmtEI(ei: number | null | undefined): string {
  if (ei === null || ei === undefined || Number.isNaN(Number(ei))) return "—";
  return Number(ei).toFixed(2);
}

export function fmtMrp(val: number | null | undefined): string {
  const n = Number(val);
  if (val === null || val === undefined || Number.isNaN(n)) return "₹0";
  return "₹" + Math.round(n).toLocaleString("en-IN");
}

export function getDefaultD1IstYmd(): string {
  const istNowMs = Date.now() + 5.5 * 60 * 60 * 1000;
  const istYesterday = new Date(istNowMs - 24 * 60 * 60 * 1000);
  return istYesterday.toISOString().slice(0, 10);
}

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function fmtShortYmd(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ""));
  if (!m) return ymd || "—";
  const mon = SHORT_MONTHS[Number(m[2]) - 1] || m[2];
  return `${m[3]} ${mon}`;
}

export function fmtDateSpan(startDate: string, endDate: string): string {
  if (!startDate || !endDate) return "";
  if (startDate === endDate) return fmtShortYmd(startDate);
  return `${fmtShortYmd(startDate)} – ${fmtShortYmd(endDate)}`;
}

/**
 * Exact UTC Mon-Sun / calendar-month date preset range calculator.
 */
export function computeDatePresetRange(
  preset: DatePresetKey,
  anchorYmd: string
): { start: string; end: string } {
  const cleanAnchor = /^\d{4}-\d{2}-\d{2}$/.test(anchorYmd) ? anchorYmd : getDefaultD1IstYmd();
  const parts = cleanAnchor.split("-").map(Number);
  const anchorUtc = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const iso = (d: Date) => d.toISOString().slice(0, 10);

  if (preset === "1D") {
    return { start: cleanAnchor, end: cleanAnchor };
  }

  if (preset === "MONTH") {
    const y = anchorUtc.getUTCFullYear();
    const m = anchorUtc.getUTCMonth();
    return {
      start: iso(new Date(Date.UTC(y, m, 1))),
      end: iso(new Date(Date.UTC(y, m + 1, 0))),
    };
  }

  if (preset === "PREV_MONTH") {
    const y = anchorUtc.getUTCFullYear();
    const m = anchorUtc.getUTCMonth();
    return {
      start: iso(new Date(Date.UTC(y, m - 1, 1))),
      end: iso(new Date(Date.UTC(y, m, 0))),
    };
  }

  // EI Weekly presets: Monday -> Sunday
  const day = anchorUtc.getUTCDay(); // 0=Sun..6=Sat
  const diffToMon = (day + 6) % 7;
  const thisMonday = new Date(anchorUtc.getTime() - diffToMon * 86400000);
  const thisSunday = new Date(thisMonday.getTime() + 6 * 86400000);

  const weeksMap: Record<"1W" | "2W" | "4W", number> = { "1W": 1, "2W": 2, "4W": 4 };
  const nWeeks = weeksMap[preset];
  const startMon = new Date(thisMonday.getTime() - (nWeeks - 1) * 7 * 86400000);
  return { start: iso(startMon), end: iso(thisSunday) };
}

export function buildWeeklyFromDaily(dailyRows: DailyTrendRow[]): WeeklyTrendRow[] {
  const map = new Map<
    string,
    {
      week_key: string;
      week_label: string;
      start_date: string;
      end_date: string;
      days_count: number;
      ofd: number;
      forward_task: number;
      ofp: number;
      reverse_task: number;
      cat3_tasks: number;
    }
  >();

  for (const r of dailyRows || []) {
    if (!r.report_date) continue;
    const d = new Date(r.report_date + "T00:00:00Z");
    if (Number.isNaN(d.getTime())) continue;
    const day = d.getUTCDay();
    const diffToMon = (day + 6) % 7;
    const mon = new Date(d.getTime() - diffToMon * 86400000);
    const sun = new Date(mon.getTime() + 6 * 86400000);
    const monStr = mon.toISOString().slice(0, 10);
    const sunStr = sun.toISOString().slice(0, 10);

    // ISO week number
    const thu = new Date(mon.getTime() + 3 * 86400000);
    const yearStart = new Date(Date.UTC(thu.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil(((thu.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
    const wkKey = `${thu.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
    const lbl = `W${String(weekNo).padStart(2, "0")} (${monStr.slice(5)}..${sunStr.slice(5)})`;

    let bucket = map.get(wkKey);
    if (!bucket) {
      bucket = {
        week_key: wkKey,
        week_label: lbl,
        start_date: monStr,
        end_date: sunStr,
        days_count: 0,
        ofd: 0,
        forward_task: 0,
        ofp: 0,
        reverse_task: 0,
        cat3_tasks: 0,
      };
      map.set(wkKey, bucket);
    }
    bucket.days_count += 1;
    bucket.ofd += Number(r.ofd) || 0;
    bucket.forward_task += Number(r.forward_task) || 0;
    bucket.ofp += Number(r.ofp) || 0;
    bucket.reverse_task += Number(r.reverse_task) || 0;
    bucket.cat3_tasks += Number(r.cat3_tasks) || 0;
  }

  return Array.from(map.values())
    .sort((a, b) => a.week_key.localeCompare(b.week_key))
    .map((w) => ({
      ...w,
      fwd_task_per_1k: calcWeightedEI(w.forward_task, w.ofd),
      rev_task_per_1k: calcWeightedEI(w.reverse_task, w.ofp),
      total_tasks: w.forward_task + w.reverse_task,
    }));
}

export function buildMonthlyFromDaily(dailyRows: DailyTrendRow[]): MonthlyTrendRow[] {
  const map = new Map<
    string,
    {
      month_key: string;
      month_label: string;
      days_count: number;
      ofd: number;
      forward_task: number;
      ofp: number;
      reverse_task: number;
      cat3_tasks: number;
    }
  >();

  for (const r of dailyRows || []) {
    if (!r.report_date || r.report_date.length < 7) continue;
    const mk = r.report_date.slice(0, 7);
    let bucket = map.get(mk);
    if (!bucket) {
      const dt = new Date(mk + "-01T00:00:00Z");
      const mLbl = Number.isNaN(dt.getTime())
        ? mk
        : dt.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
      bucket = {
        month_key: mk,
        month_label: mLbl,
        days_count: 0,
        ofd: 0,
        forward_task: 0,
        ofp: 0,
        reverse_task: 0,
        cat3_tasks: 0,
      };
      map.set(mk, bucket);
    }
    bucket.days_count += 1;
    bucket.ofd += Number(r.ofd) || 0;
    bucket.forward_task += Number(r.forward_task) || 0;
    bucket.ofp += Number(r.ofp) || 0;
    bucket.reverse_task += Number(r.reverse_task) || 0;
    bucket.cat3_tasks += Number(r.cat3_tasks) || 0;
  }

  return Array.from(map.values())
    .sort((a, b) => a.month_key.localeCompare(b.month_key))
    .map((m) => ({
      ...m,
      fwd_task_per_1k: calcWeightedEI(m.forward_task, m.ofd),
      rev_task_per_1k: calcWeightedEI(m.reverse_task, m.ofp),
      total_tasks: m.forward_task + m.reverse_task,
    }));
}
