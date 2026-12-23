# Escalation Intelligence — Pan-India Operations BI

Standalone Next.js 15 + React 19 + TypeScript + Tailwind v4 web dashboard for weighted Escalation Index (`/1k` OFD / `/1k` OFP) monitoring, hierarchy drilldowns, weekly cohort tracking, Category 3 analysis, ticket audit, and runtime observability.

## Architecture
- **UI:** App Router with Overview, network directory + profile pages (`/regions`, `/cl`, `/al`, `/source-dc`, `/dexters`, `/agents` and their `/[name]` profiles), `/cat3`, `/weekly`, `/tickets`, `/backlog`, `/hygiene`, and `/diagnostics`. URL-synced global date range + cascading filters, Light/Dark mode, Chart.js visualizations, and TanStack DataTable.
- **Escalation semantics:** `DELAYED_DELIVERY` rows and categories count toward Forward tasks and Forward EI (`/1k OFD`); Reverse remains `REVERSE` only. Source DC and Dexter profiles include a Top 10 Agents by task count table.
- **Server-Side BFF Proxy (`/api/esc/[...path]` & `/api/health`):** Injects `RENDER_API_KEY` exclusively on the server, attaches `X-Request-Id` and upstream timing telemetry (`X-Upstream-Ms`), and streams binary `.xlsx` exports cleanly.
- **Observability:** Built-in Diagnostics Drawer (`Ctrl+Shift+D`) and `/diagnostics` route tracking live API traces, Zod schema drift warnings, reconciliation invariants (including delayed-delivery-forward mapping), and Copy Debug JSON snapshots.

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
