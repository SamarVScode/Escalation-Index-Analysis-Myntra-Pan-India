import { z } from "zod";

export const FWD_EI_THRESHOLD = 2.49;
export const REV_EI_THRESHOLD = 6.1;

// ── Dates ──────────────────────────────────────────────────────────────────
export const DateRowSchema = z.object({
  report_date: z.string(),
  status: z.string().optional().default("done"),
  dc_view_rows: z.number().optional(),
  agent_view_rows: z.number().optional(),
  dexter_view_rows: z.number().optional(),
  task_per_1k_rows: z.number().optional(),
  dexter_task_per_1k_rows: z.number().optional(),
  dexter_cat3_rows: z.number().optional(),
  raw_data_rows: z.number().optional(),
  gsheet_url: z.string().nullable().optional(),
  created_at: z.string().optional(),
});

export const DatesResponseSchema = z.object({
  success: z.boolean().optional().default(true),
  count: z.number().optional().default(0),
  dates: z.array(DateRowSchema).default([]),
});

// ── Filters ────────────────────────────────────────────────────────────────
export const FiltersResponseSchema = z.object({
  success: z.boolean().optional().default(true),
  regions: z.array(z.string()).default([]),
  als: z.array(z.string()).default([]),
  cls: z.array(z.string()).default([]),
  source_dcs: z.array(z.string()).default([]),
  dexters: z.array(z.string()).default([]),
  categories: z.array(z.string()).default([]),
  data_statuses: z.array(z.string()).default([]),
  statuses: z.array(z.string()).default([]),
});

// ── Summary & Hierarchies ──────────────────────────────────────────────────
export const SummaryKpiSchema = z.object({
  total_ofd: z.number().default(0),
  total_forward_task: z.number().default(0),
  fwd_task_per_1k: z.number().nullable().default(null),
  total_ofp: z.number().default(0),
  total_reverse_task: z.number().default(0),
  rev_task_per_1k: z.number().nullable().default(null),
  total_tasks: z.number().default(0),
  total_cat3_tasks: z.number().optional().default(0),
  imd_count: z.number().optional(),
  pndwh_count: z.number().optional(),
  unique_source_dcs: z.number().optional().default(0),
  unique_dexters: z.number().optional().default(0),
  dates_count: z.number().optional().default(0),
  start_date: z.string().optional(),
  end_date: z.string().optional(),
});

export const RegionRowSchema = z.object({
  region: z.string(),
  ofd: z.number().default(0),
  forward_task: z.number().default(0),
  fwd_task_per_1k: z.number().nullable().default(null),
  ofp: z.number().default(0),
  reverse_task: z.number().default(0),
  rev_task_per_1k: z.number().nullable().default(null),
  total_tasks: z.number().default(0),
  imd_count: z.number().optional(),
  pndwh_count: z.number().optional(),
  dexter_count: z.number().optional().default(0),
  source_dc_count: z.number().optional().default(0),
  top_category_3: z.string().nullable().optional(),
  top_category_count: z.number().optional().default(0),
});

export const CLRowSchema = z.object({
  cl: z.string(),
  regions: z.array(z.string()).default([]),
  al_count: z.number().optional().default(0),
  source_dc_count: z.number().optional().default(0),
  dexter_count: z.number().optional().default(0),
  ofd: z.number().default(0),
  forward_task: z.number().default(0),
  fwd_task_per_1k: z.number().nullable().default(null),
  ofp: z.number().default(0),
  reverse_task: z.number().default(0),
  rev_task_per_1k: z.number().nullable().default(null),
  total_tasks: z.number().default(0),
  imd_count: z.number().optional(),
  pndwh_count: z.number().optional(),
  top_category_3: z.string().nullable().optional(),
  top_category_count: z.number().optional().default(0),
});

export const ALRowSchema = z.object({
  al: z.string(),
  cl: z.string().default("Unassigned"),
  regions: z.array(z.string()).default([]),
  source_dc_count: z.number().optional().default(0),
  dexter_count: z.number().optional().default(0),
  ofd: z.number().default(0),
  forward_task: z.number().default(0),
  fwd_task_per_1k: z.number().nullable().default(null),
  ofp: z.number().default(0),
  reverse_task: z.number().default(0),
  rev_task_per_1k: z.number().nullable().default(null),
  total_tasks: z.number().default(0),
  imd_count: z.number().optional(),
  pndwh_count: z.number().optional(),
  top_category_3: z.string().nullable().optional(),
  top_category_count: z.number().optional().default(0),
});

