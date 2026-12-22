"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";

const MAX_RENDERED_OPTIONS = 150;

export function SearchableSelect({
  label,
  value,
  options,
  onChange,
  placeholder,
  searchPlaceholder,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (next: string) => void;
  placeholder?: string;
  searchPlaceholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const id = window.setTimeout(() => inputRef.current?.focus(), 10);
    const onPointerDown = (e: MouseEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => opt.toLowerCase().includes(q));
  }, [options, query]);

  const visible = useMemo(() => filtered.slice(0, MAX_RENDERED_OPTIONS), [filtered]);
  const hiddenCount = filtered.length - visible.length;

  const commit = (val: string) => {
    onChange(val);
    setOpen(false);
    setQuery("");
  };

  return (
    <div ref={containerRef} className="relative flex flex-col gap-1 text-[10.5px] font-semibold text-[var(--ink-muted)]">
      <span>{label}</span>
      <div className="relative flex items-center">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-haspopup="listbox"
          aria-expanded={open}
          className={`flex w-full items-center justify-between gap-1 rounded-md border px-2 py-1.5 text-left text-[11.5px] font-medium transition-colors cursor-pointer ${
            value
              ? "border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]"
              : "border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:border-[var(--border-strong,var(--accent-border))]"
          }`}
        >
          <span className="truncate">{value || placeholder || `All (${options.length})`}</span>
          <span className="flex items-center gap-0.5 shrink-0">
            {value && (
              <span
                role="button"
                tabIndex={-1}
                aria-label={`Clear ${label}`}
                onClick={(e) => {
                  e.stopPropagation();
                  commit("");
                }}
                className="rounded p-0.5 text-[var(--ink-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
              >
                <X className="h-3 w-3" />
              </span>
            )}
            <ChevronDown className={`h-3 w-3 text-[var(--ink-muted)] transition-transform ${open ? "rotate-180" : ""}`} />
          </span>
        </button>
      </div>

      {open && (
        <div
          role="listbox"
          aria-label={`${label} options`}
          className="absolute left-0 top-full z-50 mt-1 w-full min-w-[200px] max-w-[280px] rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-xl overflow-hidden"
        >
          <div className="flex items-center gap-1.5 border-b border-[var(--border-soft)] bg-[var(--bg-subtle)]/40 px-2 py-1.5">
            <Search className="h-3 w-3 text-[var(--ink-muted)] shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (query.trim() === "") commit("");
                  else if (visible.length > 0) commit(visible[0]);
                }
              }}
              placeholder={searchPlaceholder || `Search ${label.toLowerCase()}...`}
              className="w-full bg-transparent text-[11.5px] font-medium text-[var(--ink-primary)] placeholder:text-[var(--ink-faint)] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                aria-label="Clear filter search"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          <div className="max-h-[220px] overflow-y-auto py-1">
            <button
              type="button"
              role="option"
              aria-selected={value === ""}
              onClick={() => commit("")}
              className={`flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-[11.5px] hover:bg-[var(--bg-subtle)] cursor-pointer ${
                value === "" ? "font-bold text-[var(--accent)]" : "font-medium text-[var(--ink-secondary)]"
              }`}
            >
              <span>All ({options.length})</span>
              {value === "" && <Check className="h-3 w-3 shrink-0" />}
            </button>

            {visible.map((opt) => {
              const selected = opt === value;
              return (
                <button
                  key={opt}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => commit(opt)}
                  title={opt}
                  className={`flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-[11.5px] hover:bg-[var(--bg-subtle)] cursor-pointer ${
                    selected ? "bg-[var(--accent-soft)] font-bold text-[var(--accent)]" : "font-medium text-[var(--ink-primary)]"
                  }`}
                >
                  <span className="truncate">{opt}</span>
                  {selected && <Check className="h-3 w-3 shrink-0" />}
                </button>
              );
            })}

            {visible.length === 0 && (
              <div className="px-2.5 py-3 text-center text-[11px] text-[var(--ink-faint)]">
                No matches for &ldquo;{query}&rdquo;
              </div>
            )}

            {hiddenCount > 0 && (
              <div className="border-t border-[var(--border-soft)] px-2.5 py-1.5 text-center text-[10px] font-medium text-[var(--ink-muted)]">
                Showing first {MAX_RENDERED_OPTIONS} of {filtered.length} — type to narrow
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
