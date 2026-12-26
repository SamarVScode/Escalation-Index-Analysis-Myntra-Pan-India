"use client";

import React, { useMemo } from "react";
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
  type ChartData,
  type ChartOptions,
  type Plugin,
} from "chart.js";
import { Bar, Doughnut, Line } from "react-chartjs-2";
import { useTheme } from "@/components/providers/AppProviders";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  LineElement,
  PointElement,
  ArcElement,
  Tooltip,
  Legend,
  Filler
);

export const CHART_PALETTE = {
  cobalt: "#2563EB",
  teal: "#0D9488",
  emerald: "#059669",
  rose: "#E11D48",
  amber: "#D97706",
  slate: "#475569",
  violet: "#6D28D9",
  series: [
    "#2563EB", // Cobalt
    "#0D9488", // Teal
    "#D97706", // Amber
    "#E11D48", // Rose
    "#6D28D9", // Violet
    "#059669", // Emerald
    "#0284C7", // Sky
    "#EA580C", // Orange
    "#4F46E5", // Indigo
    "#DB2777", // Pink
    "#65A30D", // Lime
    "#0891B2", // Cyan
    "#9333EA", // Purple
    "#CA8A04", // Gold
    "#64748B", // Slate
  ],
};

/** Return a distinct, deterministic color for each category index. */
export function getDistinctCatColor(index: number): string {
  if (index < CHART_PALETTE.series.length) {
    return CHART_PALETTE.series[index];
  }
  const hue = Math.round((index * 137.508) % 360);
  return `hsl(${hue}, 68%, 48%)`;
}

export interface RefLine {
  value: number;
  label?: string;
  color?: string;
}

function useChartTheme() {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  return {
    isDark,
    gridColor: isDark ? "#1F2937" : "#E2E8F0",
    tickColor: isDark ? "#94A3B8" : "#64748B",
    labelColor: isDark ? "#E2E8F0" : "#0F172A",
    legendColor: isDark ? "#CBD5E1" : "#475569",
    tooltipBg: isDark ? "#111827" : "#FFFFFF",
    tooltipTitle: isDark ? "#F8FAFC" : "#0F172A",
    tooltipBody: isDark ? "#CBD5E1" : "#334155",
    tooltipBorder: isDark ? "#334155" : "#E2E8F0",
  };
}

function makeRefLinesPlugin(idSuffix: string, xRefs?: RefLine[], yRefs?: RefLine[]): Plugin {
  return {
    id: `escRefLines_${idSuffix}`,
    afterDatasetsDraw(chart) {
      const area = chart.chartArea;
      const xScale = chart.scales?.x;
      const yScale = chart.scales?.y1 || chart.scales?.y;
      if (!area) return;
      const c = chart.ctx;
      c.save();
      if (xScale && xRefs?.length) {
        for (const ref of xRefs) {
          const px = xScale.getPixelForValue(ref.value);
          if (px >= area.left && px <= area.right) {
            c.strokeStyle = ref.color || CHART_PALETTE.rose;
            c.lineWidth = 1.25;
            c.setLineDash([4, 3]);
            c.beginPath();
            c.moveTo(px, area.top);
            c.lineTo(px, area.bottom);
            c.stroke();
            if (ref.label) {
              c.setLineDash([]);
              c.fillStyle = ref.color || CHART_PALETTE.rose;
              c.font = "700 9.5px monospace";
              c.textAlign = "left";
              c.textBaseline = "top";
              c.fillText(ref.label, Math.min(px + 4, area.right - 60), area.top + 3);
            }
          }
        }
      }
      if (yScale && yRefs?.length) {
        for (const ref of yRefs) {
          const py = yScale.getPixelForValue(ref.value);
          if (py >= area.top && py <= area.bottom) {
            c.strokeStyle = ref.color || CHART_PALETTE.amber;
            c.lineWidth = 1.25;
            c.setLineDash([4, 3]);
            c.beginPath();
            c.moveTo(area.left, py);
            c.lineTo(area.right, py);
            c.stroke();
            if (ref.label) {
              c.setLineDash([]);
              c.fillStyle = ref.color || CHART_PALETTE.amber;
              c.font = "700 9.5px monospace";
              c.textAlign = "right";
              c.textBaseline = "bottom";
              c.fillText(ref.label, area.right - 4, Math.max(area.top + 11, py - 3));
            }
          }
        }
      }
      c.restore();
    },
  };
}

