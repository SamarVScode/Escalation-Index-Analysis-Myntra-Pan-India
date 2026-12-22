import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const UPSTREAM = (process.env.RENDER_SERVER_URL || "https://conversion-pan-india-server.onrender.com").replace(/\/+$/, "");
const API_KEY = process.env.RENDER_API_KEY || "";

export async function GET() {
  const t0 = Date.now();
  try {
    const res = await fetch(`${UPSTREAM}/health`, {
      headers: API_KEY ? { "X-API-KEY": API_KEY } : {},
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    const ms = Date.now() - t0;
    const data = await res.json().catch(() => ({}));
    return NextResponse.json(
      {
        ok: res.ok,
        sleeping: !res.ok && (res.status === 502 || res.status === 503 || res.status === 504),
        status: res.status,
        upstreamUrl: UPSTREAM,
        apiKeyConfigured: Boolean(API_KEY),
        latencyMs: ms,
        upstream: data,
      },
      { status: res.ok ? 200 : 502 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        sleeping: true,
        status: 502,
        upstreamUrl: UPSTREAM,
        apiKeyConfigured: Boolean(API_KEY),
        latencyMs: Date.now() - t0,
        error: err instanceof Error ? err.message : String(err),
      },
      { status: 502 }
    );
  }
}