export const SourceDCRowSchema = z.object({
  source_dc: z.string(),
  region: z.string().default("Unassigned"),
  al: z.string().default("Unassigned"),
  cl: z.string().default("Unassigned"),
  ofd: z.number().default(0),
  forward_task: z.number().default(0),
  ofp: z.number().default(0),
  reverse_task: z.number().default(0),
  fwd_task_per_1k: z.number().nullable().default(null),
  rev_task_per_1k: z.number().nullable().default(null),
  total_tasks: z.number().default(0),
  imd_count: z.number().optional(),
  pndwh_count: z.number().optional(),
  dexter_count: z.number().optional().default(0),
  child_dexter_count: z.number().optional(),
  top_category_3: z.string().nullable().optional(),
  top_category_count: z.number().optional().default(0),
});

export const DexterRowSchema = z.object({
  dexter: z.string(),
  source_dc: z.string().default("Unassigned"),
  region: z.string().default("Unassigned"),
  city: z.string().nullable().optional().default(""),
  al: z.string().default("Unassigned"),
  cl: z.string().default("Unassigned"),
  data_status: z.string().default("OK"),
  is_parent_dc: z.boolean().optional(),
  ofd: z.number().default(0),
  forward_task: z.number().default(0),
  ofp: z.number().default(0),
  reverse_task: z.number().default(0),
  fwd_task_per_1k: z.number().nullable().default(null),
  rev_task_per_1k: z.number().nullable().default(null),
  total_tasks: z.number().default(0),
  imd_count: z.number().optional(),
  pndwh_count: z.number().optional(),
  top_category_3: z.string().nullable().optional(),
  top_category_count: z.number().optional().default(0),
});

export const Cat3RowSchema = z.object({
  category_3: z.string(),
  leg: z.string().default("FORWARD"),
  is_delayed: z.boolean().optional(),
  task_count: z.number().default(0),
  share_pct: z.number().default(0),
  dexter_count: z.number().optional().default(0),
});

// ── Period EI Matrix (Today / Yesterday / This Week) ───────────────────────
export const PeriodEiCellSchema = z.object({
  ofd: z.number().optional().default(0),
  fwd: z.number().default(0),
  ofp: z.number().optional().default(0),
  rev: z.number().default(0),
  total: z.number().optional(),
  imd_count: z.number().default(0),
  pndwh_count: z.number().default(0),
  delayed_3bd_count: z.number().optional().default(0),
  fwd_ei: z.number().nullable().optional().default(null),
  rev_ei: z.number().nullable().optional().default(null),
});

export const PeriodEiEntitySchema = z.object({
  today: PeriodEiCellSchema.optional(),
  yesterday: PeriodEiCellSchema.optional(),
  this_week: PeriodEiCellSchema.optional(),
});

export const TopAgentRowSchema = z.object({
  rank: z.number().default(0),
  casper_fhr_id: z.string().default("NA"),
  agent_name: z.string(),
  source_dc: z.string().optional().default(""),
  dexter: z.string().optional().default(""),
  ofd: z.number().optional().default(0),
  ofp: z.number().optional().default(0),
  forward_task: z.number().default(0),
  fwd_task_per_1k: z.number().nullable().optional().default(null),
  reverse_task: z.number().default(0),
  rev_task_per_1k: z.number().nullable().optional().default(null),
  total_task: z.number().default(0),
  imd_count: z.number().optional(),
  pndwh_count: z.number().optional(),
  share_pct: z.number().default(0),
  top_category_3: z.string().nullable().optional(),
  top_category_count: z.number().optional().default(0),
  period_ei: PeriodEiEntitySchema.optional(),
});

export const TopAgentsResponseSchema = z.object({
  success: z.boolean().optional().default(true),
  count: z.number().default(0),
  rows: z.array(TopAgentRowSchema).default([]),
});

export const DailyTrendRowSchema = z.object({
  report_date: z.string(),
  ofd: z.number().default(0),
  forward_task: z.number().default(0),
  ofp: z.number().default(0),
  reverse_task: z.number().default(0),
  cat3_tasks: z.number().optional().default(0),
  imd_count: z.number().optional(),
  pndwh_count: z.number().optional(),
  delayed_3bd_count: z.number().optional(),
  fwd_task_per_1k: z.number().nullable().default(null),
  rev_task_per_1k: z.number().nullable().default(null),
  total_tasks: z.number().default(0),
});

export const WeeklyTrendRowSchema = z.object({
  week_key: z.string(),
  week_label: z.string(),
  start_date: z.string().optional(),
  end_date: z.string().optional(),
  days_count: z.number().default(0),
  ofd: z.number().default(0),
  forward_task: z.number().default(0),
  ofp: z.number().default(0),
  reverse_task: z.number().default(0),
  cat3_tasks: z.number().optional().default(0),
  fwd_task_per_1k: z.number().nullable().default(null),
  rev_task_per_1k: z.number().nullable().default(null),
  total_tasks: z.number().default(0),
});

