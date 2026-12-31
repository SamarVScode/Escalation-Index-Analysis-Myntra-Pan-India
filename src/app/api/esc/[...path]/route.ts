import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const UPSTREAM = (process.env.RENDER_SERVER_URL || "https://conversion-pan-india-server.onrender.com").replace(/\/+$/, "");
const API_KEY = process.env.RENDER_API_KEY || "";

const ALLOWED_PREFIXES = [
  "health",
  "e2e-task/dates",
  "e2e-task/filters",
  "e2e-task/period-ei-matrix",
  "e2e-task/escalation-summary",
  "e2e-task/escalation-matrix",
  "e2e-task/escalation-hub-detail",
  "e2e-task/source-dc-detail",
  "e2e-task/top-agents",
  "e2e-task/escalation-trend",
  "e2e-task/escalation-hub-weekly",
  "e2e-task/escalation-backlog",
  "e2e-task/category-3-detail",
  "e2e-task/agent-analytics",
  "e2e-task/agent-detail",
  "e2e-task/agent-tasks",
  "e2e-task/raw-search",
  "e2e-task/export-xlsx",
  "l4d/mapping",
];

function isAllowedPath(joined: string): boolean {
  return ALLOWED_PREFIXES.some((prefix) => joined === prefix || joined.startsWith(prefix + "/"));
}

async function handleProxy(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
  method: "GET" | "POST"
) {
  const { path } = await context.params;
  const joined = (path || []).join("/").replace(/^\/+/, "");
  const requestId = `req_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  if (!isAllowedPath(joined)) {
    return NextResponse.json(
      {
        success: false,
        error: `Blocked upstream path: ${joined}`,
        requestId,
      },
      { status: 403, headers: { "X-Request-Id": requestId } }
    );
  }
  if (method === "POST" && joined !== "e2e-task/export-xlsx/enqueue") {
    return NextResponse.json(
      { success: false, error: `POST not allowed on: ${joined}`, requestId },
      { status: 405, headers: { "X-Request-Id": requestId } }
    );
  }

  const targetUrl = `${UPSTREAM}/${joined}${req.nextUrl.search}`;
  const t0 = Date.now();

  try {
    const upstreamResp = await fetch(targetUrl, {
      method,
      headers: {
        ...(API_KEY ? { "X-API-KEY": API_KEY } : {}),
        "ngrok-skip-browser-warning": "69420",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(55_000),
    });

    const upstreamMs = Date.now() - t0;
    const contentType = upstreamResp.headers.get("content-type") || "application/json";
    const disp = upstreamResp.headers.get("content-disposition");

    // Binary stream passthrough (e.g. .xlsx exports & queued downloads)
    if (
      contentType.includes("spreadsheetml") ||
      contentType.includes("octet-stream") ||
      joined === "e2e-task/export-xlsx" ||
      joined.startsWith("e2e-task/export-xlsx/download/")
    ) {
      if (!upstreamResp.ok) {
        const errText = await upstreamResp.text().catch(() => "");
        return NextResponse.json(
          {
            success: false,
            error: `Upstream HTTP ${upstreamResp.status}: ${errText.slice(0, 300)}`,
            endpoint: joined,
            requestId,
            upstreamMs,
          },
          {
            status: upstreamResp.status,
            headers: {
              "X-Request-Id": requestId,
              "X-Upstream-Ms": String(upstreamMs),
            },
          }
        );
      }

      const buf = await upstreamResp.arrayBuffer();
      const headers = new Headers();
      headers.set("Content-Type", contentType);
      if (disp) headers.set("Content-Disposition", disp);
      headers.set("X-Request-Id", requestId);
      headers.set("X-Upstream-Ms", String(upstreamMs));
      headers.set("Cache-Control", "no-store");
      return new NextResponse(buf, { status: upstreamResp.status, headers });
    }

    const bodyText = await upstreamResp.text();
    let parsed: unknown;
    try {
      parsed = JSON.parse(bodyText);
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: `Non-JSON response from upstream (${upstreamResp.status})`,
          detail: bodyText.slice(0, 400),
          endpoint: joined,
          requestId,
          upstreamMs,
        },
        {
          status: upstreamResp.ok ? 502 : upstreamResp.status,
          headers: {
            "X-Request-Id": requestId,
            "X-Upstream-Ms": String(upstreamMs),
          },
        }
      );
    }

    return NextResponse.json(parsed, {
      status: upstreamResp.status,
      headers: {
        "X-Request-Id": requestId,
        "X-Upstream-Ms": String(upstreamMs),
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const upstreamMs = Date.now() - t0;
    const msg = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      {
        success: false,
        error: `Proxy request failed: ${msg}`,
        endpoint: joined,
        requestId,
        upstreamMs,
      },
      {
        status: 502,
        headers: {
          "X-Request-Id": requestId,
          "X-Upstream-Ms": String(upstreamMs),
        },
      }
    );
  }
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  return handleProxy(req, context, "GET");
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  return handleProxy(req, context, "POST");
}