function EmptyChart({ text }: { text: string }) {
  return (
    <div className="flex h-full min-h-[175px] items-center justify-center text-xs font-medium text-[var(--ink-faint)]">
      {text}
    </div>
  );
}

// ── 1. Combo Bar (Tasks) + Dual Line (Fwd/Rev EI) ──────────────────────────
export function ComboTrendChart({
  labels,
  bars,
  bars2,
  line1,
  line2,
  barLabel = "Tasks",
  bar2Label = "Reverse tasks",
  line1Label = "Fwd EI (/1k)",
  line2Label = "Rev EI (/1k)",
  yRefLines,
  emptyText = "No trend data available",
}: {
  labels: string[];
  bars: number[];
  bars2?: number[];
  line1: (number | null)[];
  line2: (number | null)[];
  barLabel?: string;
  bar2Label?: string;
  line1Label?: string;
  line2Label?: string;
  yRefLines?: RefLine[];
  emptyText?: string;
}) {
  const th = useChartTheme();
  const plugin = useMemo(() => makeRefLinesPlugin("combo", undefined, yRefLines), [yRefLines]);

  if (!labels.length) return <EmptyChart text={emptyText} />;

  const data: ChartData<"bar" | "line", (number | null)[], string> = {
    labels,
    datasets: [
      {
        type: "bar" as const,
        label: barLabel,
        data: bars,
        backgroundColor: th.isDark ? "rgba(59,130,246,0.42)" : "rgba(37,99,235,0.35)",
        borderColor: th.isDark ? "rgba(96,165,250,0.65)" : "rgba(37,99,235,0.55)",
        borderWidth: 1,
        borderRadius: 3,
        stack: "tasks",
        yAxisID: "y",
        order: 3,
      },
      ...(bars2
        ? [
            {
              type: "bar" as const,
              label: bar2Label,
              data: bars2,
              backgroundColor: th.isDark ? "rgba(245,158,11,0.42)" : "rgba(217,119,6,0.35)",
              borderColor: th.isDark ? "rgba(251,191,36,0.65)" : "rgba(217,119,6,0.55)",
              borderWidth: 1,
              borderRadius: 3,
              stack: "tasks",
              yAxisID: "y",
              order: 4,
            },
          ]
        : []),
      {
        type: "line" as const,
        label: line1Label,
        data: line1,
        borderColor: CHART_PALETTE.cobalt,
        backgroundColor: "rgba(37,99,235,0.10)",
        borderWidth: 2,
        pointRadius: 2.5,
        pointHoverRadius: 5,
        tension: 0.25,
        yAxisID: "y1",
        order: 1,
      },
      {
        type: "line" as const,
        label: line2Label,
        data: line2,
        borderColor: CHART_PALETTE.teal,
        backgroundColor: "rgba(13,148,136,0.10)",
        borderWidth: 2,
        pointRadius: 2.5,
        pointHoverRadius: 5,
        tension: 0.25,
        yAxisID: "y1",
        order: 2,
      },
    ],
  };

  const options: ChartOptions<"bar"> = {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: "index", intersect: false },
    plugins: {
      legend: {
        position: "top",
        align: "end",
        labels: { boxWidth: 8, boxHeight: 8, usePointStyle: true, color: th.legendColor, font: { size: 10.5, weight: "bold" } },
      },
      tooltip: {
        backgroundColor: th.tooltipBg,
        titleColor: th.tooltipTitle,
        bodyColor: th.tooltipBody,
        borderColor: th.tooltipBorder,
        borderWidth: 1,
        padding: 10,
        cornerRadius: 8,
      },
    },
    scales: {
      x: { stacked: true, grid: { display: false }, ticks: { color: th.tickColor, font: { size: 10 } } },
      y: {
        position: "left",
        stacked: true,
        beginAtZero: true,
        grid: { color: th.gridColor },
        border: { display: false },
        ticks: { color: th.tickColor, font: { size: 10 } },
      },
      y1: {
        position: "right",
        beginAtZero: true,
        grid: { display: false },
        border: { display: false },
        ticks: { color: th.tickColor, font: { size: 10 }, callback: (v) => `${v}/1k` },
      },
    },
  };

  return (
    <div className="h-full min-h-[215px] w-full">
      <Bar data={data as ChartData<"bar", number[], string>} options={options} plugins={[plugin]} />
    </div>
  );
}