export const MonthlyTrendRowSchema = z.object({
  month_key: z.string(),
  month_label: z.string(),
  start_date: z.string().optional(),
  end_date: z.string().optional(),
  days_count: z.number().default(0),
  ofd: z.number().default(0),
  forward_task: z.number().default(0),
  ofp: z.number().default(0),
  reverse_task: z.number().default(0),
  cat3_tasks: z.number().optional().default(0),
  fwd_task_per_1k: z.number().nullable().default(null),
  rev_task_per_1k: z.number().nullable().default(null),
  total_tasks: z.number().default(0),
});

export const RegionDailyRowSchema = DailyTrendRowSchema.extend({
  region: z.string(),
});

export const Cat3DailyTrendRowSchema = z.object({
  report_date: z.string(),
  counts: z.record(z.string(), z.number()).default({}),
});

export const EscalationSummarySchema = z.object({
  success: z.boolean().optional().default(true),
  summary: SummaryKpiSchema,
  by_region: z.array(RegionRowSchema).default([]),
  by_cl: z.array(CLRowSchema).default([]),
  by_al: z.array(ALRowSchema).default([]),
  by_source_dc: z.array(SourceDCRowSchema).default([]),
  by_dexter: z.array(DexterRowSchema).default([]),
  by_category_3: z.array(Cat3RowSchema).default([]),
  daily_trend: z.array(DailyTrendRowSchema).default([]),
  weekly_trend: z.array(WeeklyTrendRowSchema).default([]),
  monthly_trend: z.array(MonthlyTrendRowSchema).default([]),
  region_daily_trend: z.array(RegionDailyRowSchema).default([]),
  cat3_daily_trend: z.array(Cat3DailyTrendRowSchema).default([]),
});

// ── Matrix ─────────────────────────────────────────────────────────────────
export const MatrixRowSchema = z.object({
  entity: z.string(),
  meta: z.record(z.string(), z.unknown()).optional().default({}),
  counts: z.record(z.string(), z.number()).default({}),
  total: z.number().default(0),
});

export const MatrixResponseSchema = z.object({
  success: z.boolean().optional().default(true),
  dimension: z.string(),
  columns: z.array(z.string()).default([]),
  rows: z.array(MatrixRowSchema).default([]),
  col_totals: z.record(z.string(), z.number()).default({}),
  grand_total: z.number().default(0),
});

// ── Scoped Trend ───────────────────────────────────────────────────────────
export const ScopedTrendResponseSchema = z.object({
  success: z.boolean().optional().default(true),
  daily_trend: z.array(DailyTrendRowSchema).default([]),
  weekly_trend: z.array(WeeklyTrendRowSchema).default([]),
  monthly_trend: z.array(MonthlyTrendRowSchema).default([]),
  by_category_3: z.array(Cat3RowSchema).default([]),
  cat3_daily_trend: z.array(Cat3DailyTrendRowSchema).default([]),
});

// ── Weekly Matrix ──────────────────────────────────────────────────────────
export const WeeklyWeekMetaSchema = z.object({
  week_key: z.string(),
  week_label: z.string(),
  short_label: z.string(),
  start_date: z.string(),
  end_date: z.string(),
  days_count: z.number().default(0),
  calendar_days: z.number().optional().default(7),
});

export const WeeklyDayMetaSchema = z.object({
  date: z.string().optional(),
  report_date: z.string().optional(),
  day_key: z.string().optional(),
  day_name: z.string().default(""),
  short_label: z.string().optional(),
  short_date: z.string().optional(),
  day_num: z.union([z.number(), z.string()]).optional(),
  label: z.string().optional(),
  has_data: z.boolean().optional().default(true),
  is_future: z.boolean().optional(),
});

export const WeeklyChipCountsSchema = z.object({
  all: z.number().optional().default(0),
  chronic: z.number().optional().default(0),
  new_breach: z.number().optional().default(0),
  new: z.number().optional(),
  recovered: z.number().optional().default(0),
  worsening: z.number().optional().default(0),
  high_fwd: z.number().optional().default(0),
  high_rev: z.number().optional().default(0),
});

export const WeeklyCellSchema = z.object({
  date: z.string().optional(),
  day_name: z.string().optional(),
  has_data: z.boolean().optional(),
  ofd: z.number().default(0),
  forward_task: z.number().default(0),
  fwd_task_per_1k: z.number().nullable().default(null),
  ofp: z.number().default(0),
  reverse_task: z.number().default(0),
  rev_task_per_1k: z.number().nullable().default(null),
  total_tasks: z.number().default(0),
});

