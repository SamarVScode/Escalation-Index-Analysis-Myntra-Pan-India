import { DiagnosticsPanel } from "@/components/diagnostics/DiagnosticsDrawer";

export default function DiagnosticsPage() {
  return (
    <div className="rounded-lg border border-[var(--border-hairline)] overflow-hidden min-h-[75vh]">
      <DiagnosticsPanel />
    </div>
  );
}
