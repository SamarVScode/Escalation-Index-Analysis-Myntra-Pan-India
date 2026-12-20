# Escalation Intelligence — Pan-India Operations BI

Standalone Next.js 15 + React 19 + TypeScript + Tailwind v4 web dashboard for weighted Escalation Index (`/1k` OFD / `/1k` OFP) monitoring, hierarchy drilldowns, weekly cohort tracking, Category 3 analysis, ticket audit, and runtime observability.

## Architecture
- **UI:** App Router (`/overview`, `/hierarchy`, `/weekly`, `/al`, `/source-dc`, `/hubs`, `/cat3`, `/audit`, `/diagnostics`) with URL-synced global date range & 8 cascading filters, Light/Dark mode, Chart.js visualizations, and TanStack DataTable.
- **Server-Side BFF Proxy (`/api/esc/[...path]` & `/api/health`):** Injects `RENDER_API_KEY` exclusively on the server, attaches `X-Request-Id` and upstream timing telemetry (`X-Upstream-Ms`), and streams binary `.xlsx` exports cleanly.
- **Observability:** Built-in Diagnostics Drawer (`Ctrl+Shift+D`) and `/diagnostics` route tracking live API traces, Zod schema drift warnings, reconciliation invariants (`DELAYED_DELIVERY` excluded globally), and Copy Debug JSON snapshots.

## Local Development & Vercel Deployment
Set the following server-side environment variables in `.env.local` or Vercel Project Settings:

```bash
RENDER_SERVER_URL=https://conversion-pan-india-server.onrender.com
RENDER_API_KEY=your_render_api_key
```

Run locally:
```bash
npm install
npm run verify   # tsc --noEmit + vitest run + next build
npm run dev
```