// ── 2. Donut Chart ─────────────────────────────────────────────────────────
export function DonutChart({
  labels,
  data,
  colors,
  centerText,
  emptyText = "No share breakdown",
}: {
  labels: string[];
  data: number[];
  colors?: string[];
  centerText?: string;
  emptyText?: string;
}) {
  const th = useChartTheme();
  const total = data.reduce((a, b) => a + (Number(b) || 0), 0);
  if (!labels.length || total <= 0) return <EmptyChart text={emptyText} />;

  const centerPlugin: Plugin<"doughnut"> = {
    id: "escDonutCenter",
    afterDraw(chart) {
      if (!centerText) return;
      const meta = chart.getDatasetMeta(0);
      if (!meta?.data?.[0]) return;
      const { x, y } = meta.data[0];
      const c = chart.ctx;
      c.save();
      c.fillStyle = th.labelColor;
      c.font = "700 14px monospace";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(centerText, x, y);
      c.restore();
    },
  };

  return (
    <div className="h-full min-h-[215px] w-full">
      <Doughnut
        data={{
          labels,
          datasets: [
            {
              data,
              backgroundColor: colors || labels.map((_, i) => CHART_PALETTE.series[i % CHART_PALETTE.series.length]),
              borderColor: th.isDark ? "#111827" : "#FFFFFF",
              borderWidth: 2,
              hoverOffset: 4,
            },
          ],
        }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          cutout: "66%",
          plugins: {
            legend: {
              position: "right",
              labels: { boxWidth: 8, boxHeight: 8, usePointStyle: true, color: th.legendColor, font: { size: 10.5 } },
            },
            tooltip: {
              backgroundColor: th.tooltipBg,
              titleColor: th.tooltipTitle,
              bodyColor: th.tooltipBody,
              borderColor: th.tooltipBorder,
              borderWidth: 1,
              padding: 10,
              cornerRadius: 8,
            },
          },
        }}
        plugins={[centerPlugin]}
      />
    </div>
  );
}

