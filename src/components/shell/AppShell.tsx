"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useIsFetching } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Building2,
  CalendarRange,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  Filter,
  Globe2,
  Home,
  LayoutDashboard,
  Menu,
  Moon,
  RefreshCw,
  RotateCcw,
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
import { GlobalOmniSearch } from "./GlobalOmniSearch";
import { ServerWarmupOverlay } from "./ServerWarmupOverlay";
import { SearchableSelect } from "@/components/ui/SearchableSelect";
import { CaseTicketsModalProvider } from "@/components/overlays/CaseTicketsModalProvider";
import {
  ContentLoaderOverlay,
  NavigationProgress,
  useNavigationActions,
  usePreviousEntry,
} from "./NavigationProgress";

const PivotModal = dynamic(
  () => import("@/components/overlays/PivotModal").then((m) => m.PivotModal),
  { ssr: false }
);
const DiagnosticsDrawer = dynamic(
  () => import("@/components/diagnostics/DiagnosticsDrawer").then((m) => m.DiagnosticsDrawer),
  { ssr: false }
);

interface NavItem {
  href: string;
  label: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavSection {
  title: string;
  items: NavItem[];
}

const NAV_SECTIONS: NavSection[] = [
  {
    title: "Overview",
    items: [
      { href: "/overview", label: "Overview", subtitle: "Network KPIs, trend, category drivers and breaching hubs", icon: LayoutDashboard },
    ],
  },
  {
    title: "Network",
    items: [
      { href: "/regions", label: "Regions", subtitle: "Regional EI and drill-down", icon: Globe2 },
      { href: "/cl", label: "CL", subtitle: "Cluster Lead view", icon: Users },
      { href: "/al", label: "AL", subtitle: "Area Lead view", icon: Users },
      { href: "/source-dc", label: "Source DC", subtitle: "Source DC directory and profiles", icon: Building2 },
      { href: "/dexters", label: "Dexters", subtitle: "Dexter hub directory and profiles", icon: Warehouse },
      { href: "/agents", label: "Agents", subtitle: "Agent directory and profiles", icon: UserCheck },
    ],
  },
  {
    title: "Analysis",
    items: [
      { href: "/cat3", label: "Category 3", subtitle: "Category mix, pareto and cross-pivot", icon: Tags },
      { href: "/weekly", label: "Weekly Matrix", subtitle: "Sun–Sat weekly cohort grid", icon: CalendarRange },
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
  const { goBack } = useNavigationActions();
  const previousEntry = usePreviousEntry();
  const health = useHealthStatus();
  const activeFetchingCount = useIsFetching({
    queryKey: ["esc"],
    predicate: (q) => {
      if (q.queryKey[1] === "health") return false;
      const meta = q.meta as { silent?: boolean } | undefined;
      return meta?.silent !== true;
    },
  });
  const anyEscFetching = activeFetchingCount > 0;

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
    cascadingOptions,
    filteredModel,
    summaryFetching,
    summaryError,
    setDiagnosticsOpen,
    refreshAll,
    exportActiveXlsx,
    exportingXlsx,
    exportQueueProgress,
  } = useWorkspace();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [filterTrayOpen, setFilterTrayOpen] = useState(false);
  const [draftSearch, setDraftSearch] = useState(globalQuery);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraftSearch(globalQuery);
  }, [globalQuery]);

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

