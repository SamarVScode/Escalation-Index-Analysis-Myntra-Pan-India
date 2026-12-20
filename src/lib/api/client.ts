import { z } from "zod";
import { diagnosticsStore, parseWithDiagnostics } from "@/lib/diagnostics/store";

export type QueryParams = Record<string, string | number | boolean | null | undefined>;

export function buildQs(params?: QueryParams): string {
  if (!params) return "";
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === undefined || v === null) return;
    const s = String(v).trim();
    if (!s) return;
    sp.set(k, s);
  });
  const qs = sp.toString();
  return qs ? `?${qs}` : "";
}

export class EscApiError extends Error {
  status: number;
  endpoint: string;
  requestId?: string;
  constructor(message: string, status: number, endpoint: string, requestId?: string) {
    super(message);
    this.status = status;
    this.endpoint = endpoint;
    this.requestId = requestId;
  }
}

export async function fetchEscJson<T>(
  endpoint: string,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  params?: QueryParams,
  signal?: AbortSignal
): Promise<T> {
  const cleanEp = endpoint.replace(/^\/+/, "");
  const qs = buildQs(params);
  const url = `/api/esc/${cleanEp}${qs}`;
  const t0 = performance.now();

  try {
    const res = await fetch(url, { method: "GET", signal, cache: "no-store" });
    const durationMs = Math.round(performance.now() - t0);
    const requestId = res.headers.get("X-Request-Id") || undefined;
    const upMsHdr = res.headers.get("X-Upstream-Ms");
    const upstreamMs = upMsHdr ? Number(upMsHdr) : undefined;

    const json = await res.json().catch(() => null);
    if (!res.ok || (json && json.success === false)) {
      const msg = (json && (json.detail || json.error)) || `HTTP ${res.status} from ${cleanEp}`;
      diagnosticsStore.recordTrace({
        endpoint: cleanEp,
        query: qs,
        status: res.status,
        ok: false,
        durationMs,
        upstreamMs,
        requestId,
        error: msg,
      });
      throw new EscApiError(msg, res.status, cleanEp, requestId);
    }

    diagnosticsStore.recordTrace({
      endpoint: cleanEp,
      query: qs,
      status: res.status,
      ok: true,
      durationMs,
      upstreamMs,
      requestId,
    });

    return parseWithDiagnostics(cleanEp, schema, json);
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    if (!(err instanceof EscApiError)) {
      const msg = err instanceof Error ? err.message : String(err);
      diagnosticsStore.recordTrace({
        endpoint: cleanEp,
        query: qs,
        status: 0,
        ok: false,
        durationMs: Math.round(performance.now() - t0),
        error: msg,
      });
    }
    throw err;
  }
}

export async function downloadEscXlsx(params: QueryParams): Promise<string> {
  const qs = buildQs(params);
  const t0 = performance.now();
  const res = await fetch(`/api/esc/e2e-task/export-xlsx${qs}`, { cache: "no-store" });
  const durationMs = Math.round(performance.now() - t0);
  const requestId = res.headers.get("X-Request-Id") || undefined;
  const upMsHdr = res.headers.get("X-Upstream-Ms");

  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const msg = (body && (body.detail || body.error)) || `Excel export failed (HTTP ${res.status})`;
    diagnosticsStore.recordTrace({
      endpoint: "e2e-task/export-xlsx",
      query: qs,
      status: res.status,
      ok: false,
      durationMs,
      upstreamMs: upMsHdr ? Number(upMsHdr) : undefined,
      requestId,
      error: msg,
    });
    throw new Error(msg);
  }

  const blob = await res.blob();
  const disp = res.headers.get("Content-Disposition") || "";
  const match = /filename="?([^";]+)"?/i.exec(disp);
  const filename = match ? match[1] : `Escalation_${String(params.view || "overview")}.xlsx`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);

  diagnosticsStore.recordTrace({
    endpoint: "e2e-task/export-xlsx",
    query: qs,
    status: res.status,
    ok: true,
    durationMs,
    upstreamMs: upMsHdr ? Number(upMsHdr) : undefined,
    requestId,
  });
  return filename;
}
