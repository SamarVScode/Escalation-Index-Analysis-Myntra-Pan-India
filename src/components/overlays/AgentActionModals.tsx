"use client";

import React, { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  Calendar,
  Clock,
  History,
  Loader2,
  Plus,
  RefreshCw,
  ShieldAlert,
  X,
} from "lucide-react";
import { useToast } from "@/components/providers/AppProviders";
import { useAgentActionTimeline, useCreateAgentAction } from "@/lib/api/hooks";
import { fmtInt, fmtShortYmd } from "@/lib/aggregation/math";
import {
  AGENT_ACTION_META,
  type AgentActionRecord,
  type AgentActionSummaryEntry,
  type AgentActionType,
} from "@/lib/contracts/escalation";

const ACTION_ORDER: AgentActionType[] = [
  "trained",
  "verbal_warning",
  "written_warning",
  "termination",
];

const ACTION_STYLES: Record<
  AgentActionType,
  {
    badge: string;
    dot: string;
    circle: string;
  }
> = {
  trained: {
    badge:
      "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:border-indigo-400/30 dark:bg-indigo-400/10 dark:text-indigo-300",
    dot: "bg-indigo-500 dark:bg-indigo-400",
    circle:
      "border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:border-indigo-400/30 dark:bg-indigo-400/20 dark:text-indigo-200",
  },
  verbal_warning: {
    badge: "border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--amber)]",
    dot: "bg-[var(--amber)]",
    circle: "border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--amber)]",
  },
  written_warning: {
    badge:
      "border-orange-500/30 bg-orange-500/10 text-orange-700 dark:border-orange-400/30 dark:bg-orange-400/10 dark:text-orange-300",
    dot: "bg-orange-500 dark:bg-orange-400",
    circle:
      "border-orange-500/30 bg-orange-500/10 text-orange-700 dark:border-orange-400/30 dark:bg-orange-400/20 dark:text-orange-200",
  },
  termination: {
    badge: "border-[var(--rose-border)] bg-[var(--rose-soft)] text-[var(--rose)]",
    dot: "bg-[var(--rose)]",
    circle: "border-[var(--rose-border)] bg-[var(--rose-soft)] text-[var(--rose)]",
  },
};

export interface AgentActionTarget {
  casper_fhr_id: string;
  agent_name: string;
  region?: string;
  cl?: string;
  al?: string;
  source_dc?: string;
  dc?: string;
  week_fwd_tasks?: number;
  week_rev_tasks?: number;
  week_imd_count?: number;
  week_pndwh_count?: number;
  week_delayed_3bd_count?: number;
}

export function actionKeyFor(
  casper?: string | null,
  name?: string | null
): string {
  const cid = String(casper ?? "").trim();
  if (!cid || cid.toUpperCase() === "NA") {
    return `NA||${String(name ?? "").trim().toUpperCase()}`;
  }
  return cid;
}

function formatActionShortLabel(actionType: AgentActionType, step?: number | null): string {
  const meta = AGENT_ACTION_META[actionType];
  if (actionType === "verbal_warning") {
    const s = Math.max(1, Number(step) || 1);
    return `${meta.shortLabel} ${s}/${meta.maxCount}`;
  }
  return meta.shortLabel;
}

function formatActionFullLabel(actionType: AgentActionType, step?: number | null): string {
  const meta = AGENT_ACTION_META[actionType];
  if (actionType === "verbal_warning") {
    const s = Math.max(1, Number(step) || 1);
    return `${meta.label} ${s}/${meta.maxCount}`;
  }
  return meta.label;
}

function getActionCounts(
  countsByType?: Record<string, number> | null,
  actions?: AgentActionRecord[] | null
): Record<AgentActionType, number> {
  const counts: Record<AgentActionType, number> = {
    trained: 0,
    verbal_warning: 0,
    written_warning: 0,
    termination: 0,
  };

  if (countsByType && Object.keys(countsByType).length > 0) {
    for (const type of ACTION_ORDER) {
      counts[type] = Math.max(0, Number(countsByType[type]) || 0);
    }
    return counts;
  }

  for (const act of actions || []) {
    if (act.action_type in counts) {
      counts[act.action_type] += 1;
    }
  }
  return counts;
}

function firstAvailableAction(counts: Record<AgentActionType, number>): AgentActionType | null {
  for (const type of ACTION_ORDER) {
    if (counts[type] < AGENT_ACTION_META[type].maxCount) {
      return type;
    }
  }
  return null;
}