export const WeeklyEntityRowSchema = z.object({
  entity: z.string(),
  dexter: z.string().optional(),
  source_dc: z.string().optional(),
  region: z.string().optional(),
  regions: z.array(z.string()).optional().default([]),
  city: z.string().nullable().optional(),
  al: z.string().optional(),
  cl: z.string().optional(),
  data_status: z.string().optional(),
  source_dc_count: z.number().optional().default(0),
  dexter_count: z.number().optional().default(0),
  total_ofd: z.number().default(0),
  total_forward_task: z.number().default(0),
  total_fwd_ei: z.number().nullable().default(null),
  total_ofp: z.number().default(0),
  total_reverse_task: z.number().default(0),
  total_rev_ei: z.number().nullable().default(null),
  total_tasks: z.number().default(0),
  fwd_breach_weeks: z.number().default(0),
  rev_breach_weeks: z.number().default(0),
  breach_weeks: z.number().default(0),
  fwd_breach_days: z.number().optional().default(0),
  rev_breach_days: z.number().optional().default(0),
  breach_days: z.number().optional().default(0),
  active_days: z.number().optional().default(0),
  wow_fwd_delta: z.number().nullable().default(null),
  wow_rev_delta: z.number().nullable().default(null),
  trend_dir: z.string().default("flat"),
  breach_status: z.string().default("healthy"),
  weeks: z.record(z.string(), WeeklyCellSchema.nullable()).optional().default({}),
  days: z.record(z.string(), WeeklyCellSchema.nullable()).optional().default({}),
});

export const HubWeeklyResponseSchema = z.object({
  success: z.boolean().optional().default(true),
  dimension: z.string(),
  mode: z.string().optional(),
  anchor_date: z.string().nullable().optional(),
  week_start: z.string().optional(),
  week_end: z.string().optional(),
  week_label: z.string().optional(),
  ingested_days: z.number().optional(),
  weeks: z.array(WeeklyWeekMetaSchema).optional().default([]),
  days: z.array(WeeklyDayMetaSchema).optional().default([]),
  chip_counts: WeeklyChipCountsSchema.optional(),
  summary: SummaryKpiSchema.optional(),
  rows: z.array(WeeklyEntityRowSchema).default([]),
  total_count: z.number().optional(),
  offset: z.number().optional(),
  limit: z.number().optional(),
  has_more: z.boolean().optional(),
});

// ── Raw Tickets & Hub Detail ───────────────────────────────────────────────
export const RawTicketRowSchema = z.object({
  id: z.union([z.number(), z.string()]).optional(),
  report_date: z.string().nullable().optional(),
  category_3: z.string().nullable().optional(),
  t_created_date: z.string().nullable().optional(),
  leg_flag: z.string().nullable().optional(),
  rev_tracking_no: z.string().nullable().optional(),
  fwd_tracking_no: z.string().nullable().optional(),
  final_tracking_no: z.string().nullable().optional(),
  status_status: z.string().nullable().optional(),
  source_dc: z.string().nullable().optional(),
  region: z.string().nullable().optional(),
  al: z.string().nullable().optional(),
  cl: z.string().nullable().optional(),
  dexter: z.string().nullable().optional(),
  city: z.string().nullable().optional(),
  agent_name: z.string().nullable().optional(),
  casper_fhr_id: z.string().nullable().optional(),
});

export const RawSearchResponseSchema = z.object({
  success: z.boolean().optional().default(true),
  count: z.number().default(0),
  total_count: z.number().default(0),
  rows: z.array(RawTicketRowSchema).default([]),
});

export const HubDetailResponseSchema = z.object({
  success: z.boolean().optional().default(true),
  dexter: z.string(),
  hub: z.object({
    dexter: z.string(),
    source_dc: z.string().default("Unassigned"),
    region: z.string().default("Unassigned"),
    city: z.string().nullable().optional().default(""),
    al: z.string().default("Unassigned"),
    cl: z.string().default("Unassigned"),
    data_status: z.string().default("OK"),
    is_parent_dc: z.boolean().optional(),
  }),
  summary: SummaryKpiSchema,
  daily_trend: z.array(DailyTrendRowSchema).default([]),
  weekly_trend: z.array(WeeklyTrendRowSchema).optional().default([]),
  by_category_3: z.array(Cat3RowSchema).default([]),
  top_agents: z.array(TopAgentRowSchema).default([]),
  raw_rows: z.array(RawTicketRowSchema).default([]),
  raw_count: z.number().optional().default(0),
});

