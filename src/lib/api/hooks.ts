"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AgentActionsSummaryResponseSchema,
  AgentActionTimelineResponseSchema,
  AgentAnalyticsResponseSchema,
  AgentDetailResponseSchema,
  Category3DetailResponseSchema,
  CreateAgentActionResponseSchema,
  DatesResponseSchema,
  EscalationSummarySchema,
  FiltersResponseSchema,
  HubDetailResponseSchema,
  HubWeeklyResponseSchema,
  MatrixResponseSchema,
  PeriodEiMatrixResponseSchema,
  RawSearchResponseSchema,
  ScopedTrendResponseSchema,
  SourceDCDetailResponseSchema,
  TopAgentsResponseSchema,
  type AgentActionType,
} from "@/lib/contracts/escalation";
import type { z } from "zod";
import { fetchEscJson, postEscJson, type QueryParams } from "./client";
import { makeSessionCacheKey, readSessionCache, writeSessionCache } from "./sessionCache";

const DAILY_STALE_TIME = Infinity;
const DAILY_GC_TIME = 24 * 60 * 60_000;

async function fetchEscJsonCached<T>(
  endpoint: string,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  params: QueryParams,
  signal?: AbortSignal
): Promise<T> {
  const cacheKey = makeSessionCacheKey(endpoint, params);
  const cached = readSessionCache<unknown>(cacheKey);
  // Entries written to sessionStorage were already Zod-validated on fetch; do a fast shape check only
  if (
    cached !== undefined &&
    cached !== null &&
    typeof cached === "object" &&
    !Array.isArray(cached) &&
    (cached as { success?: unknown }).success !== false
  ) {
    return cached as T;
  }
  const fresh = await fetchEscJson(endpoint, schema, params, signal);
  writeSessionCache(cacheKey, fresh);
  return fresh;
}

export interface HealthStatusPayload {
  ok: boolean;
  sleeping?: boolean;
  status: number;
  upstreamUrl: string;
  apiKeyConfigured: boolean;
  latencyMs: number;
  error?: string;
}