const IST_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});

function formatIstDateTime(actionDate?: string | null, createdAt?: string | null): string {
  if (createdAt) {
    const parsed = new Date(createdAt);
    if (!Number.isNaN(parsed.getTime())) {
      return `${IST_FORMATTER.format(parsed)} IST`;
    }
  }
  if (actionDate) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(actionDate.trim());
    if (m) return `${fmtShortYmd(actionDate.trim())} ${m[1]}`;
    const parsed = new Date(actionDate);
    if (!Number.isNaN(parsed.getTime())) {
      return `${IST_FORMATTER.format(parsed)} IST`;
    }
    return actionDate;
  }
  return "—";
}

function extractErrorMessage(err: unknown, fallback = "Unable to complete request."): string {
  if (!err) return fallback;
  if (typeof err === "string") return err.trim() || fallback;
  const obj = typeof err === "object" ? (err as Record<string, unknown>) : null;
  const status = typeof obj?.status === "number" ? obj.status : undefined;
  const raw =
    (err instanceof Error && err.message) ||
    (typeof obj?.message === "string" && obj.message) ||
    (typeof obj?.error === "string" && obj.error) ||
    (typeof obj?.detail === "string" && obj.detail) ||
    "";
  const msg = raw.trim();

  if (status === 409) {
    return msg || "Action cap already reached for this agent.";
  }
  if (status === 503) {
    return msg || "Agent actions table is not available right now (503).";
  }
  return msg || fallback;
}

function sortNewestFirst(actions: AgentActionRecord[]): AgentActionRecord[] {
  return [...actions].sort((a, b) => {
    const tA = a.created_at ? new Date(a.created_at).getTime() : 0;
    const tB = b.created_at ? new Date(b.created_at).getTime() : 0;
    if (tA !== tB) return tB - tA;
    if (a.action_date !== b.action_date) return b.action_date.localeCompare(a.action_date);
    return (Number(b.id) || 0) - (Number(a.id) || 0);
  });
}

function useModalPortal(onClose: () => void, closeDisabled = false) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !closeDisabled) {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mounted, onClose, closeDisabled]);

  return mounted;
}

function MetaChip({ label, value }: { label: string; value?: string | null }) {
  const clean = String(value ?? "").trim();
  if (!clean) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10.5px] leading-tight">
      <span className="font-semibold uppercase tracking-wide text-[var(--ink-muted)]">{label}</span>
      <span className="font-medium text-[var(--ink-primary)]">{clean}</span>
    </span>
  );
}