export const SourceDCDetailResponseSchema = z.object({
  success: z.boolean().optional().default(true),
  source_dc: z.string(),
  meta: z.object({
    source_dc: z.string().default(""),
    region: z.string().optional().default(""),
    city: z.string().nullable().optional().default(""),
    al: z.string().optional().default("Unassigned"),
    cl: z.string().optional().default("Unassigned"),
    child_dexter_count: z.number().optional(),
  }),
  summary: SummaryKpiSchema,
  daily_trend: z.array(DailyTrendRowSchema).default([]),
  weekly_trend: z.array(WeeklyTrendRowSchema).default([]),
  by_category_3: z.array(Cat3RowSchema).default([]),
  dexters: z.array(z.object({
    dexter: z.string(),
    source_dc: z.string().default(""),
    region: z.string().optional().default(""),
    city: z.string().nullable().optional().default(""),
    data_status: z.string().optional().default("OK"),
    is_parent_dc: z.boolean().optional(),
    ofd: z.number().default(0),
    forward_task: z.number().default(0),
    fwd_task_per_1k: z.number().nullable().default(null),
    ofp: z.number().default(0),
    reverse_task: z.number().default(0),
    rev_task_per_1k: z.number().nullable().default(null),
    total_tasks: z.number().default(0),
    imd_count: z.number().optional().default(0),
    pndwh_count: z.number().optional().default(0),
  })).default([]),
  top_agents: z.array(TopAgentRowSchema).default([]),
  raw_rows: z.array(RawTicketRowSchema).default([]),
  raw_count: z.number().optional().default(0),
});

// ── Agents (60d Rollup) ────────────────────────────────────────────────────
export const AgentPeriodStatSchema = z.object({
  forward_task: z.number().default(0),
  reverse_task: z.number().default(0),
  total_task: z.number().default(0),
});

export const AgentPeriodMetaSchema = z.object({
  period_key: z.string(),
  period_label: z.string(),
  short_label: z.string(),
  start_date: z.string(),
  end_date: z.string(),
  days_count: z.number().default(1),
  forward_task: z.number().default(0),
  reverse_task: z.number().default(0),
  total_task: z.number().default(0),
  agent_count: z.number().default(0),
});

export const AgentHierarchyNodeSchema = z.object({
  name: z.string().optional(),
  region: z.string().optional(),
  regions: z.array(z.string()).optional().default([]),
  cl: z.string().optional(),
  al: z.string().optional(),
  source_dc: z.string().optional(),
  dexter: z.string().optional(),
  city: z.string().optional(),
  cl_count: z.number().optional().default(0),
  al_count: z.number().optional().default(0),
  source_dc_count: z.number().optional().default(0),
  dexter_count: z.number().optional().default(0),
  agent_count: z.number().default(0),
  ofd: z.number().optional().default(0),
  ofp: z.number().optional().default(0),
  fwd_task_per_1k: z.number().nullable().optional().default(null),
  rev_task_per_1k: z.number().nullable().optional().default(null),
  forward_task: z.number().default(0),
  reverse_task: z.number().default(0),
  total_task: z.number().default(0),
  imd_count: z.number().optional(),
  pndwh_count: z.number().optional(),
  avg_per_agent: z.number().default(0),
  top_category_3: z.string().nullable().optional(),
  top_category_count: z.number().optional().default(0),
  cat3_counts: z.record(z.number()).optional().default({}),
  periods: z.record(AgentPeriodStatSchema).optional().default({}),
});

export const AgentCat3SummarySchema = z.object({
  category_3: z.string(),
  leg: z.string().default("FORWARD"),
  task_count: z.number().default(0),
  share_pct: z.number().default(0),
  agent_count: z.number().optional().default(0),
  dexter_count: z.number().optional().default(0),
  source_dc_count: z.number().optional().default(0),
});

export const AgentEntityRowSchema = z.object({
  casper_fhr_id: z.string(),
  agent_name: z.string(),
  region: z.string().default("Unassigned"),
  cl: z.string().default("Unassigned"),
  al: z.string().default("Unassigned"),
  source_dc: z.string().default("Unassigned"),
  dc: z.string().default("Unassigned"),
  ofd: z.number().optional().default(0),
  ofp: z.number().optional().default(0),
  fwd_task_per_1k: z.number().nullable().optional().default(null),
  rev_task_per_1k: z.number().nullable().optional().default(null),
  active_days: z.number().default(1),
  forward_task: z.number().default(0),
  reverse_task: z.number().default(0),
  total_task: z.number().default(0),
  imd_count: z.number().optional(),
  pndwh_count: z.number().optional(),
  top_category_3: z.string().nullable().optional(),
  top_category_count: z.number().optional().default(0),
  cat3_counts: z.record(z.number()).optional().default({}),
  periods: z.record(AgentPeriodStatSchema).optional().default({}),
  period_ei: PeriodEiEntitySchema.optional(),
});