export function useHealthStatus() {
  return useQuery<HealthStatusPayload>({
    queryKey: ["esc", "health"],
    queryFn: async () => {
      try {
        const res = await fetch("/api/health", {
          cache: "no-store",
          signal: AbortSignal.timeout(15_000),
        });
        const data = (await res.json().catch(() => null)) as HealthStatusPayload | null;
        if (!data || typeof data !== "object" || typeof data.ok !== "boolean") {
          return {
            ok: false,
            sleeping: true,
            status: res.status,
            upstreamUrl: "",
            apiKeyConfigured: false,
            latencyMs: 0,
            error: `Invalid health response (HTTP ${res.status})`,
          };
        }
        return data;
      } catch (err) {
        return {
          ok: false,
          sleeping: true,
          status: 0,
          upstreamUrl: "",
          apiKeyConfigured: false,
          latencyMs: 0,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    },
    staleTime: 30_000,
    refetchInterval: (query) => (query.state.data?.ok ? 180_000 : 3_000),
    retry: false,
  });
}

export function useIngestedDates(limit = 60) {
  return useQuery({
    queryKey: ["esc", "dates", limit],
    queryFn: ({ signal }) => fetchEscJson("e2e-task/dates", DatesResponseSchema, { limit }, signal),
    staleTime: 10 * 60_000,
    gcTime: DAILY_GC_TIME,
  });
}

export function useFiltersMeta(startDate: string, endDate: string, enabled = true) {
  return useQuery({
    queryKey: ["esc", "filters", startDate, endDate],
    queryFn: ({ signal }) =>
      fetchEscJsonCached("e2e-task/filters", FiltersResponseSchema, { start_date: startDate, end_date: endDate }, signal),
    enabled: Boolean(enabled && startDate && endDate),
    staleTime: DAILY_STALE_TIME,
    gcTime: DAILY_GC_TIME,
  });
}

export function usePeriodEiMatrix(
  anchorDate: string,
  includeAgents = false,
  enabled = true,
  scope?: { source_dc?: string; dexter?: string }
) {
  const srcDc = scope?.source_dc || "";
  const dex = scope?.dexter || "";
  return useQuery({
    queryKey: ["esc", "period-ei-matrix", anchorDate, includeAgents, srcDc, dex],
    queryFn: ({ signal }) => {
      const params: QueryParams = {
        anchor_date: anchorDate || undefined,
        include_agents: includeAgents ? true : undefined,
        source_dc: srcDc || undefined,
        dexter: dex || undefined,
      };
      // Skip sessionStorage for multi-MB include_agents payloads (React Query keeps them in RAM)
      return includeAgents
        ? fetchEscJson("e2e-task/period-ei-matrix", PeriodEiMatrixResponseSchema, params, signal)
        : fetchEscJsonCached("e2e-task/period-ei-matrix", PeriodEiMatrixResponseSchema, params, signal);
    },
    enabled: Boolean(enabled),
    staleTime: DAILY_STALE_TIME,
    gcTime: DAILY_GC_TIME,
  });
}

export function useEscalationSummary(startDate: string, endDate: string, enabled = true) {
  return useQuery({
    queryKey: ["esc", "summary", startDate, endDate],
    queryFn: ({ signal }) =>
      fetchEscJsonCached(
        "e2e-task/escalation-summary",
        EscalationSummarySchema,
        { start_date: startDate, end_date: endDate, compact: 1 },
        signal
      ),
    enabled: Boolean(enabled && startDate && endDate),
    staleTime: DAILY_STALE_TIME,
    gcTime: DAILY_GC_TIME,
  });
}

export function useEscalationMatrix(
  dimension: string,
  startDate: string,
  endDate: string,
  enabled = true
) {
  return useQuery({
    queryKey: ["esc", "matrix", dimension, startDate, endDate],
    queryFn: ({ signal }) =>
      fetchEscJsonCached(
        "e2e-task/escalation-matrix",
        MatrixResponseSchema,
        { dimension, start_date: startDate, end_date: endDate },
        signal
      ),
    enabled: Boolean(enabled && dimension && startDate && endDate),
    placeholderData: keepPreviousData,
    staleTime: DAILY_STALE_TIME,
    gcTime: DAILY_GC_TIME,
  });
}

export function useScopedTrend(params: QueryParams, enabled = true, options?: { silent?: boolean }) {
  return useQuery({
    queryKey: ["esc", "trend", params],
    queryFn: ({ signal }) =>
      fetchEscJson("e2e-task/escalation-trend", ScopedTrendResponseSchema, params, signal),
    enabled: Boolean(enabled && params.start_date && params.end_date),
    staleTime: DAILY_STALE_TIME,
    gcTime: DAILY_GC_TIME,
    meta: options?.silent ? { silent: true } : undefined,
  });
}

export function useWeeklyMatrix(params: QueryParams, enabled = true) {
  const hasSearch = Boolean(params.q && String(params.q).trim());
  const offsetNum = Number(params.offset || 0);
  const limitNum = Number(params.limit || 0);
  const useSessionCache = !hasSearch && offsetNum === 0 && limitNum > 0 && limitNum <= 200;
  return useQuery({
    queryKey: ["esc", "weekly", params],
    queryFn: ({ signal }) =>
      useSessionCache
        ? fetchEscJsonCached("e2e-task/escalation-hub-weekly", HubWeeklyResponseSchema, params, signal)
        : fetchEscJson("e2e-task/escalation-hub-weekly", HubWeeklyResponseSchema, params, signal),
    enabled: Boolean(enabled && params.start_date && params.end_date),
    placeholderData: keepPreviousData,
    staleTime: DAILY_STALE_TIME,
    gcTime: DAILY_GC_TIME,
  });
}

export function useHubDetail(dexter: string, startDate: string, endDate: string, rawLimit = 500) {
  return useQuery({
    queryKey: ["esc", "hub-detail", dexter, startDate, endDate, rawLimit],
    queryFn: ({ signal }) =>
      fetchEscJson(
        "e2e-task/escalation-hub-detail",
        HubDetailResponseSchema,
        { dexter, start_date: startDate, end_date: endDate, raw_limit: rawLimit },
        signal
      ),
    enabled: Boolean(dexter && startDate && endDate),
    staleTime: DAILY_STALE_TIME,
    gcTime: DAILY_GC_TIME,
  });
}

export function useSourceDcDetail(sourceDc: string, startDate: string, endDate: string, rawLimit = 500) {
  return useQuery({
    queryKey: ["esc", "source-dc-detail", sourceDc, startDate, endDate, rawLimit],
    queryFn: ({ signal }) =>
      fetchEscJson(
        "e2e-task/source-dc-detail",
        SourceDCDetailResponseSchema,
        { source_dc: sourceDc, start_date: startDate, end_date: endDate, raw_limit: rawLimit },
        signal
      ),
    enabled: Boolean(sourceDc && startDate && endDate),
    staleTime: DAILY_STALE_TIME,
    gcTime: DAILY_GC_TIME,
  });
}

export function useTopAgents(params: QueryParams, enabled = true) {
  return useQuery({
    queryKey: ["esc", "top-agents", params],
    queryFn: ({ signal }) =>
      fetchEscJson("e2e-task/top-agents", TopAgentsResponseSchema, params, signal),
    enabled: Boolean(enabled && (params.source_dc || params.dexter) && params.start_date && params.end_date),
    staleTime: DAILY_STALE_TIME,
    gcTime: DAILY_GC_TIME,
  });
}

export function useRawTicketSearch(params: QueryParams, enabled = false) {
  return useQuery({
    queryKey: ["esc", "raw-search", params],
    queryFn: ({ signal }) =>
      fetchEscJson("e2e-task/raw-search", RawSearchResponseSchema, { ...params }, signal),
    enabled: Boolean(enabled && params.start_date && params.end_date),
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
  });
}

export function useAgentAnalytics(params: QueryParams, enabled = true, options?: { silent?: boolean }) {
  const hasSearch = Boolean(params.q && String(params.q).trim());
  const limitNum = Number(params.limit || 0);
  const skipSessionCache = hasSearch || limitNum > 200;
  return useQuery({
    queryKey: ["esc", "agent-analytics", params],
    queryFn: ({ signal }) =>
      skipSessionCache
        ? fetchEscJson("e2e-task/agent-analytics", AgentAnalyticsResponseSchema, params, signal)
        : fetchEscJsonCached("e2e-task/agent-analytics", AgentAnalyticsResponseSchema, params, signal),
    enabled: Boolean(enabled && params.start_date && params.end_date),
    placeholderData: keepPreviousData,
    staleTime: DAILY_STALE_TIME,
    gcTime: DAILY_GC_TIME,
    meta: options?.silent ? { silent: true } : undefined,
  });
}

export function useCategory3Detail(
  category3: string,
  params: QueryParams,
  enabled = true
) {
  return useQuery({
    queryKey: ["esc", "cat3-detail", category3, params],
    queryFn: ({ signal }) =>
      fetchEscJson(
        "e2e-task/category-3-detail",
        Category3DetailResponseSchema,
        { category_3: category3, ...params },
        signal
      ),
    enabled: Boolean(enabled && category3 && params.start_date && params.end_date),
    staleTime: DAILY_STALE_TIME,
    gcTime: DAILY_GC_TIME,
  });
}

export function useAgentDetail(
  casperFhrId: string,
  agentName: string,
  dc: string | undefined,
  startDate: string,
  endDate: string
) {
  return useQuery({
    queryKey: ["esc", "agent-detail", casperFhrId, agentName, dc || "", startDate, endDate],
    queryFn: ({ signal }) =>
      fetchEscJson(
        "e2e-task/agent-detail",
        AgentDetailResponseSchema,
        {
          casper_fhr_id: casperFhrId,
          agent_name: agentName,
          dc: dc || undefined,
          start_date: startDate,
          end_date: endDate,
        },
        signal
      ),
    enabled: Boolean((casperFhrId || agentName) && startDate && endDate),
    staleTime: DAILY_STALE_TIME,
    gcTime: DAILY_GC_TIME,
  });
}

export interface CreateAgentActionPayload {
  casper_fhr_id: string;
  agent_name: string;
  region?: string;
  cl?: string;
  al?: string;
  source_dc?: string;
  dc?: string;
  action_type: AgentActionType;
  remark: string;
  action_date?: string;
  taken_by?: string;
  week_fwd_tasks?: number;
  week_rev_tasks?: number;
  week_imd_count?: number;
  week_pndwh_count?: number;
  week_delayed_3bd_count?: number;
  week_fwd_ei?: number | null;
  week_rev_ei?: number | null;
}

export function useAgentActionsSummary(
  scope?: { source_dc?: string; dexter?: string },
  enabled = true
) {
  const sourceDc = (scope?.source_dc || "").trim();
  const dexter = (scope?.dexter || "").trim();
  return useQuery({
    queryKey: ["esc", "agent-actions-summary", sourceDc, dexter],
    queryFn: ({ signal }) =>
      fetchEscJson(
        "e2e-task/agent-actions/summary",
        AgentActionsSummaryResponseSchema,
        {
          source_dc: sourceDc || undefined,
          dexter: dexter || undefined,
        },
        signal
      ),
    enabled,
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    meta: { silent: true },
  });
}

export function useAgentActionTimeline(
  params: { casper_fhr_id: string; agent_name: string; dc?: string },
  enabled = true
) {
  const cid = (params.casper_fhr_id || "").trim();
  const name = (params.agent_name || "").trim();
  const dc = (params.dc || "").trim();
  return useQuery({
    queryKey: ["esc", "agent-actions", cid, name, dc],
    queryFn: ({ signal }) =>
      fetchEscJson(
        "e2e-task/agent-actions",
        AgentActionTimelineResponseSchema,
        {
          casper_fhr_id: cid || undefined,
          agent_name: name || undefined,
          dc: dc || undefined,
        },
        signal
      ),
    enabled: Boolean(enabled && (cid || name)),
    staleTime: 30_000,
    gcTime: 10 * 60_000,
  });
}

export function useCreateAgentAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateAgentActionPayload) =>
      postEscJson("e2e-task/agent-actions", CreateAgentActionResponseSchema, payload),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["esc", "agent-actions-summary"] });
      void queryClient.invalidateQueries({
        queryKey: ["esc", "agent-actions"],
        predicate: (q) => {
          const cid = String(q.queryKey[2] || "");
          const name = String(q.queryKey[3] || "");
          const varCid = (variables.casper_fhr_id || "").trim();
          const varName = (variables.agent_name || "").trim();
          return (Boolean(varCid) && cid === varCid) || (Boolean(varName) && name === varName);
        },
      });
    },
  });
}
