import React from "react";

export default function AppLoading() {
  return (
    <div className="space-y-5 animate-pulse" aria-busy="true" aria-label="Loading view">
      {/* Header skeleton */}
      <div className="space-y-2">
        <div className="h-7 w-48 rounded-md bg-[var(--bg-subtle)]" />
        <div className="h-4 w-80 max-w-full rounded bg-[var(--bg-subtle)]" />
      </div>

      {/* 4-card KPI strip skeleton */}
      <div className="grid grid-cols-1 divide-y divide-[var(--border-soft)] overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] sm:grid-cols-2 sm:divide-x sm:divide-y-0 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="space-y-2.5 px-4 py-4">
            <div className="h-3.5 w-28 rounded bg-[var(--bg-subtle)]" />
            <div className="h-7 w-24 rounded bg-[var(--bg-subtle)]" />
            <div className="h-3 w-40 rounded bg-[var(--bg-subtle)]" />
          </div>
        ))}
      </div>

      {/* Main content grid skeleton */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="h-[310px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4 xl:col-span-2">
          <div className="mb-4 h-4 w-36 rounded bg-[var(--bg-subtle)]" />
          <div className="h-[230px] w-full rounded-lg bg-[var(--bg-subtle)]/60" />
        </div>
        <div className="h-[310px] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-4">
          <div className="mb-4 h-4 w-36 rounded bg-[var(--bg-subtle)]" />
          <div className="mx-auto h-40 w-40 rounded-full border-[14px] border-[var(--bg-subtle)]" />
        </div>
      </div>

      {/* Table skeleton */}
      <div className="overflow-hidden rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)]">
        <div className="border-b border-[var(--border-soft)] px-4 py-3">
          <div className="h-4 w-44 rounded bg-[var(--bg-subtle)]" />
        </div>
        <div className="divide-y divide-[var(--border-soft)]">
          {[0, 1, 2, 3, 4].map((r) => (
            <div key={r} className="flex items-center gap-4 px-4 py-3">
              <div className="h-3.5 w-32 rounded bg-[var(--bg-subtle)]" />
              <div className="h-3.5 w-24 rounded bg-[var(--bg-subtle)]" />
              <div className="ml-auto h-3.5 w-16 rounded bg-[var(--bg-subtle)]" />
              <div className="h-3.5 w-16 rounded bg-[var(--bg-subtle)]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