export const AgentAnalyticsResponseSchema = z.object({
  success: z.boolean().optional().default(true),
  granularity: z.enum(["daily", "weekly"]).default("daily"),
  summary: z.object({
    total_agents: z.number().default(0),
    total_unique_agents: z.number().optional().default(0),
    total_ofd: z.number().optional().default(0),
    total_ofp: z.number().optional().default(0),
    agent_matched_ofd: z.number().optional().default(0),
    agent_matched_ofp: z.number().optional().default(0),
    fwd_task_per_1k: z.number().nullable().optional().default(null),
    rev_task_per_1k: z.number().nullable().optional().default(null),
    total_forward_task: z.number().default(0),
    total_reverse_task: z.number().default(0),
    total_tasks: z.number().default(0),
    imd_count: z.number().optional().default(0),
    pndwh_count: z.number().optional().default(0),
    delayed_3bd_count: z.number().optional(),
    avg_tasks_per_agent: z.number().default(0),
    unique_regions: z.number().optional().default(0),
    unique_cls: z.number().optional().default(0),
    unique_als: z.number().optional().default(0),
    unique_source_dcs: z.number().optional().default(0),
    unique_dexters: z.number().optional().default(0),
    dates_count: z.number().optional().default(0),
    start_date: z.string().nullable().optional(),
    end_date: z.string().nullable().optional(),
  }),
  periods: z.array(AgentPeriodMetaSchema).default([]),
  pan_india: AgentHierarchyNodeSchema.nullable().optional(),
  by_region: z.array(AgentHierarchyNodeSchema).default([]),
  by_cl: z.array(AgentHierarchyNodeSchema).default([]),
  by_al: z.array(AgentHierarchyNodeSchema).default([]),
  by_source_dc: z.array(AgentHierarchyNodeSchema).default([]),
  by_dexter: z.array(AgentHierarchyNodeSchema).default([]),
  by_category_3: z.array(AgentCat3SummarySchema).default([]),
  agents: z.array(AgentEntityRowSchema).default([]),
  total_count: z.number().optional(),
  offset: z.number().optional(),
  limit: z.number().optional(),
  has_more: z.boolean().optional(),
  period_meta: z.record(z.string(), z.object({ start: z.string(), end: z.string() })).optional(),
});

export const AgentDetailResponseSchema = z.object({
  success: z.boolean().optional().default(true),
  agent: z.object({
    casper_fhr_id: z.string().default("NA"),
    agent_name: z.string().default("Unknown"),
    dexter: z.string().default(""),
    source_dc: z.string().default(""),
    region: z.string().default(""),
    city: z.string().nullable().optional().default(""),
    al: z.string().default("Unassigned"),
    cl: z.string().default("Unassigned"),
  }),
  summary: z.object({
    total_ofd: z.number().default(0),
    total_forward_task: z.number().default(0),
    fwd_task_per_1k: z.number().nullable().default(null),
    total_ofp: z.number().default(0),
    total_reverse_task: z.number().default(0),
    rev_task_per_1k: z.number().nullable().default(null),
    total_tasks: z.number().default(0),
    total_cat3_tasks: z.number().optional().default(0),
    imd_count: z.number().optional().default(0),
    pndwh_count: z.number().optional().default(0),
    active_days: z.number().optional().default(0),
    dates_count: z.number().optional().default(0),
  }),
  daily_trend: z.array(DailyTrendRowSchema).default([]),
  weekly_trend: z.array(WeeklyTrendRowSchema).default([]),
  by_category_3: z.array(Cat3RowSchema).default([]),
  raw_rows: z.array(RawTicketRowSchema).default([]),
  raw_count: z.number().optional().default(0),
});

// ── Category 3 Detail ──────────────────────────────────────────────────────
export const Cat3DimRowSchema = z.object({
  region: z.string().optional(),
  cl: z.string().optional(),
  al: z.string().optional(),
  source_dc: z.string().optional(),
  dexter: z.string().optional(),
  city: z.string().nullable().optional().default(""),
  regions: z.array(z.string()).optional().default([]),
  cl_count: z.number().optional().default(0),
  al_count: z.number().optional().default(0),
  source_dc_count: z.number().optional().default(0),
  dexter_count: z.number().optional().default(0),
  task_count: z.number().default(0),
  ofd: z.number().optional().default(0),
  ofp: z.number().optional().default(0),
  ei_per_1k: z.number().nullable().optional().default(null),
  share_pct: z.number().default(0),
});

