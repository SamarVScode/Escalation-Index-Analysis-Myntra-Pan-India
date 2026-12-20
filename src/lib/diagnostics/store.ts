import { z } from "zod";

export interface ApiTraceEntry {
  id: string;
  timestamp: string;
  endpoint: string;
  query: string;
  status: number;
  ok: boolean;
  durationMs: number;
  upstreamMs?: number;
  requestId?: string;
  error?: string;
}

export interface SchemaDriftWarning {
  id: string;
  timestamp: string;
  endpoint: string;
  issues: string[];
}

export interface InvariantCheckResult {
  name: string;
  passed: boolean;
  detail: string;
}

type Listener = () => void;

class DiagnosticsStore {
  private traces: ApiTraceEntry[] = [];
  private drifts: SchemaDriftWarning[] = [];
  private invariants: InvariantCheckResult[] = [];
  private listeners = new Set<Listener>();
  private snapshotCache: {
    traces: ApiTraceEntry[];
    drifts: SchemaDriftWarning[];
    invariants: InvariantCheckResult[];
  } = { traces: [], drifts: [], invariants: [] };

  private notify() {
    this.snapshotCache = {
      traces: [...this.traces],
      drifts: [...this.drifts],
      invariants: [...this.invariants],
    };
    this.listeners.forEach((fn) => fn());
  }

  subscribe = (fn: Listener): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getSnapshot = () => this.snapshotCache;

  recordTrace(entry: Omit<ApiTraceEntry, "id" | "timestamp">) {
    this.traces.unshift({
      ...entry,
      id: `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
    });
    if (this.traces.length > 100) this.traces.length = 100;
    this.notify();
  }

  recordSchemaDrift(endpoint: string, error: z.ZodError) {
    const issues = error.issues.slice(0, 8).map((iss) => `${iss.path.join(".") || "root"}: ${iss.message}`);
    this.drifts.unshift({
      id: `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      endpoint,
      issues,
    });
    if (this.drifts.length > 40) this.drifts.length = 40;
    this.notify();
  }

  setInvariants(checks: InvariantCheckResult[]) {
    this.invariants = checks;
    this.notify();
  }

  clear() {
    this.traces = [];
    this.drifts = [];
    this.notify();
  }
}

export const diagnosticsStore = new DiagnosticsStore();

export function parseWithDiagnostics<T>(
  endpoint: string,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  raw: unknown
): T {
  const res = schema.safeParse(raw);
  if (res.success) return res.data;
  diagnosticsStore.recordSchemaDrift(endpoint, res.error);
  // Return best-effort cast so non-breaking schema drift never blanks the UI
  return raw as T;
}