// ── 3. All-Labels Horizontal Bar Chart (Scrollable, Value Tips, Threshold) ──
export function HorizontalBarChart({
  labels,
  data,
  colors,
  label = "Value",
  valueSuffix = "",
  decimals,
  xRefLines,
  maxLabelLen = 36,
  showRank = true,
  emptyText = "No ranking data available",
  onBarClick,
}: {
  labels: string[];
  data: (number | null)[];
  colors?: string[];
  label?: string;
  valueSuffix?: string;
  decimals?: number;
  xRefLines?: RefLine[];
  maxLabelLen?: number;
  showRank?: boolean;
  emptyText?: string;
  onBarClick?: (lbl: string, index: number) => void;
}) {
  const th = useChartTheme();

  const plugins = useMemo(() => {
    const valPlugin: Plugin<"bar"> = {
      id: "escHBarTipValues",
      afterDatasetsDraw(chart) {
        const meta = chart.getDatasetMeta(0);
        if (!meta?.data) return;
        const c = chart.ctx;
        c.save();
        c.font = "600 10px monospace";
        c.fillStyle = th.labelColor;
        c.textAlign = "left";
        c.textBaseline = "middle";
        meta.data.forEach((bar, i) => {
          const val = chart.data.datasets[0]?.data?.[i];
          if (val === null || val === undefined || Number.isNaN(Number(val))) return;
          const n = Number(val);
          const formatted =
            decimals !== undefined
              ? n.toFixed(decimals) + valueSuffix
              : valueSuffix.includes("/1k")
              ? n.toFixed(2) + valueSuffix
              : n.toLocaleString("en-IN") + valueSuffix;
          c.fillText(formatted, bar.x + 6, bar.y);
        });
        c.restore();
      },
    };
    return [valPlugin, makeRefLinesPlugin("hbar", xRefLines, undefined)];
  }, [th.labelColor, decimals, valueSuffix, xRefLines]);

  if (!labels.length) return <EmptyChart text={emptyText} />;

  const dynamicHeight = Math.max(200, labels.length * 26 + 34);

  return (
    <div className="max-h-[300px] w-full overflow-y-auto pr-1">
      <div style={{ height: `${dynamicHeight}px`, width: "100%" }}>
        <Bar
          data={{
            labels,
            datasets: [
              {
                label,
                data: data.map((v) => (v === null ? 0 : v)),
                backgroundColor: colors || labels.map((_, i) => CHART_PALETTE.series[i % CHART_PALETTE.series.length]),
                borderRadius: 4,
                maxBarThickness: 16,
              },
            ],
          }}
          options={{
            indexAxis: "y",
            responsive: true,
            maintainAspectRatio: false,
            layout: { padding: { right: 58 } },
            onHover: onBarClick
              ? (evt, els) => {
                  const target = evt.native?.target as HTMLElement | undefined;
                  if (target) target.style.cursor = els.length ? "pointer" : "default";
                }
              : undefined,
            onClick: onBarClick
              ? (_evt, els) => {
                  if (els.length) {
                    const idx = els[0].index;
                    onBarClick(labels[idx], idx);
                  }
                }
              : undefined,
            plugins: {
              legend: { display: false },
              tooltip: {
                backgroundColor: th.tooltipBg,
                titleColor: th.tooltipTitle,
                bodyColor: th.tooltipBody,
                borderColor: th.tooltipBorder,
                borderWidth: 1,
                padding: 10,
                cornerRadius: 8,
                callbacks: {
                  title: (items) => {
                    const idx = items[0]?.dataIndex ?? 0;
                    return showRank ? `#${idx + 1} · ${labels[idx]}` : labels[idx];
                  },
                  afterBody: onBarClick ? () => "Click bar to drill down" : undefined,
                },
              },
            },
            scales: {
              x: {
                beginAtZero: true,
                grace: "10%",
                grid: { color: th.gridColor },
                border: { display: false },
                ticks: { color: th.tickColor, font: { size: 9.5 }, callback: (v) => `${v}${valueSuffix}` },
              },
              y: {
                grid: { display: false },
                border: { display: false },
                ticks: {
                  autoSkip: false,
                  padding: 6,
                  color: th.labelColor,
                  font: { size: 10.5, weight: "bold" },
                  callback: (_v, idx) => {
                    const raw = String(labels[idx] || "");
                    const trimmed = raw.length > maxLabelLen ? raw.slice(0, maxLabelLen - 1) + "…" : raw;
                    return showRank ? `${idx + 1}. ${trimmed}` : trimmed;
                  },
                },
              },
            },
          }}
          plugins={plugins as Plugin<"bar">[]}
        />
      </div>
    </div>
  );
}