export const Cat3DetailDailySchema = z.object({
  report_date: z.string(),
  task_count: z.number().default(0),
  ofd: z.number().optional().default(0),
  ofp: z.number().optional().default(0),
  ei_per_1k: z.number().nullable().optional().default(null),
});

export const Category3DetailResponseSchema = z.object({
  success: z.boolean().optional().default(true),
  category_3: z.string(),
  leg: z.string().default("FORWARD"),
  is_delayed: z.boolean().optional().default(false),
  summary: z.object({
    task_count: z.number().default(0),
    share_pct: z.number().default(0),
    total_all_tasks: z.number().default(0),
    total_ofd: z.number().default(0),
    total_ofp: z.number().default(0),
    ei_per_1k: z.number().nullable().optional().default(null),
    region_count: z.number().default(0),
    cl_count: z.number().default(0),
    al_count: z.number().default(0),
    source_dc_count: z.number().default(0),
    dexter_count: z.number().default(0),
    agent_count: z.number().default(0),
    dates_count: z.number().default(0),
  }),
  daily_trend: z.array(Cat3DetailDailySchema).default([]),
  by_region: z.array(Cat3DimRowSchema).default([]),
  by_cl: z.array(Cat3DimRowSchema).default([]),
  by_al: z.array(Cat3DimRowSchema).default([]),
  by_source_dc: z.array(Cat3DimRowSchema).default([]),
  by_dexter: z.array(Cat3DimRowSchema).default([]),
  top_agents: z.array(TopAgentRowSchema).default([]),
  raw_rows: z.array(RawTicketRowSchema).default([]),
  raw_count: z.number().optional().default(0),
});

export const PeriodEiMatrixResponseSchema = z.object({
  success: z.boolean().optional().default(true),
  anchor_date: z.string().nullable().optional(),
  ingest_version: z.string().nullable().optional(),
  periods: z.record(z.string(), z.object({ start: z.string(), end: z.string() })).optional().default({}),
  network: PeriodEiEntitySchema.optional().default({}),
  by_region: z.record(z.string(), PeriodEiEntitySchema).optional().default({}),
  by_cl: z.record(z.string(), PeriodEiEntitySchema).optional().default({}),
  by_al: z.record(z.string(), PeriodEiEntitySchema).optional().default({}),
  by_source_dc: z.record(z.string(), PeriodEiEntitySchema).optional().default({}),
  by_dexter: z.record(z.string(), PeriodEiEntitySchema).optional().default({}),
  by_agent: z.record(z.string(), PeriodEiEntitySchema).optional().default({}),
});

// ── Agent Disciplinary Actions ─────────────────────────────────────────────
export const AgentActionTypeSchema = z.enum([
  "trained",
  "verbal_warning",
  "written_warning",
  "termination",
]);

export const AGENT_ACTION_META: Record<
  z.infer<typeof AgentActionTypeSchema>,
  { label: string; shortLabel: string; maxCount: number }
> = {
  trained: { label: "Trained", shortLabel: "Trained", maxCount: 1 },
  verbal_warning: { label: "Verbal Warning", shortLabel: "Verbal", maxCount: 3 },
  written_warning: { label: "Written Warning", shortLabel: "Written", maxCount: 1 },
  termination: { label: "Termination", shortLabel: "Terminated", maxCount: 1 },
};

export const AgentActionRecordSchema = z.object({
  id: z.number().nullable().optional(),
  casper_fhr_id: z.string().default("NA"),
  agent_name: z.string().optional().default(""),
  region: z.string().optional().default("Unassigned"),
  cl: z.string().optional().default("Unassigned"),
  al: z.string().optional().default("Unassigned"),
  source_dc: z.string().optional().default("Unassigned"),
  dc: z.string().optional().default(""),
  action_type: AgentActionTypeSchema,
  action_step: z.number().default(1),
  remark: z.string().default(""),
  action_date: z.string(),
  week_key: z.string(),
  week_label: z.string(),
  week_fwd_tasks: z.number().optional().default(0),
  week_rev_tasks: z.number().optional().default(0),
  week_imd_count: z.number().optional().default(0),
  week_pndwh_count: z.number().optional().default(0),
  week_delayed_3bd_count: z.number().optional().default(0),
  week_fwd_ei: z.number().nullable().optional().default(null),
  week_rev_ei: z.number().nullable().optional().default(null),
  taken_by: z.string().nullable().optional().default(null),
  created_at: z.string().nullable().optional(),
});

export const AgentActionSummaryEntrySchema = z.object({
  count: z.number().default(0),
  counts_by_type: z.record(z.string(), z.number()).optional().default({}),
  latest: AgentActionRecordSchema.nullable().optional().default(null),
  previous: AgentActionRecordSchema.nullable().optional().default(null),
});