  const profileMeta = useMemo<{
    backHref: string;
    backLabel: string;
    kind: string;
    entity: string;
  } | null>(() => {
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
    if (pathname.startsWith("/source-dc/")) {
      const entity = seg("/source-dc/");
      if (entity) return { backHref: "/source-dc", backLabel: "Source DCs", kind: "Source DC Profile", entity };
    }
    if (pathname.startsWith("/dexters/")) {
      const entity = seg("/dexters/");
      if (entity) return { backHref: "/dexters", backLabel: "Dexters", kind: "Dexter Profile", entity };
    }
    if (pathname.startsWith("/hubs/")) {
      const entity = seg("/hubs/");
      if (entity) return { backHref: "/dexters", backLabel: "Dexters", kind: "Dexter Profile", entity };
    }
    if (pathname.startsWith("/agents/profile/")) {
      const entity = seg("/agents/profile/");
      if (entity) return { backHref: "/agents", backLabel: "Agents", kind: "Agent Profile", entity };
    }
    if (pathname.startsWith("/agents/")) {
      const entity = seg("/agents/");
      if (entity && !AGENT_SUBDIRS.has(entity)) {
        return { backHref: "/agents", backLabel: "Agents", kind: "Agent Profile", entity };
      }
    }
    if (pathname.startsWith("/regions/")) {
      const entity = seg("/regions/");
      if (entity) return { backHref: "/regions", backLabel: "Regions", kind: "Region Profile", entity };
    }
    if (pathname.startsWith("/cl/")) {
      const entity = seg("/cl/");
      if (entity) return { backHref: "/cl", backLabel: "CL View", kind: "CL Profile", entity };
    }
    if (pathname.startsWith("/al/")) {
      const entity = seg("/al/");
      if (entity) return { backHref: "/al", backLabel: "AL View", kind: "AL Profile", entity };
    }
    if (pathname.startsWith("/cat3/")) {
      const entity = seg("/cat3/");
      if (entity) return { backHref: "/cat3", backLabel: "Category 3", kind: "Category 3 Profile", entity };
    }
    return null;
  }, [pathname]);

  const isFocusedProfile = Boolean(profileMeta);

  const activeNav = useMemo(() => {
    if (pathname.startsWith("/diagnostics")) {
      return { label: "Diagnostics", subtitle: "Upstream health, API traces and data contracts" };
    }
    if (profileMeta) {
      return { label: `${profileMeta.kind} · ${profileMeta.entity}`, subtitle: "Focused single-entity profile" };
    }
    const match = ALL_NAV_ITEMS.find((n) => pathname === n.href);
    if (match) return match;
    return ALL_NAV_ITEMS.find((n) => pathname.startsWith(`${n.href}/`)) || ALL_NAV_ITEMS[0];
  }, [pathname, profileMeta]);

  const buildNavHref = (base: string) => {
    const sp = new URLSearchParams();
    for (const key of ["start", "end", "preset"]) {
      const val = searchParams.get(key);
      if (val) sp.set(key, val);
    }
    const qs = sp.toString();
    return qs ? `${base}?${qs}` : base;
  };
  const buildProfileBackHref = (base: string) => {
    const sp = new URLSearchParams();
    const s = searchParams.get("start");
    const e = searchParams.get("end");
    const p = searchParams.get("preset");
    if (s) sp.set("start", s);
    if (e) sp.set("end", e);
    if (p) sp.set("preset", p);
    const qs = sp.toString();
    return qs ? `${base}?${qs}` : base;
  };

  const activePills = useMemo(() => {
    const pills: { key: keyof GlobalFilters | "_global"; label: string; value: string; display?: string }[] = [];
    (Object.keys(filters) as (keyof GlobalFilters)[]).forEach((k) => {
      if (filters[k]) {
        pills.push({
          key: k,
          label: FILTER_LABELS[k],
          value: filters[k],
          display: k === "leg" && filters[k].toUpperCase() === "FORWARD" ? "Forward" : filters[k],
        });
      }
    });
    if (globalQuery) pills.push({ key: "_global", label: "Search", value: globalQuery });
    return pills;
  }, [filters, globalQuery]);