function SnapshotPill({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: string;
  tone?: "neutral" | "amber" | "rose";
}) {
  const toneClass =
    tone === "rose"
      ? "border-[var(--rose-border)] bg-[var(--rose-soft)] text-[var(--rose)]"
      : tone === "amber"
      ? "border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--amber)]"
      : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)]";

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono-num text-[10.5px] ${toneClass}`}
    >
      <span className="font-sans text-[10px] font-semibold uppercase tracking-wide opacity-80">
        {label}
      </span>
      <span className="font-bold">{value}</span>
    </span>
  );
}

export interface AgentActionChipAndCountProps {
  entry?: AgentActionSummaryEntry | null;
  onOpenTimeline: () => void;
  onTakeAction: () => void;
}

export function AgentActionChipAndCount({
  entry,
  onOpenTimeline,
  onTakeAction,
}: AgentActionChipAndCountProps) {
  const hasActions = Boolean(entry && entry.count > 0 && entry.latest);
  const latest = entry?.latest ?? null;
  const style = latest ? ACTION_STYLES[latest.action_type] : null;

  if (!hasActions || !latest || !style) {
    return (
      <div
        className="inline-flex items-center whitespace-nowrap"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onTakeAction();
          }}
          className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
          title="Take action on this agent"
        >
          <ShieldAlert className="h-3 w-3 shrink-0 text-[var(--amber)]" />
          Action
        </button>
      </div>
    );
  }

  return (
    <div
      className="inline-flex items-center gap-1 whitespace-nowrap"
      onClick={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpenTimeline();
        }}
        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-bold transition-opacity hover:opacity-85 cursor-pointer ${style.badge}`}
        title="View action history timeline"
      >
        <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${style.dot}`} />
        {formatActionShortLabel(latest.action_type, latest.action_step)}
      </button>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpenTimeline();
        }}
        className={`inline-flex h-5 min-w-[20px] items-center justify-center rounded-full border px-1 font-mono-num text-[10px] font-bold transition-opacity hover:opacity-85 cursor-pointer ${style.circle}`}
        title={`${entry?.count ?? 0} action${entry?.count === 1 ? "" : "s"} recorded — click to view timeline`}
        aria-label={`View ${entry?.count ?? 0} recorded actions`}
      >
        {entry?.count ?? 0}
      </button>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onTakeAction();
        }}
        className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
        title="Take new action"
        aria-label="Take new action"
      >
        <Plus className="h-3 w-3 shrink-0" />
      </button>
    </div>
  );
}

export interface TakeAgentActionModalProps {
  target: AgentActionTarget;
  summary?: AgentActionSummaryEntry | null;
  onClose: () => void;
}

export function TakeAgentActionModal({
  target,
  summary,
  onClose,
}: TakeAgentActionModalProps) {
  const { showToast } = useToast();
  const createMutation = useCreateAgentAction();
  const mounted = useModalPortal(onClose, createMutation.isPending);

  const counts = useMemo(() => getActionCounts(summary?.counts_by_type, null), [summary]);
  const firstAvailable = useMemo(() => firstAvailableAction(counts), [counts]);
  const allExhausted = firstAvailable === null;

  const [actionType, setActionType] = useState<AgentActionType>(
    firstAvailable ?? "trained"
  );
  const [remark, setRemark] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (
      firstAvailable &&
      counts[actionType] >= AGENT_ACTION_META[actionType].maxCount
    ) {
      setActionType(firstAvailable);
    }
  }, [firstAvailable, counts, actionType]);

  const selectedMeta = AGENT_ACTION_META[actionType];
  const selectedUsed = counts[actionType];
  const selectedExhausted = selectedUsed >= selectedMeta.maxCount;
  const nextStep = Math.min(selectedMeta.maxCount, selectedUsed + 1);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (allExhausted || selectedExhausted || createMutation.isPending) return;

    setErrorMsg(null);
    const trimmedRemark = remark.trim();

    try {
      await createMutation.mutateAsync({
        casper_fhr_id: target.casper_fhr_id || "NA",
        agent_name: target.agent_name,
        action_type: actionType,
        remark: trimmedRemark,
      });

      const recordedLabel = formatActionFullLabel(actionType, nextStep);
      showToast(`Recorded ${recordedLabel} for ${target.agent_name}`, "cobalt");
      onClose();
    } catch (err) {
      setErrorMsg(
        extractErrorMessage(err, "Failed to save agent action. Please try again.")
      );
    }
  }

  if (!mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="take-agent-action-title"
      onClick={() => {
        if (!createMutation.isPending) onClose();
      }}
    >
      <div
        className="animate-modal-in relative flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-hairline)] px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--amber)]">
                <ShieldAlert className="h-4 w-4" />
              </span>
              <h2
                id="take-agent-action-title"
                className="truncate text-[15px] font-bold text-[var(--ink-primary)]"
              >
                Take Action
              </h2>
            </div>
            <p className="mt-1.5 truncate text-[13px] font-semibold text-[var(--ink-primary)]">
              {target.agent_name}{" "}
              <span className="font-mono-num text-[11.5px] font-medium text-[var(--ink-muted)]">
                ({target.casper_fhr_id || "NA"})
              </span>
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <MetaChip label="Src DC" value={target.source_dc} />
              <MetaChip label="DC" value={target.dc} />
              <MetaChip label="Region" value={target.region} />
              <MetaChip label="AL" value={target.al} />
              <MetaChip label="CL" value={target.cl} />
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={createMutation.isPending}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)] disabled:opacity-55 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <div className="space-y-4 px-5 py-4">
            {/* Current-week Snapshot */}
            <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 px-3 py-2.5">
              <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                Current Week Snapshot
              </p>
              <div className="flex flex-wrap gap-1.5">
                <SnapshotPill label="Fwd" value={fmtInt(target.week_fwd_tasks)} />
                <SnapshotPill label="Rev" value={fmtInt(target.week_rev_tasks)} />
                <SnapshotPill
                  label="IMD"
                  value={fmtInt(target.week_imd_count)}
                  tone={(target.week_imd_count ?? 0) > 0 ? "amber" : "neutral"}
                />
                <SnapshotPill
                  label="PNDWH"
                  value={fmtInt(target.week_pndwh_count)}
                  tone={(target.week_pndwh_count ?? 0) > 0 ? "rose" : "neutral"}
                />
                <SnapshotPill
                  label="D>3BD"
                  value={fmtInt(target.week_delayed_3bd_count)}
                  tone={(target.week_delayed_3bd_count ?? 0) > 0 ? "amber" : "neutral"}
                />
              </div>
            </div>

            {/* Action Cap Overview */}
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {ACTION_ORDER.map((type) => {
                const meta = AGENT_ACTION_META[type];
                const used = counts[type];
                const maxed = used >= meta.maxCount;
                const style = ACTION_STYLES[type];
                return (
                  <div
                    key={type}
                    className={`flex items-center justify-between rounded-md border px-2 py-1 text-[10.5px] ${
                      maxed
                        ? "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-muted)] opacity-65"
                        : style.badge
                    }`}
                  >
                    <span className="truncate font-semibold">{meta.shortLabel}</span>
                    <span className="ml-1 font-mono-num font-bold">
                      {used}/{meta.maxCount}
                    </span>
                  </div>
                );
              })}
            </div>

            {allExhausted ? (
              <div className="flex items-start gap-2.5 rounded-lg border border-[var(--rose-border)] bg-[var(--rose-soft)] px-3.5 py-3 text-[12.5px] text-[var(--rose)]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <div>
                  <p className="font-bold">All warning/action caps reached</p>
                  <p className="mt-0.5 text-[11.5px] opacity-90">
                    This agent has already reached the maximum count for Trained (1/1),
                    Verbal Warning (3/3), Written Warning (1/1), and Termination (1/1).
                  </p>
                </div>
              </div>
            ) : (
              <>
                {/* Action Dropdown */}
                <div>
                  <label
                    htmlFor="agent-action-select"
                    className="mb-1.5 block text-[11.5px] font-bold text-[var(--ink-primary)]"
                  >
                    Action Type
                  </label>
                  <select
                    id="agent-action-select"
                    value={actionType}
                    onChange={(e) => {
                      setActionType(e.target.value as AgentActionType);
                      setErrorMsg(null);
                    }}
                    disabled={createMutation.isPending}
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-[13px] font-medium text-[var(--ink-primary)] outline-none transition-colors focus:border-[var(--accent)] disabled:opacity-60"
                  >
                    {ACTION_ORDER.map((type) => {
                      const meta = AGENT_ACTION_META[type];
                      const used = counts[type];
                      const maxed = used >= meta.maxCount;
                      return (
                        <option key={type} value={type} disabled={maxed}>
                          {meta.label} ({used}/{meta.maxCount})
                          {maxed ? " — Max reached" : ""}
                        </option>
                      );
                    })}
                  </select>
                  {actionType === "verbal_warning" && !selectedExhausted && (
                    <p className="mt-1 text-[11px] text-[var(--ink-muted)]">
                      This will be recorded as{" "}
                      <span className="font-semibold text-[var(--amber)]">
                        Verbal Warning {nextStep}/{selectedMeta.maxCount}
                      </span>
                      .
                    </p>
                  )}
                </div>

                {/* Remark Textarea */}
                <div>
                  <label
                    htmlFor="agent-action-remark"
                    className="mb-1.5 block text-[11.5px] font-bold text-[var(--ink-primary)]"
                  >
                    Remark
                  </label>
                  <textarea
                    id="agent-action-remark"
                    rows={4}
                    value={remark}
                    onChange={(e) => setRemark(e.target.value)}
                    disabled={createMutation.isPending}
                    placeholder="Add context, issue details, coaching points, or next steps..."
                    className="w-full resize-y rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-[12.5px] leading-relaxed text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] outline-none transition-colors focus:border-[var(--accent)] disabled:opacity-60"
                  />
                </div>
              </>
            )}

            {/* Inline Error */}
            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-[var(--rose-border)] bg-[var(--rose-soft)] px-3 py-2.5 text-[12px] text-[var(--rose)]"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span className="font-medium break-words">{errorMsg}</span>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-end gap-2 border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 px-5 py-3">
            <button
              type="button"
              onClick={onClose}
              disabled={createMutation.isPending}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--ink-secondary)] transition-colors hover:text-[var(--ink-primary)] disabled:opacity-55 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={allExhausted || selectedExhausted || createMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-solid)] px-4 py-1.5 text-[12px] font-bold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer"
            >
              {createMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {createMutation.isPending ? "Saving..." : "Save Action"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

export interface AgentActionTimelineModalProps {
  target: AgentActionTarget;
  onClose: () => void;
  onAddAction: () => void;
}

export function AgentActionTimelineModal({
  target,
  onClose,
  onAddAction,
}: AgentActionTimelineModalProps) {
  const mounted = useModalPortal(onClose);

  const query = useAgentActionTimeline(
    {
      casper_fhr_id: target.casper_fhr_id,
      agent_name: target.agent_name,
    },
    true
  );

  const actions = useMemo(
    () => sortNewestFirst(query.data?.actions ?? []),
    [query.data?.actions]
  );

  const counts = useMemo(
    () => getActionCounts(query.data?.counts_by_type, actions),
    [query.data?.counts_by_type, actions]
  );

  if (!mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="agent-action-timeline-title"
      onClick={onClose}
    >
      <div
        className="animate-modal-in relative flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="border-b border-[var(--border-hairline)] px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--accent)]">
                  <History className="h-4 w-4" />
                </span>
                <h2
                  id="agent-action-timeline-title"
                  className="truncate text-[15px] font-bold text-[var(--ink-primary)]"
                >
                  Action Timeline
                </h2>
                {!query.isLoading && (
                  <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono-num text-[10.5px] font-bold text-[var(--ink-secondary)]">
                    {query.data?.count ?? actions.length}
                  </span>
                )}
              </div>
              <p className="mt-1.5 truncate text-[13px] font-semibold text-[var(--ink-primary)]">
                {target.agent_name}{" "}
                <span className="font-mono-num text-[11.5px] font-medium text-[var(--ink-muted)]">
                  ({target.casper_fhr_id || "NA"})
                </span>
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <MetaChip label="Src DC" value={target.source_dc} />
                <MetaChip label="DC" value={target.dc} />
                <MetaChip label="Region" value={target.region} />
                <MetaChip label="AL" value={target.al} />
                <MetaChip label="CL" value={target.cl} />
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={onAddAction}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-solid)] px-3 py-1.5 text-[11.5px] font-bold text-white transition-opacity hover:opacity-90 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Action
              </button>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-muted)] transition-colors hover:text-[var(--ink-primary)] cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Cap Summary Pills */}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {ACTION_ORDER.map((type) => {
              const meta = AGENT_ACTION_META[type];
              const used = counts[type];
              const style = ACTION_STYLES[type];
              const active = used > 0;
              return (
                <span
                  key={type}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold ${
                    active
                      ? style.badge
                      : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-muted)]"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      active ? style.dot : "bg-[var(--ink-muted)]/50"
                    }`}
                  />
                  <span>
                    {type === "termination" ? meta.label : meta.shortLabel}
                  </span>
                  <span className="font-mono-num font-bold">
                    {used}/{meta.maxCount}
                  </span>
                </span>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {query.isLoading ? (
            <div className="space-y-4">
              {[0, 1, 2].map((i) => (
                <div key={i} className="relative pl-7">
                  <span className="absolute left-[7px] top-3 bottom-[-16px] w-px bg-[var(--border-hairline)]" />
                  <span className="absolute left-0 top-1.5 h-3.5 w-3.5 animate-pulse rounded-full bg-[var(--bg-subtle)] border border-[var(--border-hairline)]" />
                  <div className="animate-pulse rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 p-3.5 space-y-2.5">
                    <div className="flex items-center gap-2">
                      <div className="h-5 w-28 rounded-full bg-[var(--border-hairline)]" />
                      <div className="h-4 w-24 rounded-md bg-[var(--border-hairline)]" />
                      <div className="ml-auto h-4 w-32 rounded-md bg-[var(--border-hairline)]" />
                    </div>
                    <div className="flex gap-1.5">
                      <div className="h-5 w-14 rounded-md bg-[var(--border-hairline)]" />
                      <div className="h-5 w-14 rounded-md bg-[var(--border-hairline)]" />
                      <div className="h-5 w-14 rounded-md bg-[var(--border-hairline)]" />
                    </div>
                    <div className="h-10 w-full rounded-md bg-[var(--border-hairline)]" />
                  </div>
                </div>
              ))}
            </div>
          ) : query.isError ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-[var(--rose-border)] bg-[var(--rose-soft)] px-6 py-10 text-center">
              <AlertTriangle className="h-6 w-6 text-[var(--rose)]" />
              <p className="mt-2 text-[13px] font-bold text-[var(--rose)]">
                Could not load action history
              </p>
              <p className="mt-1 max-w-md text-[12px] text-[var(--ink-secondary)]">
                {extractErrorMessage(
                  query.error,
                  "An error occurred while fetching the action timeline."
                )}
              </p>
              <button
                type="button"
                onClick={() => query.refetch()}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--ink-primary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry
              </button>
            </div>
          ) : actions.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 px-6 py-12 text-center">
              <History className="h-7 w-7 text-[var(--ink-muted)]" />
              <p className="mt-2.5 text-[13.5px] font-bold text-[var(--ink-primary)]">
                No actions recorded yet
              </p>
              <p className="mt-1 max-w-sm text-[12px] text-[var(--ink-muted)]">
                Start tracking training, verbal warnings, written warnings, or termination
                for this agent.
              </p>
              <button
                type="button"
                onClick={onAddAction}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent-solid)] px-3.5 py-1.5 text-[12px] font-bold text-white transition-opacity hover:opacity-90 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Action
              </button>
            </div>
          ) : (
            <ol className="relative space-y-4">
              {actions.map((item, idx) => {
                const isLast = idx === actions.length - 1;
                const style = ACTION_STYLES[item.action_type];
                if (!style) return null;
                const fullLabel = formatActionFullLabel(item.action_type, item.action_step);

                return (
                  <li key={item.id ?? `${item.action_type}-${item.action_date}-${idx}`} className="relative pl-7">
                    {/* Vertical Rail */}
                    {!isLast && (
                      <span
                        aria-hidden="true"
                        className="absolute left-[6.5px] top-4 bottom-[-20px] w-px bg-[var(--border-hairline)]"
                      />
                    )}

                    {/* Node Dot */}
                    <span
                      aria-hidden="true"
                      className={`absolute left-0 top-2 h-3.5 w-3.5 rounded-full border-2 border-[var(--bg-surface)] shadow-sm ${style.dot}`}
                    />

                    {/* Card */}
                    <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-3.5 shadow-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${style.badge}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${style.dot}`} />
                          {fullLabel}
                        </span>

                        {item.week_label && (
                          <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--ink-secondary)]">
                            <Calendar className="h-3 w-3 text-[var(--ink-muted)]" />
                            {item.week_label}
                          </span>
                        )}

                        <span className="ml-auto inline-flex items-center gap-1 font-mono-num text-[10.5px] text-[var(--ink-muted)]">
                          <Clock className="h-3 w-3 shrink-0" />
                          {formatIstDateTime(item.action_date, item.created_at)}
                        </span>
                      </div>

                      {/* Weekly Snapshot Pills */}
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        <SnapshotPill label="Fwd" value={fmtInt(item.week_fwd_tasks)} />
                        <SnapshotPill label="Rev" value={fmtInt(item.week_rev_tasks)} />
                        <SnapshotPill
                          label="IMD"
                          value={fmtInt(item.week_imd_count)}
                          tone={(item.week_imd_count ?? 0) > 0 ? "amber" : "neutral"}
                        />
                        <SnapshotPill
                          label="PNDWH"
                          value={fmtInt(item.week_pndwh_count)}
                          tone={(item.week_pndwh_count ?? 0) > 0 ? "rose" : "neutral"}
                        />
                        <SnapshotPill
                          label="D>3BD"
                          value={fmtInt(item.week_delayed_3bd_count)}
                          tone={(item.week_delayed_3bd_count ?? 0) > 0 ? "amber" : "neutral"}
                        />
                      </div>

                      {/* Remark */}
                      <div className="mt-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 px-3 py-2">
                        {item.remark && item.remark.trim() ? (
                          <p className="whitespace-pre-wrap break-words text-[12px] leading-relaxed text-[var(--ink-primary)]">
                            {item.remark}
                          </p>
                        ) : (
                          <p className="text-[11.5px] italic text-[var(--ink-muted)]">
                            No remark recorded.
                          </p>
                        )}
                        {item.taken_by && (
                          <p className="mt-1.5 text-[10.5px] text-[var(--ink-muted)]">
                            By <span className="font-semibold text-[var(--ink-secondary)]">{item.taken_by}</span>
                          </p>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
