"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  AgentAnalyticsResponseSchema,
  AgentDetailResponseSchema,
  BacklogResponseSchema,
  Category3DetailResponseSchema,
  DatesResponseSchema,
  EscalationSummarySchema,
  FiltersResponseSchema,
  HubDetailResponseSchema,
  HubWeeklyResponseSchema,
  MappingResponseSchema,
  MatrixResponseSchema,
  PeriodEiMatrixResponseSchema,
  RawSearchResponseSchema,
  ScopedTrendResponseSchema,
  SourceDCDetailResponseSchema,
  TopAgentsResponseSchema,
} from "@/lib/contracts/escalation";
import { fetchEscJson, type QueryParams } from "./client";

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
        const res = await fetch("/api/health", { cache: "no-store" });
        return (await res.json()) as HealthStatusPayload;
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
    staleTime: 10_000,
    refetchInterval: (query) => (query.state.data?.ok ? 60_000 : 3_000),
    retry: false,
  });
}

export function useIngestedDates(limit = 60) {
  return useQuery({
    queryKey: ["esc", "dates", limit],
    queryFn: ({ signal }) => fetchEscJson("e2e-task/dates", DatesResponseSchema, { limit }, signal),
    staleTime: 30 * 60_000,
    gcTime: 60 * 60_000,
  });
}

export function useFiltersMeta(startDate: string, endDate: string, enabled = true) {
  return useQuery({
    queryKey: ["esc", "filters", startDate, endDate],
    queryFn: ({ signal }) =>
      fetchEscJson("e2e-task/filters", FiltersResponseSchema, { start_date: startDate, end_date: endDate }, signal),
    enabled: Boolean(enabled && startDate && endDate),
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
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
    queryFn: ({ signal }) =>
      fetchEscJson(
        "e2e-task/period-ei-matrix",
        PeriodEiMatrixResponseSchema,
        {
          anchor_date: anchorDate || undefined,
          include_agents: includeAgents ? true : undefined,
          source_dc: srcDc || undefined,
          dexter: dex || undefined,
        },
        signal
      ),
    enabled: Boolean(enabled),
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
  });
}

export function useEscalationSummary(startDate: string, endDate: string, enabled = true) {
  return useQuery({
    queryKey: ["esc", "summary", startDate, endDate],
    queryFn: ({ signal }) =>
      fetchEscJson(
        "e2e-task/escalation-summary",
        EscalationSummarySchema,
        { start_date: startDate, end_date: endDate },
        signal
      ),
    enabled: Boolean(enabled && startDate && endDate),
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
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
      fetchEscJson(
        "e2e-task/escalation-matrix",
        MatrixResponseSchema,
        { dimension, start_date: startDate, end_date: endDate },
        signal
      ),
    enabled: Boolean(enabled && dimension && startDate && endDate),
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
  });
}

export function useScopedTrend(params: QueryParams, enabled = true, options?: { silent?: boolean }) {
  return useQuery({
    queryKey: ["esc", "trend", params],
    queryFn: ({ signal }) =>
      fetchEscJson("e2e-task/escalation-trend", ScopedTrendResponseSchema, params, signal),
    enabled: Boolean(enabled && params.start_date && params.end_date),
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
    meta: options?.silent ? { silent: true } : undefined,
  });
}

export function useWeeklyMatrix(params: QueryParams, enabled = true) {
  return useQuery({
    queryKey: ["esc", "weekly", params],
    queryFn: ({ signal }) =>
      fetchEscJson("e2e-task/escalation-hub-weekly", HubWeeklyResponseSchema, params, signal),
    enabled: Boolean(enabled && params.start_date && params.end_date),
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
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
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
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
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
  });
}

export function useTopAgents(params: QueryParams, enabled = true) {
  return useQuery({
    queryKey: ["esc", "top-agents", params],
    queryFn: ({ signal }) =>
      fetchEscJson("e2e-task/top-agents", TopAgentsResponseSchema, params, signal),
    enabled: Boolean(enabled && (params.source_dc || params.dexter) && params.start_date && params.end_date),
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
  });
}

export function useEscalationBacklog(params: QueryParams, enabled = true) {
  return useQuery({
    queryKey: ["esc", "backlog", params],
    queryFn: ({ signal }) =>
      fetchEscJson("e2e-task/escalation-backlog", BacklogResponseSchema, params, signal),
    enabled: Boolean(enabled && params.start_date && params.end_date),
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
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

export function useDcMappingAudit(enabled = false) {
  return useQuery({
    queryKey: ["esc", "mapping"],
    queryFn: ({ signal }) => fetchEscJson("l4d/mapping", MappingResponseSchema, undefined, signal),
    enabled,
    staleTime: 30 * 60_000,
    gcTime: 60 * 60_000,
    meta: { silent: true },
  });
}

export function useAgentAnalytics(params: QueryParams, enabled = true, options?: { silent?: boolean }) {
  return useQuery({
    queryKey: ["esc", "agent-analytics", params],
    queryFn: ({ signal }) =>
      fetchEscJson("e2e-task/agent-analytics", AgentAnalyticsResponseSchema, params, signal),
    enabled: Boolean(enabled && params.start_date && params.end_date),
    placeholderData: keepPreviousData,
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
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
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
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
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
  });
}