// ── 4. Multi-Line Trend Chart ──────────────────────────────────────────────
export function MultiLineChart({
  labels,
  series,
  ySuffix = "",
  yRefLines,
  emptyText = "No trend series available",
}: {
  labels: string[];
  series: { label: string; data: (number | null)[]; color: string; dashed?: boolean }[];
  ySuffix?: string;
  yRefLines?: RefLine[];
  emptyText?: string;
}) {
  const th = useChartTheme();
  const plugin = useMemo(() => makeRefLinesPlugin("mline", undefined, yRefLines), [yRefLines]);

  if (!labels.length || !series.length) return <EmptyChart text={emptyText} />;

  return (
    <div className="h-full min-h-[215px] w-full">
      <Line
        data={{
          labels,
          datasets: series.map((s) => ({
            label: s.label,
            data: s.data,
            borderColor: s.color,
            backgroundColor: s.color + "1A",
            borderWidth: 2,
            borderDash: s.dashed ? [5, 3] : undefined,
            pointRadius: 2.5,
            pointHoverRadius: 5,
            tension: 0.25,
            spanGaps: true,
          })),
        }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: "index", intersect: false },
          plugins: {
            legend: {
              position: "top",
              align: "end",
              labels: { boxWidth: 8, boxHeight: 8, usePointStyle: true, color: th.legendColor, font: { size: 10, weight: "bold" } },
            },
            tooltip: {
              backgroundColor: th.tooltipBg,
              titleColor: th.tooltipTitle,
              bodyColor: th.tooltipBody,
              borderColor: th.tooltipBorder,
              borderWidth: 1,
              padding: 10,
              cornerRadius: 8,
            },
          },
          scales: {
            x: { grid: { display: false }, ticks: { color: th.tickColor, font: { size: 10 } } },
            y: {
              beginAtZero: true,
              grid: { color: th.gridColor },
              border: { display: false },
              ticks: { color: th.tickColor, font: { size: 10 }, callback: (v) => `${v}${ySuffix}` },
            },
          },
        }}
        plugins={[plugin as Plugin<"line">]}
      />
    </div>
  );
}

// ── 5. Grouped Bar Chart ───────────────────────────────────────────────────
export function GroupedBarChart({
  labels,
  series,
  valueSuffix = "",
  yRefLines,
  emptyText = "No comparison data available",
}: {
  labels: string[];
  series: { label: string; data: (number | null)[]; color: string }[];
  valueSuffix?: string;
  yRefLines?: RefLine[];
  emptyText?: string;
}) {
  const th = useChartTheme();
  const plugin = useMemo(() => makeRefLinesPlugin("grouped", undefined, yRefLines), [yRefLines]);

  if (!labels.length || !series.length) return <EmptyChart text={emptyText} />;

  return (
    <div className="h-full min-h-[215px] w-full">
      <Bar
        data={{
          labels,
          datasets: series.map((s) => ({
            label: s.label,
            data: s.data.map((v) => (v === null ? 0 : v)),
            backgroundColor: s.color,
            borderRadius: 4,
            maxBarThickness: 22,
          })),
        }}
        options={{
          responsive: true,
          maintainAspectRatio: false,
          interaction: { mode: "index", intersect: false },
          plugins: {
            legend: {
              position: "top",
              align: "end",
              labels: { boxWidth: 8, boxHeight: 8, usePointStyle: true, color: th.legendColor, font: { size: 10.5, weight: "bold" } },
            },
            tooltip: {
              backgroundColor: th.tooltipBg,
              titleColor: th.tooltipTitle,
              bodyColor: th.tooltipBody,
              borderColor: th.tooltipBorder,
              borderWidth: 1,
              padding: 10,
              cornerRadius: 8,
            },
          },
          scales: {
            x: { grid: { display: false }, ticks: { color: th.labelColor, font: { size: 10.5, weight: "bold" } } },
            y: {
              beginAtZero: true,
              grid: { color: th.gridColor },
              border: { display: false },
              ticks: { color: th.tickColor, font: { size: 10 }, callback: (v) => `${v}${valueSuffix}` },
            },
          },
        }}
        plugins={[plugin]}
      />
    </div>
  );
}