export const AgentActionsSummaryResponseSchema = z.object({
  success: z.boolean().optional().default(true),
  by_agent: z.record(z.string(), AgentActionSummaryEntrySchema).optional().default({}),
});

export const AgentActionTimelineResponseSchema = z.object({
  success: z.boolean().optional().default(true),
  count: z.number().optional().default(0),
  counts_by_type: z.record(z.string(), z.number()).optional().default({}),
  actions: z.array(AgentActionRecordSchema).optional().default([]),
});

export const CreateAgentActionResponseSchema = z.object({
  success: z.boolean().optional().default(true),
  action: AgentActionRecordSchema,
  summary: AgentActionSummaryEntrySchema.optional(),
});

// ── Inferred Types ─────────────────────────────────────────────────────────
export type DateRow = z.infer<typeof DateRowSchema>;
export type FiltersMeta = z.infer<typeof FiltersResponseSchema>;
export type SummaryKpi = z.infer<typeof SummaryKpiSchema>;
export type RegionRow = z.infer<typeof RegionRowSchema>;
export type CLRow = z.infer<typeof CLRowSchema>;
export type ALRow = z.infer<typeof ALRowSchema>;
export type SourceDCRow = z.infer<typeof SourceDCRowSchema>;
export type DexterRow = z.infer<typeof DexterRowSchema>;
export type Cat3Row = z.infer<typeof Cat3RowSchema>;
export type TopAgentRow = z.infer<typeof TopAgentRowSchema>;
export type SourceDCDetailResponse = z.infer<typeof SourceDCDetailResponseSchema>;
export type DailyTrendRow = z.infer<typeof DailyTrendRowSchema>;
export type WeeklyTrendRow = z.infer<typeof WeeklyTrendRowSchema>;
export type MonthlyTrendRow = z.infer<typeof MonthlyTrendRowSchema>;
export type RegionDailyRow = z.infer<typeof RegionDailyRowSchema>;
export type Cat3DailyTrendRow = z.infer<typeof Cat3DailyTrendRowSchema>;
export type EscalationSummary = z.infer<typeof EscalationSummarySchema>;
export type MatrixResponse = z.infer<typeof MatrixResponseSchema>;
export type ScopedTrendResponse = z.infer<typeof ScopedTrendResponseSchema>;
export type HubWeeklyResponse = z.infer<typeof HubWeeklyResponseSchema>;
export type WeeklyDayMeta = z.infer<typeof WeeklyDayMetaSchema>;
export type WeeklyCell = z.infer<typeof WeeklyCellSchema>;
export type WeeklyChipCounts = z.infer<typeof WeeklyChipCountsSchema>;
export type WeeklyEntityRow = z.infer<typeof WeeklyEntityRowSchema>;
export type RawTicketRow = z.infer<typeof RawTicketRowSchema>;
export type RawSearchResponse = z.infer<typeof RawSearchResponseSchema>;
export type HubDetailResponse = z.infer<typeof HubDetailResponseSchema>;
export type AgentPeriodMeta = z.infer<typeof AgentPeriodMetaSchema>;
export type AgentHierarchyNode = z.infer<typeof AgentHierarchyNodeSchema>;
export type AgentCat3Summary = z.infer<typeof AgentCat3SummarySchema>;
export type AgentEntityRow = z.infer<typeof AgentEntityRowSchema>;
export type AgentAnalyticsResponse = z.infer<typeof AgentAnalyticsResponseSchema>;
export type AgentDetailResponse = z.infer<typeof AgentDetailResponseSchema>;
export type Cat3DimRow = z.infer<typeof Cat3DimRowSchema>;
export type Category3DetailResponse = z.infer<typeof Category3DetailResponseSchema>;
export type PeriodEiCell = z.infer<typeof PeriodEiCellSchema>;
export type PeriodEiEntity = z.infer<typeof PeriodEiEntitySchema>;
export type PeriodEiMatrixResponse = z.infer<typeof PeriodEiMatrixResponseSchema>;
export type AgentActionType = z.infer<typeof AgentActionTypeSchema>;
export type AgentActionRecord = z.infer<typeof AgentActionRecordSchema>;
export type AgentActionSummaryEntry = z.infer<typeof AgentActionSummaryEntrySchema>;
export type AgentActionsSummaryResponse = z.infer<typeof AgentActionsSummaryResponseSchema>;
export type AgentActionTimelineResponse = z.infer<typeof AgentActionTimelineResponseSchema>;
export type CreateAgentActionResponse = z.infer<typeof CreateAgentActionResponseSchema>;
