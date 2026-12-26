"use client";

import React from "react";
import { ChevronRight } from "lucide-react";
import { AppLink } from "@/components/layout/PreserveQueryLink";
import { FWD_EI_THRESHOLD, REV_EI_THRESHOLD, type SummaryKpi } from "@/lib/contracts/escalation";
import { calcWeightedEI, fmtEI, fmtInt } from "@/lib/aggregation/math";
import { EiBadge } from "@/components/ui/Badges";

export interface Crumb {
  label: string;
  href?: string;
}

export function PageHeader({
  title,
  subtitle,
  breadcrumbs = [],
  actions,
  profileType,
  metaRow,
}: {
  title: string;
  subtitle?: string;
  breadcrumbs?: Crumb[];
  actions?: React.ReactNode;
  profileType?: string;
  metaRow?: React.ReactNode;
}) {
  return (
    <div
      className={`flex flex-wrap items-start justify-between gap-3 ${
        profileType
          ? "rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-4 py-3.5 shadow-card sm:px-5 sm:py-4"
          : ""
      }`}
    >
      <div className="min-w-0 flex-1">
        {breadcrumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="mb-1.5 flex flex-wrap items-center gap-1 text-[12px] text-[var(--ink-muted)]">
            {breadcrumbs.map((b, i) => (
              <React.Fragment key={`${b.label}-${i}`}>
                {i > 0 && <ChevronRight className="h-3.5 w-3.5 text-[var(--ink-faint)]" />}
                {b.href ? (
                  <AppLink href={b.href} className="font-medium hover:text-[var(--accent)] hover:underline">
                    {b.label}
                  </AppLink>
                ) : (
                  <span className="font-semibold text-[var(--ink-secondary)]">{b.label}</span>
                )}
              </React.Fragment>
            ))}
          </nav>
        )}
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {profileType && (
            <span className="inline-flex shrink-0 items-center rounded-md border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wider text-[var(--accent)]">
              {profileType}
            </span>
          )}
          <h2 className="break-words text-[20px] font-extrabold tracking-tight text-[var(--ink-primary)] sm:text-[22px]">
            {title}
          </h2>
        </div>
        {subtitle && <p className="mt-1 text-[12.5px] text-[var(--ink-muted)]">{subtitle}</p>}
        {metaRow && <div className="mt-2.5 flex flex-wrap items-center gap-2">{metaRow}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function SectionCard({
  title,
  subtitle,
  actions,
  children,
  className = "",
  bodyClassName = "",
}: {
  title?: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section
      className={`overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-card ${className}`}
    >
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-soft)] px-4 py-3">
          <div className="min-w-0">
            {title && <h3 className="text-[14px] font-bold text-[var(--ink-primary)]">{title}</h3>}
            {subtitle && <p className="mt-0.5 text-[12px] text-[var(--ink-muted)]">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={bodyClassName || "p-4"}>{children}</div>
    </section>
  );
}

function KpiCell({
  label,
  value,
  sub,
  badge,
  accentClass = "",
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  badge?: React.ReactNode;
  accentClass?: string;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5 px-4 py-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[12px] font-bold text-[var(--ink-secondary)]">{label}</span>
        {badge}
      </div>
      <div className={`font-mono-num text-[26px] font-extrabold leading-tight tracking-tight ${accentClass || "text-[var(--ink-primary)]"}`}>
        {value}
      </div>
      {sub !== undefined && <div className="truncate text-[12px] font-medium text-[var(--ink-muted)]">{sub}</div>}
    </div>
  );
}

export interface MetricKpiItem {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  badge?: React.ReactNode;
  accentClass?: string;
}

/** Entity- or dimension-scoped 4-card KPI strip for directories and sub-pages. */
export function MetricKpiStrip({
  items,
  loading,
  ariaLabel = "Page KPIs",
}: {
  items: MetricKpiItem[];
  loading?: boolean;
  ariaLabel?: string;
}) {
  const placeholder = <div className="h-7 w-20 animate-pulse rounded bg-[var(--bg-subtle)]" />;
  return (
    <section
      aria-label={ariaLabel}
      className="grid grid-cols-1 divide-y divide-[var(--border-soft)] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-card sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-4"
    >
      {items.map((item) => (
        <KpiCell
          key={item.label}
          label={item.label}
          value={loading ? placeholder : item.value}
          badge={item.badge}
          accentClass={item.accentClass}
          sub={loading ? "Loading..." : item.sub}
        />
      ))}
    </section>
  );
}

export function SummaryKpiStrip({
  summary,
  loading,
  contextLabel = "Pan-India",
}: {
  summary?: Partial<SummaryKpi>;
  loading?: boolean;
  contextLabel?: string;
}) {
  const fwdEI = summary ? calcWeightedEI(summary.total_forward_task, summary.total_ofd) : null;
  const revEI = summary ? calcWeightedEI(summary.total_reverse_task, summary.total_ofp) : null;

  const placeholder = <div className="h-7 w-24 animate-pulse rounded bg-[var(--bg-subtle)]" />;

  return (
    <section
      aria-label={`${contextLabel} escalation KPIs`}
      className="grid grid-cols-1 divide-y divide-[var(--border-soft)] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-card sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-4"
    >
      <KpiCell
        label="Forward EI (/1k OFD)"
        value={loading ? placeholder : fmtEI(fwdEI)}
        badge={<EiBadge value={fwdEI} threshold={FWD_EI_THRESHOLD} />}
        accentClass="text-[#4F46E5] dark:text-[#818CF8]"
        sub={summary ? `${fmtInt(summary.total_forward_task)} Fwd (incl. Delayed) / ${fmtInt(summary.total_ofd)} OFD` : "Loading..."}
      />
      <KpiCell
        label="Reverse EI (/1k OFP)"
        value={loading ? placeholder : fmtEI(revEI)}
        badge={<EiBadge value={revEI} threshold={REV_EI_THRESHOLD} />}
        accentClass="text-[#0F766E] dark:text-[#2DD4BF]"
        sub={summary ? `${fmtInt(summary.total_reverse_task)} Rev / ${fmtInt(summary.total_ofp)} OFP` : "Loading..."}
      />
      <KpiCell
        label="Total Escalation Tasks"
        value={loading ? placeholder : fmtInt(summary?.total_tasks)}
        sub={summary ? `Fwd ${fmtInt(summary.total_forward_task)} · Rev ${fmtInt(summary.total_reverse_task)}` : "Forward + Reverse"}
      />
      <KpiCell
        label="Category 3 Tagged Tasks"
        value={loading ? placeholder : fmtInt(summary?.total_cat3_tasks)}
        sub={
          summary
            ? summary.unique_dexters || summary.unique_source_dcs
              ? `${fmtInt(summary.unique_dexters)} Dexters · ${fmtInt(summary.unique_source_dcs)} Source DCs`
              : "Delayed Delivery counted as Forward"
            : "—"
        }
      />
    </section>
  );
}

export interface RankedNumberItem {
  key: string;
  label: string;
  sublabel?: string;
  value: number | null | undefined;
  threshold?: number;
  count?: number;
  sharePct?: number;
  color?: string;
  href?: string;
  onClick?: () => void;
}

/** Single high-contrast card listing ranked metrics as readable numbers (replaces bar graphs). */
export function RankedNumbersCard({
  title,
  subtitle,
  items,
  valueLabel = "Value",
  emptyText = "No records.",
  formatValue,
}: {
  title: string;
  subtitle?: string;
  items: RankedNumberItem[];
  valueLabel?: string;
  emptyText?: string;
  formatValue?: (val: number | null | undefined) => string;
}) {
  return (
    <SectionCard title={title} subtitle={subtitle} bodyClassName="p-0">
      {items.length === 0 ? (
        <div className="px-4 py-8 text-center text-[12.5px] text-[var(--ink-muted)]">{emptyText}</div>
      ) : (
        <div className="divide-y divide-[var(--border-soft)]">
          <div className="flex items-center justify-between bg-[var(--bg-subtle)]/70 px-4 py-2 text-[11px] font-bold uppercase tracking-wide text-[var(--ink-muted)]">
            <span># · Name</span>
            <span>{valueLabel}</span>
          </div>
          {items.map((item, idx) => {
            const inner = (
              <>
                <div className="flex min-w-0 items-center gap-2.5">
                  {item.color ? (
                    <span
                      className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                  ) : (
                    <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-[var(--bg-subtle)] font-mono-num text-[11px] font-bold text-[var(--ink-secondary)]">
                      {idx + 1}
                    </span>
                  )}
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-bold text-[var(--ink-primary)]" title={item.label}>
                      {item.label}
                    </div>
                    {item.sublabel && (
                      <div className="truncate text-[11.5px] font-medium text-[var(--ink-muted)]">
                        {item.sublabel}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {item.threshold !== undefined ? (
                    <EiBadge value={item.value ?? null} threshold={item.threshold} />
                  ) : (
                    <span className="font-mono-num text-[14px] font-extrabold text-[var(--ink-primary)]">
                      {formatValue ? formatValue(item.value) : fmtInt(item.value ?? 0)}
                    </span>
                  )}
                  {item.sharePct !== undefined && (
                    <span className="w-[46px] text-right font-mono-num text-[11.5px] font-semibold text-[var(--ink-muted)]">
                      {item.sharePct.toFixed(1)}%
                    </span>
                  )}
                </div>
              </>
            );

            if (item.href) {
              return (
                <AppLink
                  key={item.key}
                  href={item.href}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-[var(--accent-soft)]"
                >
                  {inner}
                </AppLink>
              );
            }
            if (item.onClick) {
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={item.onClick}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors hover:bg-[var(--accent-soft)]"
                >
                  {inner}
                </button>
              );
            }
            return (
              <div key={item.key} className="flex items-center justify-between gap-3 px-4 py-2.5">
                {inner}
              </div>
            );
          })}
        </div>
      )}
    </SectionCard>
  );
}

export function fmtDateShort(ymd?: string | null): string {
  if (!ymd) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd);
  if (!m) return ymd;
  return `${m[3]}/${m[2]}`;
}
