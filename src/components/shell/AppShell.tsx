"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Activity,
  AlertTriangle,
  Building2,
  CalendarRange,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileSearch,
  FileSpreadsheet,
  Filter,
  GitBranch,
  Globe2,
  LayoutDashboard,
  Menu,
  Moon,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Sun,
  Tags,
  UserCheck,
  Users,
  Warehouse,
  X,
} from "lucide-react";
import { useTheme } from "@/components/providers/AppProviders";
import { useWorkspace } from "@/components/providers/WorkspaceContext";
import { useHealthStatus } from "@/lib/api/hooks";
import type { GlobalFilters } from "@/lib/aggregation/filterEngine";
import type { DatePresetKey } from "@/lib/aggregation/math";
import { MetricRail } from "./MetricRail";
import { ServerWarmupOverlay } from "./ServerWarmupOverlay";
import { HubDrawer } from "@/components/overlays/HubDrawer";
import { AgentDrawer } from "@/components/overlays/AgentDrawer";
import { PivotModal } from "@/components/overlays/PivotModal";
import { DiagnosticsDrawer } from "@/components/diagnostics/DiagnosticsDrawer";

interface NavItem {
  href: string;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  exact?: boolean;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    title: "Escalation Index",
    items: [
      { href: "/overview", label: "Overview & Trends", subtitle: "KPIs, Daily/Weekly/Monthly EI & Watchlist", icon: LayoutDashboard },
      { href: "/regions", label: "Region View", subtitle: "Regional EI benchmark, daily trend & child CLs", icon: Globe2 },
      { href: "/cl", label: "CL View", subtitle: "Cluster Lead Source DC + Dexter Hub View", icon: Users },
      { href: "/al", label: "AL View", subtitle: "Area Lead Source DC + Dexter Hub View", icon: Users },
      { href: "/source-dc", label: "Source DC View", subtitle: "Source DC leaderboard, child Dexters & ledger", icon: Building2 },
      { href: "/hubs", label: "Dexter Hubs", subtitle: "Outliers, master hub list & Hub Profile pages", icon: Warehouse },
      { href: "/weekly", label: "Weekly Matrix", subtitle: "Sun–Sat cohort EI grid & WoW breach tracking", icon: CalendarRange },
      { href: "/cat3", label: "Category 3", subtitle: "Pareto mix, Safety filter & cross-pivot heatmap", icon: Tags },
      { href: "/hierarchy", label: "Full Tree", subtitle: "Combined 5-level hierarchy comparison", icon: GitBranch },
    ],
  },
  {
    title: "Agents (60d Rollup)",
    items: [
      { href: "/agents", label: "All Agents", subtitle: "Pan-India matched agent leaderboard & profiles", icon: UserCheck, exact: true },
      { href: "/agents/region", label: "Agent · Region", subtitle: "Region-wise agent task breakdown", icon: Globe2 },
      { href: "/agents/cl", label: "Agent · CL", subtitle: "CL-wise agent task breakdown", icon: Users },
      { href: "/agents/al", label: "Agent · AL", subtitle: "AL-wise agent task breakdown", icon: Users },
      { href: "/agents/source-dc", label: "Agent · Source DC", subtitle: "Source DC-wise agent task breakdown", icon: Building2 },
      { href: "/agents/dexter", label: "Agent · Dexter", subtitle: "Dexter-wise agent task breakdown", icon: Warehouse },
    ],
  },
  {
    title: "Tickets & Audit",
    items: [
      { href: "/tickets", label: "Ticket Search", subtitle: "Raw tracking ID search, agent & leg audit", icon: FileSearch },
      { href: "/backlog", label: "CTS Backlog", subtitle: "Open tickets, aging cohorts & MRP risk", icon: Clock },
      { href: "/hygiene", label: "Data Hygiene", subtitle: "OFD/OFP anomalies & DC mapping audit", icon: ShieldCheck },
    ],
  },
];

const ALL_NAV_ITEMS: NavItem[] = NAV_SECTIONS.flatMap((s) => s.items);

const PRESETS: { id: DatePresetKey; label: string }[] = [
  { id: "1D", label: "1D" },
  { id: "1W", label: "1W" },
  { id: "2W", label: "2W" },
  { id: "4W", label: "4W" },
  { id: "MONTH", label: "Month" },
  { id: "PREV_MONTH", label: "Prev Mo" },
];