  const SidebarContent = (
    <div className="flex h-full flex-col border-r border-[var(--border-hairline)] bg-[var(--bg-surface)]">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] px-3.5 py-3">
        {!sidebarCollapsed && (
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 shrink-0 rounded-sm bg-[var(--accent)]" />
              <span className="truncate text-[13px] font-extrabold tracking-tight text-[var(--ink-primary)]">Escalation Intel</span>
            </div>
            <div className="pl-4 text-[11px] font-medium text-[var(--ink-muted)]">Pan-India Operations</div>
          </div>
        )}
        <button
          type="button"
          onClick={() => setSidebarCollapsed((c) => !c)}
          className="hidden h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)] lg:inline-flex"
          title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="cursor-pointer rounded-md p-1 text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 space-y-3 overflow-y-auto p-2" aria-label="Main Navigation">
        {NAV_SECTIONS.map((sec) => (
          <div key={sec.title} className="space-y-0.5">
            {!sidebarCollapsed && (
              <div className="px-2.5 pb-1 text-[11px] font-bold uppercase tracking-wider text-[var(--ink-faint)]">
                {sec.title}
              </div>
            )}
            {sec.items.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={buildNavHref(item.href)}
                  prefetch={false}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setMobileMenuOpen(false)}
                  title={sidebarCollapsed ? item.label : item.subtitle}
                  className={`group flex items-center gap-2 rounded-md border px-2 py-1 text-[12px] font-semibold transition-colors ${
                    active
                      ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "border-transparent text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${active ? "text-[var(--accent)]" : "text-[var(--ink-muted)] group-hover:text-[var(--ink-primary)]"}`} />
                  {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="border-t border-[var(--border-hairline)] p-2.5 text-[11px] text-[var(--ink-muted)]">
        {!sidebarCollapsed && (
          <div className="mb-2 space-y-1 px-1">
            <div className="flex items-center justify-between">
              <span>Thresholds</span>
              <span className="font-mono-num font-bold text-[var(--ink-secondary)]">2.49 / 6.10</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Delayed Delivery</span>
              <span className="font-semibold text-[var(--amber)]">Excluded from EI</span>
            </div>
          </div>
        )}
        <div className={`flex items-center gap-1 ${sidebarCollapsed ? "flex-col" : "justify-between"}`}>
          <Link
            href="/diagnostics"
            prefetch={false}
            className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-[11.5px] font-semibold text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
            title="Diagnostics"
          >
            <Activity className="h-3.5 w-3.5 shrink-0" />
            {!sidebarCollapsed && <span>Diagnostics</span>}
          </Link>
          <div className={`flex items-center gap-1 ${sidebarCollapsed ? "flex-col" : ""}`}>
            <button
              type="button"
              onClick={() => {
                if (!anyEscFetching && !summaryFetching) refreshAll();
              }}
              disabled={anyEscFetching || summaryFetching}
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-60"
              title="Refresh server data"
              aria-label="Refresh server data"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${anyEscFetching || summaryFetching ? "animate-spin text-[var(--accent)]" : ""}`} />
            </button>
            <button
              type="button"
              onClick={() => setDiagnosticsOpen(true)}
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
              title="Open Diagnostics Console (Ctrl+Shift+D)"
              aria-label="Server health status"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  health.data?.ok ? "bg-[var(--emerald)]" : health.isLoading ? "bg-[var(--amber)]" : "bg-[var(--rose)]"
                }`}
              />
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
              title={theme === "dark" ? "Switch to Light mode" : "Switch to Dark mode"}
              aria-label="Toggle color theme"
            >
              {theme === "dark" ? <Sun className="h-3.5 w-3.5 text-[var(--amber)]" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <CaseTicketsModalProvider>
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <NavigationProgress />
      {!isFocusedProfile && (
        <aside className={`hidden shrink-0 transition-[width] duration-200 lg:block ${sidebarCollapsed ? "w-[54px]" : "w-[192px]"}`}>
          <div className="sticky top-0 h-screen">{SidebarContent}</div>
        </aside>
      )}

      {!isFocusedProfile && mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex bg-slate-950/50 lg:hidden">
          <div className="h-full w-[240px]">{SidebarContent}</div>
          <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 border-b border-[var(--border-hairline)] bg-[var(--bg-surface)]/95 backdrop-blur-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 sm:px-3">
            <div className="flex min-w-0 items-center gap-2.5">
              {!isFocusedProfile && (
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="cursor-pointer rounded-md border border-[var(--border-hairline)] p-1.5 text-[var(--ink-secondary)] lg:hidden"
                  aria-label="Open menu"
                >
                  <Menu className="h-4 w-4" />
                </button>
              )}
              {isFocusedProfile && profileMeta ? (
                <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    onClick={() => goBack(buildProfileBackHref(profileMeta.backHref))}
                    className="inline-flex max-w-[240px] shrink-0 cursor-pointer items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/60 px-2.5 py-1 text-[12px] font-bold text-[var(--ink-secondary)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
                    <span className="hidden truncate sm:inline">
                      {previousEntry && previousEntry.href.split("?")[0] !== pathname
                        ? `Back to ${previousEntry.label}`
                        : profileMeta.backLabel}
                    </span>
                    <span className="sm:hidden">Back</span>
                  </button>
                  <Link
                    href={buildProfileBackHref("/overview")}
                    prefetch={false}
                    title="Go to Overview"
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1 text-[12px] font-semibold text-[var(--ink-muted)] transition-colors hover:border-[var(--accent-border)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
                  >
                    <Home className="h-3.5 w-3.5 shrink-0" />
                    <span className="hidden md:inline">Overview</span>
                  </Link>
                  <span className="hidden h-4 w-px bg-[var(--border-hairline)] sm:inline-block" />
                  <span className="truncate text-[13px] font-extrabold tracking-tight text-[var(--ink-primary)] sm:text-[14px]">
                    {profileMeta.kind}
                  </span>
                </div>
              ) : (
                <div className="min-w-0">
                  <h1 className="truncate text-[15px] font-extrabold tracking-tight text-[var(--ink-primary)]">{activeNav.label}</h1>
                  <p className="hidden truncate text-[12px] text-[var(--ink-muted)] sm:block">{activeNav.subtitle}</p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <div className="flex max-w-full items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/50 px-1.5 py-1 text-[11.5px] sm:px-2 sm:text-[12px]">
                <input
                  type="date"
                  aria-label="Start date"
                  value={startDate}
                  onChange={(e) => e.target.value && setDateRange(e.target.value, endDate >= e.target.value ? endDate : e.target.value, "")}
                  className="w-[106px] bg-transparent font-mono-num text-[11.5px] font-semibold text-[var(--ink-primary)] focus:outline-none sm:w-auto sm:text-[12px]"
                />
                <span className="text-[var(--ink-faint)]">→</span>
                <input
                  type="date"
                  aria-label="End date"
                  value={endDate}
                  onChange={(e) => e.target.value && setDateRange(startDate <= e.target.value ? startDate : e.target.value, e.target.value, "")}
                  className="w-[106px] bg-transparent font-mono-num text-[11.5px] font-semibold text-[var(--ink-primary)] focus:outline-none sm:w-auto sm:text-[12px]"
                />
              </div>

              <div className="hidden items-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-0.5 xl:inline-flex">
                {PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p.id)}
                    className={`cursor-pointer rounded px-2 py-1 text-[12px] font-semibold transition-colors ${
                      activePreset === p.id
                        ? "bg-[var(--bg-surface)] text-[var(--accent)] shadow-2xs"
                        : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {!isFocusedProfile && (
                <>
                  <GlobalOmniSearch draftSearch={draftSearch} setDraftSearch={setDraftSearch} inputRef={searchInputRef} />

                  <button
                    type="button"
                    onClick={() => setFilterTrayOpen((o) => !o)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[12px] font-semibold ${
                      filterTrayOpen || activeFilterCount > 0
                        ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                        : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    <Filter className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Filters</span>
                    {activeFilterCount > 0 && (
                      <span className="rounded-full bg-[var(--accent-solid)] px-1.5 font-mono-num text-[10px] font-bold text-white">
                        {activeFilterCount}
                      </span>
                    )}
                    <ChevronDown className={`h-3 w-3 transition-transform ${filterTrayOpen ? "rotate-180" : ""}`} />
                  </button>
                </>
              )}

              {isFocusedProfile && (
                <button
                  type="button"
                  onClick={() => refreshAll()}
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                  title="Refresh data"
                  aria-label="Refresh data"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${anyEscFetching || summaryFetching ? "animate-spin text-[var(--accent)]" : ""}`} />
                </button>
              )}

              <button
                type="button"
                disabled={exportingXlsx}
                onClick={() => exportActiveXlsx()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[var(--emerald-border)] bg-[var(--emerald-soft)]/70 px-2.5 py-1.5 text-[12px] font-bold text-[var(--emerald)] transition-colors hover:bg-[var(--emerald-soft)] disabled:opacity-70"
                title="Download Excel report (.xlsx) for this page"
              >
                <FileSpreadsheet className={`h-3.5 w-3.5 shrink-0 ${exportingXlsx ? "animate-pulse" : ""}`} />
                <span>
                  {!exportingXlsx
                    ? "XLSX"
                    : exportQueueProgress?.status === "queued" && exportQueueProgress.ahead > 0
                    ? `Queue #${exportQueueProgress.position}`
                    : exportQueueProgress?.status === "downloading"
                    ? "Downloading..."
                    : "Building..."}
                </span>
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex cursor-pointer items-center justify-center rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] lg:hidden"
                title={theme === "dark" ? "Switch to Light mode" : "Switch to Dark mode"}
                aria-label="Toggle color theme"
              >
                {theme === "dark" ? <Sun className="h-3.5 w-3.5 text-[var(--amber)]" /> : <Moon className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto border-t border-[var(--border-soft)] px-3 py-1.5 sm:px-4 xl:hidden">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className={`shrink-0 cursor-pointer rounded px-2 py-0.5 text-[12px] font-semibold ${
                  activePreset === p.id
                    ? "border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {!isFocusedProfile && filterTrayOpen && (
            <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-subtle)]/40 px-4 py-3">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-8">
                {[
                  { key: "region" as const, label: "Region", opts: cascadingOptions.regions },
                  { key: "cl" as const, label: "CL", opts: cascadingOptions.cls },
                  { key: "al" as const, label: "AL", opts: cascadingOptions.als },
                  { key: "source_dc" as const, label: "Source DC", opts: cascadingOptions.source_dcs },
                  { key: "dexter" as const, label: "Dexter Hub", opts: cascadingOptions.dexters },
                ].map((f) => (
                  <SearchableSelect key={f.key} label={f.label} value={filters[f.key]} options={f.opts} onChange={(val) => setFilter(f.key, val)} />
                ))}
                <label className="flex flex-col gap-1 text-[12px] font-semibold text-[var(--ink-muted)]">
                  <span>Leg</span>
                  <select
                    value={filters.leg}
                    onChange={(e) => setFilter("leg", e.target.value)}
                    className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1.5 text-[12px] font-medium text-[var(--ink-primary)] focus:border-[var(--accent)] focus:outline-none"
                  >
                    <option value="">All legs</option>
                    <option value="FORWARD">Forward</option>
                    <option value="REVERSE">Reverse</option>
                    <option value="DELAYED_DELIVERY">Delayed Delivery (Tickets)</option>
                  </select>
                </label>
                <label className="flex flex-col gap-1 text-[12px] font-semibold text-[var(--ink-muted)]">
                  <span>Data Status</span>
                  <select
                    value={filters.data_status}
                    onChange={(e) => setFilter("data_status", e.target.value)}
                    className="rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1.5 text-[12px] font-medium text-[var(--ink-primary)] focus:border-[var(--accent)] focus:outline-none"
                  >
                    <option value="">All ({cascadingOptions.data_statuses.length})</option>
                    {cascadingOptions.data_statuses.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </label>
                <SearchableSelect label="Category 3" value={filters.category_3} options={cascadingOptions.categories} onChange={(val) => setFilter("category_3", val)} />
              </div>
              <div className="mt-2.5 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    resetAllFilters();
                    setDraftSearch("");
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-[12px] font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]"
                >
                  <RotateCcw className="h-3 w-3" />
                  Reset All Filters
                </button>
              </div>
            </div>
          )}

          {!isFocusedProfile && activePills.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border-soft)] bg-[var(--bg-subtle)]/30 px-4 py-1.5 text-[12px]">
              <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">Active:</span>
              {activePills.map((p) => (
                <button
                  key={`${p.key}_${p.value}`}
                  type="button"
                  onClick={() => {
                    clearFilter(p.key);
                    if (p.key === "_global") setDraftSearch("");
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 font-semibold text-[var(--accent)] hover:opacity-80"
                >
                  <span className="opacity-70">{p.label}:</span>
                  <span>{p.display || p.value}</span>
                  <X className="h-3 w-3" />
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  resetAllFilters();
                  setDraftSearch("");
                }}
                className="ml-1 cursor-pointer text-[12px] font-semibold text-[var(--ink-muted)] hover:text-[var(--rose)]"
              >
                Clear all
              </button>
            </div>
          )}
        </header>

        <main className="relative mx-auto w-full min-w-0 max-w-[1680px] flex-1 space-y-3 overflow-x-clip p-2.5 sm:p-3">
          <ContentLoaderOverlay />
          {!isFocusedProfile && summaryError && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--rose-border)] bg-[var(--rose-soft)] px-4 py-2.5 text-[13px] text-[var(--rose)]">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Backend error: {summaryError}</span>
              </div>
              <button
                type="button"
                onClick={() => setDiagnosticsOpen(true)}
                className="cursor-pointer rounded border border-[var(--rose-border)] bg-[var(--bg-surface)] px-2.5 py-1 text-[12px] font-bold text-[var(--rose)]"
              >
                Inspect Diagnostics
              </button>
            </div>
          )}

          {!isFocusedProfile && (filteredModel?.catFilterFallbackUsed || filteredModel?.trendIsApprox) && !summaryError && (
            <div className="flex items-center gap-2 rounded-lg border border-[var(--amber-border)] bg-[var(--amber-soft)] px-3.5 py-2 text-[12px] text-[var(--amber)]">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>
                {filteredModel.catFilterFallbackUsed
                  ? "Category 3 matrix is still loading — dominant-category hubs are shown until it settles."
                  : "Trend chart shows the network-wide curve while a multi-dimension cross-filter fallback is active."}
              </span>
            </div>
          )}

          {children}
        </main>
      </div>

      <ServerWarmupOverlay
        healthData={health.data}
        isLoading={health.isLoading}
        onRetry={() => {
          void health.refetch();
        }}
      />
      <PivotModal />
      <DiagnosticsDrawer />
      {exportingXlsx && exportQueueProgress && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 z-[1200] flex items-center gap-2.5 rounded-lg border border-[var(--emerald-border)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-[12px] shadow-xl"
        >
          <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-[var(--border-strong)] border-t-[var(--emerald)]" />
          <div className="leading-tight">
            <div className="font-bold text-[var(--ink-primary)]">
              {exportQueueProgress.status === "queued" && exportQueueProgress.ahead > 0
                ? `In Excel Queue (#${exportQueueProgress.position} of ${exportQueueProgress.queueLength})`
                : exportQueueProgress.status === "downloading"
                ? "Downloading Excel file..."
                : "Generating your Excel file..."}
            </div>
            <div className="text-[11px] text-[var(--ink-muted)]">
              {exportQueueProgress.status === "queued" && exportQueueProgress.ahead > 0
                ? `${exportQueueProgress.ahead} ${exportQueueProgress.ahead === 1 ? "user" : "users"} ahead — you can keep browsing`
                : "Preparing formatted workbook with Agent Defaulters & Tickets"}
            </div>
          </div>
        </div>
      )}
    </div>
    </CaseTicketsModalProvider>
  );
}
