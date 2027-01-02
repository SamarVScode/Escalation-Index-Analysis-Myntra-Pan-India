"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Building2, Globe2, Loader2, Search, UserCheck, Users, Warehouse, X } from "lucide-react";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useNavigationActions } from "@/components/shell/NavigationProgress";
import { useAgentAnalytics } from "@/lib/api/hooks";

export function GlobalOmniSearch({
  draftSearch,
  setDraftSearch,
  inputRef,
}: {
  draftSearch: string;
  setDraftSearch: (v: string) => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    startDate,
    endDate,
    cascadingOptions,
    setGlobalQuery,
    openAgentDrawer,
  } = useWorkspace();
  const { startTransition } = useNavigationActions();

  const [open, setOpen] = useState(false);
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  const trimmed = draftSearch.trim();
  const qLower = trimmed.toLowerCase();

  // Debounce live agent search calls so typing stays instant
  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedQuery(trimmed), 300);
    return () => window.clearTimeout(id);
  }, [trimmed]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        inputRef.current?.blur();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, inputRef]);

  const agentSearchEnabled = open && debouncedQuery.length >= 2;
  const agentQuery = useAgentAnalytics(
    {
      granularity: "daily",
      start_date: startDate,
      end_date: endDate,
      q: debouncedQuery,
    },
    agentSearchEnabled,
    { silent: true }
  );

  const matches = useMemo(() => {
    if (!qLower) {
      return {
        regions: [] as string[],
        cls: [] as string[],
        als: [] as string[],
        source_dcs: [] as string[],
        dexters: [] as string[],
      };
    }
    const pick = (list: string[], cap: number) =>
      list.filter((item) => item.toLowerCase().includes(qLower)).slice(0, cap);

    return {
      regions: pick(cascadingOptions.regions, 4),
      cls: pick(cascadingOptions.cls, 5),
      als: pick(cascadingOptions.als, 5),
      source_dcs: pick(cascadingOptions.source_dcs, 6),
      dexters: pick(cascadingOptions.dexters, 8),
    };
  }, [qLower, cascadingOptions]);

  const matchedAgents = useMemo(
    () => (agentSearchEnabled ? (agentQuery.data?.agents || []).slice(0, 8) : []),
    [agentSearchEnabled, agentQuery.data?.agents]
  );

  const qs = searchParams.toString();
  const withQs = (path: string) => (qs ? `${path}?${qs}` : path);

  const navigateTo = (path: string) => {
    setOpen(false);
    const target = withQs(path);
    if (typeof window !== "undefined") {
      const cur = window.location.pathname + window.location.search;
      if (target === cur) return;
    }
    const decoded = (() => {
      const seg = path.split("/").filter(Boolean)[1] || "";
      try {
        return decodeURIComponent(seg);
      } catch {
        return seg;
      }
    })();
    startTransition(
      decoded ? `Loading ${decoded}...` : "Loading profile...",
      "nav",
      "Fetching profile metrics from database...",
      target
    );
    router.push(target);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setGlobalQuery(trimmed);
    setOpen(false);
  };

  const hasClientMatches =
    matches.regions.length > 0 ||
    matches.cls.length > 0 ||
    matches.als.length > 0 ||
    matches.source_dcs.length > 0 ||
    matches.dexters.length > 0;

  const showDropdown = open && trimmed.length >= 1;

  return (
    <div ref={containerRef} className="relative">
      <form
        onSubmit={handleSubmit}
        className="flex items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-[11.5px] focus-within:border-[var(--accent)]"
      >
        <Search className="h-3.5 w-3.5 text-[var(--ink-muted)] mr-1.5 shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={draftSearch}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setDraftSearch(e.target.value);
            if (!open) setOpen(true);
          }}
          placeholder="Search DC / Dexter / Agent ( / )"
          aria-label="Global search for Source DCs, Dexter hubs, Regions, CLs, ALs, and Agents"
          className="w-[170px] sm:w-[225px] bg-transparent text-[11.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-faint)] focus:outline-none"
        />
        {draftSearch && (
          <button
            type="button"
            onClick={() => {
              setDraftSearch("");
              setGlobalQuery("");
              setOpen(false);
            }}
            className="text-[var(--ink-muted)] hover:text-[var(--ink-primary)] px-1 cursor-pointer"
            title="Clear search"
          >
            <X className="h-3 w-3" />
          </button>
        )}
        <button
          type="submit"
          className="ml-1 rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10.5px] font-bold text-[var(--accent)] hover:opacity-90 cursor-pointer"
          title="Filter active table by query"
        >
          Go
        </button>
      </form>

      {showDropdown && (
        <div className="absolute right-0 top-full z-50 mt-1.5 w-[330px] sm:w-[390px] max-h-[420px] overflow-y-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl">
          {/* Source DCs */}
          {matches.source_dcs.length > 0 && (
            <div className="border-b border-[var(--border-soft)] py-1.5">
              <div className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-[var(--ink-faint)] flex items-center gap-1.5">
                <Building2 className="h-3 w-3" /> Source DCs
              </div>
              {matches.source_dcs.map((dc) => (
                <button
                  key={`sdc_${dc}`}
                  type="button"
                  onClick={() => navigateTo(`/source-dc/${encodeURIComponent(dc)}`)}
                  className="flex w-full items-center justify-between px-3 py-1.5 text-left text-[12px] font-medium text-[var(--ink-primary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] cursor-pointer"
                >
                  <span className="truncate font-semibold">{dc}</span>
                  <span className="text-[10px] text-[var(--ink-muted)] shrink-0">Source DC →</span>
                </button>
              ))}
            </div>
          )}

          {/* Dexter Hubs */}
          {matches.dexters.length > 0 && (
            <div className="border-b border-[var(--border-soft)] py-1.5">
              <div className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-[var(--ink-faint)] flex items-center gap-1.5">
                <Warehouse className="h-3 w-3" /> Dexter Hubs
              </div>
              {matches.dexters.map((dx) => (
                <button
                  key={`dx_${dx}`}
                  type="button"
                  onClick={() => navigateTo(`/dexters/${encodeURIComponent(dx)}`)}
                  className="flex w-full items-center justify-between px-3 py-1.5 text-left text-[12px] font-medium text-[var(--ink-primary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] cursor-pointer"
                >
                  <span className="truncate font-semibold">{dx}</span>
                  <span className="text-[10px] text-[var(--ink-muted)] shrink-0">Hub Profile →</span>
                </button>
              ))}
            </div>
          )}

          {/* Regions / CLs / ALs */}
          {(matches.regions.length > 0 || matches.cls.length > 0 || matches.als.length > 0) && (
            <div className="border-b border-[var(--border-soft)] py-1.5">
              <div className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-[var(--ink-faint)] flex items-center gap-1.5">
                <Globe2 className="h-3 w-3" /> Regions · CL · AL
              </div>
              {matches.regions.map((r) => (
                <button
                  key={`reg_${r}`}
                  type="button"
                  onClick={() => navigateTo(`/regions/${encodeURIComponent(r)}`)}
                  className="flex w-full items-center justify-between px-3 py-1.5 text-left text-[12px] text-[var(--ink-primary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] cursor-pointer"
                >
                  <span className="truncate font-semibold">{r}</span>
                  <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[9.5px] font-bold text-[var(--ink-muted)]">Region</span>
                </button>
              ))}
              {matches.cls.map((cl) => (
                <button
                  key={`cl_${cl}`}
                  type="button"
                  onClick={() => navigateTo(`/cl/${encodeURIComponent(cl)}`)}
                  className="flex w-full items-center justify-between px-3 py-1.5 text-left text-[12px] text-[var(--ink-primary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] cursor-pointer"
                >
                  <span className="truncate font-semibold flex items-center gap-1.5">
                    <Users className="h-3 w-3 text-[var(--ink-faint)]" /> {cl}
                  </span>
                  <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[9.5px] font-bold text-[var(--ink-muted)]">CL</span>
                </button>
              ))}
              {matches.als.map((al) => (
                <button
                  key={`al_${al}`}
                  type="button"
                  onClick={() => navigateTo(`/al/${encodeURIComponent(al)}`)}
                  className="flex w-full items-center justify-between px-3 py-1.5 text-left text-[12px] text-[var(--ink-primary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)] cursor-pointer"
                >
                  <span className="truncate font-semibold flex items-center gap-1.5">
                    <Users className="h-3 w-3 text-[var(--ink-faint)]" /> {al}
                  </span>
                  <span className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[9.5px] font-bold text-[var(--ink-muted)]">AL</span>
                </button>
              ))}
            </div>
          )}

          {/* Agents (live debounced search) */}
          <div className="py-1.5">
            <div className="px-3 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-[var(--ink-faint)] flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <UserCheck className="h-3 w-3" /> Agents (Name / Casper ID)
              </span>
              {agentSearchEnabled && (agentQuery.isLoading || agentQuery.isFetching) && (
                <Loader2 className="h-3 w-3 animate-spin text-[var(--accent)]" />
              )}
            </div>

            {trimmed.length < 2 ? (
              <div className="px-3 py-1.5 text-[11px] text-[var(--ink-faint)]">
                Type at least 2 characters to search agents.
              </div>
            ) : agentQuery.isLoading ? (
              <div className="px-3 py-2 text-[11px] text-[var(--ink-muted)]">Searching agents…</div>
            ) : matchedAgents.length > 0 ? (
              matchedAgents.map((ag) => {
                const validId = ag.casper_fhr_id && ag.casper_fhr_id.toUpperCase() !== "NA";
                return (
                  <button
                    key={`ag_${ag.casper_fhr_id}_${ag.agent_name}_${ag.dc}`}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      if (validId) {
                        const sp = new URLSearchParams(searchParams.toString());
                        if (ag.agent_name) sp.set("name", ag.agent_name);
                        if (ag.dc) sp.set("dc", ag.dc);
                        const q = sp.toString();
                        const target = `/agents/${encodeURIComponent(ag.casper_fhr_id)}${q ? `?${q}` : ""}`;
                        if (typeof window !== "undefined") {
                          const cur = window.location.pathname + window.location.search;
                          if (target === cur) return;
                        }
                        startTransition(
                          `Loading Agent profile: ${ag.agent_name || ag.casper_fhr_id}`,
                          "nav",
                          "Fetching profile metrics from database...",
                          target
                        );
                        router.push(target);
                      } else {
                        openAgentDrawer({
                          casper_fhr_id: undefined,
                          agent_name: ag.agent_name,
                          dc: ag.dc || undefined,
                        });
                      }
                    }}
                    className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-[var(--accent-soft)] cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-[12px] font-semibold text-[var(--ink-primary)]">
                        {ag.agent_name}
                      </div>
                      <div className="truncate font-mono-num text-[10px] text-[var(--ink-muted)]">
                        ID: {ag.casper_fhr_id} · {ag.dc || ag.source_dc || "—"}
                      </div>
                    </div>
                    <span className="shrink-0 font-mono-num text-[10.5px] font-bold text-[var(--accent)]">
                      {ag.total_task} tasks
                    </span>
                  </button>
                );
              })
            ) : (
              <div className="px-3 py-1.5 text-[11px] text-[var(--ink-faint)]">
                No matching agents found.
              </div>
            )}
          </div>

          {!hasClientMatches && trimmed.length < 2 && (
            <div className="border-t border-[var(--border-soft)] px-3 py-2 text-[11px] text-[var(--ink-muted)]">
              Press <kbd className="rounded border border-[var(--border-hairline)] px-1 font-mono-num text-[10px]">Enter</kbd> to filter the active view by &ldquo;{trimmed}&rdquo;.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