const FILTER_LABELS: Record<keyof GlobalFilters, string> = {
  region: "Region",
  cl: "CL",
  al: "AL",
  source_dc: "Source DC",
  dexter: "Dexter",
  leg: "Leg",
  data_status: "Status",
  category_3: "Cat 3",
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { theme, toggleTheme } = useTheme();
  const health = useHealthStatus();

  const {
    startDate,
    endDate,
    activePreset,
    setDateRange,
    applyPreset,
    filters,
    setFilter,
    clearFilter,
    resetAllFilters,
    activeFilterCount,
    globalQuery,
    setGlobalQuery,
    cascadingOptions,
    filteredModel,
    summaryFetching,
    summaryError,
    setDiagnosticsOpen,
    refreshAll,
    exportActiveXlsx,
    exportingXlsx,
  } = useWorkspace();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [filterTrayOpen, setFilterTrayOpen] = useState(false);
  const [draftSearch, setDraftSearch] = useState(globalQuery);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraftSearch(globalQuery);
  }, [globalQuery]);

  // Global keyboard shortcuts: '/' for search focus, 'Ctrl+Shift+D' for diagnostics
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "d") {
        e.preventDefault();
        setDiagnosticsOpen(true);
        return;
      }
      if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setDiagnosticsOpen]);

  const activeNav = useMemo(() => {
    if (pathname.startsWith("/diagnostics")) {
      return {
        label: "Runtime Diagnostics",
        subtitle: "Upstream health, API latency traces, Zod contracts & mathematical invariants",
      };
    }
    if (pathname.startsWith("/agents/profile/")) {
      return {
        label: "Agent Profile",
        subtitle: "Forward & Reverse EI, Category 3 breakdown & tracking numbers",
      };
    }
    if (pathname.startsWith("/hubs/") && pathname !== "/hubs") {
      return {
        label: "Dexter Hub Profile",
        subtitle: "Hub EI scorecard, Category 3 split, trend & tracking tickets",
      };
    }
    if (pathname.startsWith("/audit")) {
      return {
        label: "Tickets & Backlog Audit",
        subtitle: "Ticket explorer, CTS backlog MRP & DC mapping",
      };
    }
    const exactMatch = ALL_NAV_ITEMS.find((n) => pathname === n.href);
    if (exactMatch) return exactMatch;
    return (
      ALL_NAV_ITEMS.filter((n) => !n.exact && pathname.startsWith(`${n.href}/`)).sort(
        (a, b) => b.href.length - a.href.length
      )[0] || ALL_NAV_ITEMS[0]
    );
  }, [pathname]);

  const coverageInfo = useMemo(() => {
    if (!startDate || !endDate) return null;
    const ms = new Date(`${endDate}T00:00:00Z`).getTime() - new Date(`${startDate}T00:00:00Z`).getTime();
    const expectedDays = Math.max(1, Math.round(ms / 86_400_000) + 1);
    const actualDays = filteredModel?.summary?.dates_count ?? 0;
    const isPartial = actualDays > 0 && actualDays < expectedDays;
    return { actualDays, expectedDays, isPartial };
  }, [startDate, endDate, filteredModel?.summary?.dates_count]);

  const currentSearchString = searchParams.toString();
  const buildNavHref = (base: string) => (currentSearchString ? `${base}?${currentSearchString}` : base);

  const submitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setGlobalQuery(draftSearch.trim());
  };

  const activePills = useMemo(() => {
    const pills: { key: keyof GlobalFilters | "_global"; label: string; value: string }[] = [];
    (Object.keys(filters) as (keyof GlobalFilters)[]).forEach((k) => {
      if (filters[k]) pills.push({ key: k, label: FILTER_LABELS[k], value: filters[k] });
    });
    if (globalQuery) pills.push({ key: "_global", label: "Search", value: globalQuery });
    return pills;
  }, [filters, globalQuery]);

  const SidebarContent = (
    <div className="flex h-full flex-col bg-[var(--bg-surface)] border-r border-[var(--border-hairline)]">
      {/* Brand */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-3 border-b border-[var(--border-hairline)]">
        {!sidebarCollapsed && (
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[var(--accent)] shrink-0" />
              <span className="text-[13px] font-extrabold tracking-tight text-[var(--ink-primary)] truncate">
                Escalation Intel
              </span>
            </div>
            <div className="text-[10px] font-medium text-[var(--ink-muted)] truncate pl-4">
              Pan-India Operations
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={() => setSidebarCollapsed((c) => !c)}
          className="hidden lg:inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] cursor-pointer"
          title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden rounded-md p-1 text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto p-2 space-y-3" aria-label="Main Navigation">
        {NAV_SECTIONS.map((sec) => (
          <div key={sec.title} className="space-y-0.5">
            {!sidebarCollapsed && (
              <div className="px-2.5 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-[var(--ink-faint)]">
                {sec.title}
              </div>
            )}
            {sec.items.map((item) => {
              const Icon = item.icon;
              const active = item.exact
                ? pathname === item.href || pathname.startsWith("/agents/profile/")
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={buildNavHref(item.href)}
                  onClick={() => setMobileMenuOpen(false)}
                  title={sidebarCollapsed ? item.label : item.subtitle}
                  className={`group flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[12px] font-semibold transition-colors ${
                    active
                      ? "bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]"
                      : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] border border-transparent"
                  }`}
                >
                  <Icon
                    className={`h-3.5 w-3.5 shrink-0 ${
                      active ? "text-[var(--accent)]" : "text-[var(--ink-muted)] group-hover:text-[var(--ink-primary)]"
                    }`}
                  />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </Link>
              );
            })}
          </div>
        ))}

        <div className="my-2 border-t border-[var(--border-soft)]" />

        <Link
          href={buildNavHref("/diagnostics")}
          onClick={() => setMobileMenuOpen(false)}
          title={sidebarCollapsed ? "Diagnostics" : undefined}
          className={`group flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[12px] font-semibold transition-colors ${
            pathname.startsWith("/diagnostics")
              ? "bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]"
              : "text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] border border-transparent"
          }`}
        >
          <Activity className="h-3.5 w-3.5 shrink-0" />
          {!sidebarCollapsed && <span className="truncate">Diagnostics &amp; Logs</span>}
        </Link>
      </nav>

      {/* Footer Info */}
      {!sidebarCollapsed && (
        <div className="border-t border-[var(--border-hairline)] p-3 text-[10.5px] text-[var(--ink-muted)] space-y-1">
          <div className="flex items-center justify-between">
            <span>Thresholds</span>
            <span className="font-mono-num font-bold text-[var(--ink-secondary)]">2.49 / 6.10</span>
          </div>
          <div className="flex items-center justify-between">
            <span>DELAYED_DELIVERY</span>
            <span className="font-mono-num text-[var(--emerald)] font-semibold">Excluded</span>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Desktop Sidebar */}
      <aside className={`hidden lg:block shrink-0 transition-[width] duration-200 ${sidebarCollapsed ? "w-[58px]" : "w-[228px]"}`}>
        <div className="sticky top-0 h-screen">{SidebarContent}</div>
      </aside>

      {/* Mobile Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden bg-slate-950/50">
          <div className="w-[240px] h-full">{SidebarContent}</div>
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Top Utility Bar */}
        <header className="sticky top-0 z-30 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-sm">
          <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-2.5">
            {/* Left: Mobile menu + View title */}
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden rounded-md border border-[var(--border-hairline)] p-1.5 text-[var(--ink-secondary)] cursor-pointer"
                aria-label="Open menu"
              >
                <Menu className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="text-[15px] font-extrabold tracking-tight text-[var(--ink-primary)] truncate">
                    {activeNav.label}
                  </h1>
                  {coverageInfo && (
                    <span
                      title="Actual ingested days vs selected calendar span"
                      className={`inline-flex items-center rounded-full border px-2 py-0.5 font-mono-num text-[10px] font-bold ${
                        coverageInfo.isPartial
                          ? "border-[var(--amber-border)] bg-[var(--amber-soft)] text-[var(--amber)]"
                          : "border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-muted)]"
                      }`}
                    >
                      {coverageInfo.actualDays}/{coverageInfo.expectedDays}d
                    </span>
                  )}
                  {summaryFetching && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-bold text-[var(--accent)]">
                      <RefreshCw className="h-2.5 w-2.5 animate-spin" />
                      Syncing
                    </span>
                  )}
                </div>
                <p className="hidden sm:block text-[11px] text-[var(--ink-muted)] truncate">{activeNav.subtitle}</p>
              </div>
            </div>

            {/* Right Controls */}
            <div className="flex flex-wrap items-center gap-1.5">
              {/* Date Range */}
              <div className="flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 px-2 py-1 text-[11.5px]">
                <input
                  type="date"
                  aria-label="Start date"
                  value={startDate}
                  onChange={(e) => e.target.value && setDateRange(e.target.value, endDate >= e.target.value ? endDate : e.target.value, "")}
                  className="bg-transparent font-mono-num text-[11px] font-semibold text-[var(--ink-primary)] focus:outline-none"
                />
                <span className="text-[var(--ink-faint)]">→</span>
                <input
                  type="date"
                  aria-label="End date"
                  value={endDate}
                  onChange={(e) => e.target.value && setDateRange(startDate <= e.target.value ? startDate : e.target.value, e.target.value, "")}
                  className="bg-transparent font-mono-num text-[11px] font-semibold text-[var(--ink-primary)] focus:outline-none"
                />
              </div>

              {/* 6 Presets */}
              <div className="hidden xl:inline-flex items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5">
                {PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id)}
                    className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                      activePreset === p.id
                        ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs"
                        : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Global Search (Enter or Search btn only) */}
              <form onSubmit={submitSearch} className="flex items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-[11.5px] focus-within:border-[var(--accent)]">
                <Search className="h-3.5 w-3.5 text-[var(--ink-muted)] mr-1.5 shrink-0" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={draftSearch}
                  onChange={(e) => setDraftSearch(e.target.value)}
                  placeholder="Search hub / AL / Cat3 ( / )"
                  className="w-[155px] sm:w-[190px] bg-transparent text-[11.5px] text-[var(--ink-primary)] placeholder:text-[var(--ink-faint)] focus:outline-none"
                />
                {draftSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftSearch("");
                      setGlobalQuery("");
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
                >
                  Go
                </button>
              </form>

              {/* Filters Toggle */}
              <button
                type="button"
                onClick={() => setFilterTrayOpen((o) => !o)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11.5px] font-semibold cursor-pointer ${
                  filterTrayOpen || activeFilterCount > 0
                    ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                }`}
              >
                <Filter className="h-3.5 w-3.5" />
                Filters
                {activeFilterCount > 0 && (
                  <span className="rounded-full bg-[var(--accent)] px-1.5 py-0.2 font-mono-num text-[10px] font-bold text-white">
                    {activeFilterCount}
                  </span>
                )}
                <ChevronDown className={`h-3 w-3 transition-transform ${filterTrayOpen ? "rotate-180" : ""}`} />
              </button>

              {/* Export XLSX */}
              <button
                type="button"
                disabled={exportingXlsx}
                onClick={() => exportActiveXlsx()}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer disabled:opacity-50"
                title="Download Excel report for active view"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-[var(--emerald)]" />
                <span className="hidden sm:inline">{exportingXlsx ? "Exporting..." : "XLSX"}</span>
              </button>

              {/* Refresh */}
              <button
                type="button"
                onClick={() => refreshAll()}
                className="inline-flex items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                title="Refresh server data"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${summaryFetching ? "animate-spin text-[var(--accent)]" : ""}`} />
              </button>

              {/* Health & Diagnostics Trigger */}
              <button
                type="button"
                onClick={() => setDiagnosticsOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1.5 text-[11px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                title="Open Diagnostics Console (Ctrl+Shift+D)"
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    health.data?.ok ? "bg-[var(--emerald)]" : health.isLoading ? "bg-[var(--amber)]" : "bg-[var(--rose)]"
                  }`}
                />
                <span className="hidden md:inline font-mono-num">
                  {health.data?.ok ? `${health.data.latencyMs}ms` : "Diag"}
                </span>
              </button>

              {/* Light / Dark Mode Toggle */}
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                title={theme === "dark" ? "Switch to Light mode" : "Switch to Dark mode"}
                aria-label="Toggle color theme"
              >
                {theme === "dark" ? <Sun className="h-3.5 w-3.5 text-[var(--amber)]" /> : <Moon className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          {/* Mobile/Tablet Preset strip when xl is hidden */}
          <div className="flex xl:hidden items-center gap-1 border-t border-[var(--border-soft)] px-4 py-1.5 overflow-x-auto">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className={`rounded px-2 py-0.5 text-[11px] font-semibold shrink-0 cursor-pointer ${
                  activePreset === p.id
                    ? "bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent-border)]"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Collapsible 8-Filter Cascading Tray */}
          {filterTrayOpen && (
            <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 px-4 py-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-2.5">
                {[
                  { key: "region" as const, label: "Region", opts: cascadingOptions.regions },
                  { key: "cl" as const, label: "CL", opts: cascadingOptions.cls },
                  { key: "al" as const, label: "AL", opts: cascadingOptions.als },
                  { key: "source_dc" as const, label: "Source DC", opts: cascadingOptions.source_dcs },
                  { key: "dexter" as const, label: "Dexter Hub", opts: cascadingOptions.dexters },
                  { key: "leg" as const, label: "Leg", opts: ["FORWARD", "REVERSE"] },
                  { key: "data_status" as const, label: "Data Status", opts: cascadingOptions.data_statuses },
                  { key: "category_3" as const, label: "Category 3", opts: cascadingOptions.categories },
                ].map((f) => (
                  <label key={f.key} className="flex flex-col gap-1 text-[10.5px] font-semibold text-[var(--ink-muted)]">
                    <span>{f.label}</span>
                    <select
                      value={filters[f.key]}
                      onChange={(e) => setFilter(f.key, e.target.value)}
                      className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1.5 text-[11.5px] font-medium text-[var(--ink-primary)] focus:border-[var(--accent)] focus:outline-none"
                    >
                      <option value="">All ({f.opts.length})</option>
                      {f.opts.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              <div className="mt-2.5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    resetAllFilters();
                    setDraftSearch("");
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset All Filters
                </button>
              </div>
            </div>
          )}

          {/* Active Filter Breadcrumbs */}
          {activePills.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border-soft)] bg-[var(--bg-subtle)]/30 px-4 py-1.5 text-[11px]">
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--ink-muted)] mr-1">
                Active Scope:
              </span>
              {activePills.map((p) => (
                <button
                  key={`${p.key}_${p.value}`}
                  type="button"
                  onClick={() => {
                    clearFilter(p.key);
                    if (p.key === "_global") setDraftSearch("");
                  }}
                  className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-semibold text-[var(--accent)] hover:opacity-80 cursor-pointer"
                >
                  <span className="opacity-70">{p.label}:</span>
                  <span>{p.value}</span>
                  <X className="h-3 w-3" />
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  resetAllFilters();
                  setDraftSearch("");
                }}
                className="ml-1 text-[11px] font-semibold text-[var(--ink-muted)] hover:text-[var(--rose)] cursor-pointer"
              >
                Clear all
              </button>
            </div>
          )}
        </header>

        {/* Page Container */}
        <main className="flex-1 p-4 space-y-4 max-w-[1680px] w-full mx-auto">
          {/* Errors or Approximation Warnings */}
          {summaryError && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--rose-border)] bg-[var(--rose-soft)] px-4 py-2.5 text-[12px] text-[var(--rose)]">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Backend error: {summaryError}</span>
              </div>
              <button
                type="button"
                onClick={() => setDiagnosticsOpen(true)}
                className="rounded border border-[var(--rose-border)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-bold text-[var(--rose)] cursor-pointer"
              >
                Inspect Diagnostics
              </button>
            </div>
          )}

          {(filteredModel?.catFilterFallbackUsed || filteredModel?.trendIsApprox) && !summaryError && (
            <div className="flex items-center gap-2 rounded-lg border border-[var(--amber-border)] bg-[var(--amber-soft)] px-3.5 py-2 text-[11.5px] text-[var(--amber)]">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>
                {filteredModel.catFilterFallbackUsed
                  ? "Matrix loading — Category 3 filter currently matches dominant-category hubs until matrix settles."
                  : "Trend chart displays network-wide curve while multi-dimension cross-filter fallback is active."}
              </span>
            </div>
          )}

          {!pathname.startsWith("/diagnostics") && <MetricRail />}

          {children}
        </main>
      </div>

      {/* Global Overlays */}
      <ServerWarmupOverlay
        healthData={health.data}
        isLoading={health.isLoading}
        onRetry={() => {
          void health.refetch();
        }}
      />
      <HubDrawer />
      <AgentDrawer />
      <PivotModal />
      <DiagnosticsDrawer />
    </div>
  );
}
