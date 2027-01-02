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

// Share identical in-flight GET fetches so rapid clicks / duplicate mounts only hit the server once.
const inFlightEscGets = new Map<string, Promise<unknown>>();

function raceWithAbort<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    return Promise.reject(new DOMException("The operation was aborted.", "AbortError"));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(new DOMException("The operation was aborted.", "AbortError"));
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (val) => {
        signal.removeEventListener("abort", onAbort);
        resolve(val);
      },
      (err) => {
        signal.removeEventListener("abort", onAbort);
        reject(err);
      }
    );
  });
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
  const isFresh =
    params?.fresh === true ||
    params?.fresh === 1 ||
    params?.fresh === "1" ||
    params?.fresh === "true";

  let parsedPromise = (!isFresh ? inFlightEscGets.get(url) : undefined) as Promise<T> | undefined;
  if (!parsedPromise) {
    const t0 = performance.now();
    parsedPromise = (async () => {
      try {
        const res = await fetch(url, { method: "GET", cache: "no-store" });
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

        // Validate once per in-flight request rather than once per subscriber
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
    })();

    if (!isFresh) {
      inFlightEscGets.set(url, parsedPromise);
      const cleanup = () => {
        if (inFlightEscGets.get(url) === parsedPromise) {
          inFlightEscGets.delete(url);
        }
      };
      parsedPromise.then(cleanup, cleanup);
    }
  }

  return raceWithAbort(parsedPromise, signal);
}

export async function postEscJson<T>(
  endpoint: string,
  schema: z.ZodType<T, z.ZodTypeDef, unknown>,
  body: unknown,
  signal?: AbortSignal
): Promise<T> {
  const cleanEp = endpoint.replace(/^\/+/, "");
  const url = `/api/esc/${cleanEp}`;
  const t0 = performance.now();
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body ?? {}),
      cache: "no-store",
      signal,
    });
    const durationMs = Math.round(performance.now() - t0);
    const requestId = res.headers.get("X-Request-Id") || undefined;
    const upMsHdr = res.headers.get("X-Upstream-Ms");
    const upstreamMs = upMsHdr ? Number(upMsHdr) : undefined;

    const json = await res.json().catch(() => null);
    if (!res.ok || (json && json.success === false)) {
      const msg = (json && (json.detail || json.error)) || `HTTP ${res.status} from ${cleanEp}`;
      diagnosticsStore.recordTrace({
        endpoint: cleanEp,
        query: "POST",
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
      query: "POST",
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
        query: "POST",
        status: 0,
        ok: false,
        durationMs: Math.round(performance.now() - t0),
        error: msg,
      });
    }
    throw err;
  }
}

export interface ExportQueueProgress {
  status: "queued" | "running" | "downloading";
  position: number;
  ahead: number;
  queueLength: number;
}

async function triggerBlobDownload(
  res: Response,
  fallbackName: string,
  t0: number,
  endpoint: string,
  qs: string
): Promise<string> {
  const durationMs = Math.round(performance.now() - t0);
  const requestId = res.headers.get("X-Request-Id") || undefined;
  const upMsHdr = res.headers.get("X-Upstream-Ms");
  const blob = await res.blob();
  const disp = res.headers.get("Content-Disposition") || "";
  const match = /filename="?([^";]+)"?/i.exec(disp);
  const filename = match ? match[1] : fallbackName;

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);

  diagnosticsStore.recordTrace({
    endpoint,
    query: qs,
    status: res.status,
    ok: true,
    durationMs,
    upstreamMs: upMsHdr ? Number(upMsHdr) : undefined,
    requestId,
  });
  return filename;
}

export async function downloadEscXlsx(
  params: QueryParams,
  onProgress?: (progress: ExportQueueProgress) => void
): Promise<string> {
  const qs = buildQs(params);
  const t0 = performance.now();
  const fallbackName = `Escalation_${String(params.view || "overview")}.xlsx`;

  // 1. Try FIFO queue enqueue first
  const enqueueRes = await fetch(`/api/esc/e2e-task/export-xlsx/enqueue${qs}`, {
    method: "POST",
    cache: "no-store",
  });

  // Fallback to direct download if server hasn't deployed queue endpoints yet
  if (enqueueRes.status === 404 || enqueueRes.status === 405) {
    onProgress?.({ status: "running", position: 0, ahead: 0, queueLength: 1 });
    const res = await fetch(`/api/esc/e2e-task/export-xlsx${qs}`, { cache: "no-store" });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new Error((body && (body.detail || body.error)) || `Excel export failed (HTTP ${res.status})`);
    }
    onProgress?.({ status: "downloading", position: 0, ahead: 0, queueLength: 1 });
    return triggerBlobDownload(res, fallbackName, t0, "e2e-task/export-xlsx", qs);
  }

  const enqJson = await enqueueRes.json().catch(() => null);
  if (!enqueueRes.ok || !enqJson?.job_id) {
    const msg = (enqJson && (enqJson.detail || enqJson.error)) || `Excel queue failed (HTTP ${enqueueRes.status})`;
    throw new Error(msg);
  }

  const jobId = String(enqJson.job_id);
  onProgress?.({
    status: enqJson.status === "running" ? "running" : "queued",
    position: Number(enqJson.position || 1),
    ahead: Number(enqJson.ahead || 0),
    queueLength: Number(enqJson.queue_length || 1),
  });

  // 2. Poll queue status until done/error (up to 6 minutes)
  const maxPolls = 300;
  for (let i = 0; i < maxPolls; i++) {
    await new Promise((r) => setTimeout(r, 1200));
    const stRes = await fetch(`/api/esc/e2e-task/export-xlsx/status/${encodeURIComponent(jobId)}`, {
      cache: "no-store",
    });
    const stJson = await stRes.json().catch(() => null);
    if (!stRes.ok || !stJson) {
      throw new Error((stJson && (stJson.detail || stJson.error)) || `Queue status check failed (HTTP ${stRes.status})`);
    }
    if (stJson.status === "error") {
      throw new Error(stJson.error || "Excel export failed on server");
    }
    if (stJson.status === "done") {
      onProgress?.({ status: "downloading", position: 0, ahead: 0, queueLength: Number(stJson.queue_length || 0) });
      const dlRes = await fetch(`/api/esc/e2e-task/export-xlsx/download/${encodeURIComponent(jobId)}`, {
        cache: "no-store",
      });
      if (!dlRes.ok) {
        const body = await dlRes.json().catch(() => null);
        throw new Error((body && (body.detail || body.error)) || `Excel download failed (HTTP ${dlRes.status})`);
      }
      return triggerBlobDownload(dlRes, String(stJson.filename || fallbackName), t0, "e2e-task/export-xlsx/download", qs);
    }
    onProgress?.({
      status: stJson.status === "running" ? "running" : "queued",
      position: Number(stJson.position || 0),
      ahead: Number(stJson.ahead || 0),
      queueLength: Number(stJson.queue_length || 1),
    });
  }

  throw new Error("Excel export timed out in queue. Please try again.");
}
