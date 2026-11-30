# LATCHA web (Next.js + TypeScript)

The new front end, built up one page at a time (plan: `../docs/NEXTJS-MIGRATION-PLAN.md`).
Any path without a page here is passed through to today's site (`next.config.ts`, fallback rewrite),
so nothing changes for visitors until a page has been moved and matches the screenshots.

## Run locally
1. Start today's site and API from the repository root: `.\.venv\Scripts\python.exe -m uvicorn app.main:app --port 8000`
2. In `web/`: `npm install`, then `npm run dev`, and open http://localhost:3000

## After changing the API
From the repository root: `python scripts/export_openapi.py web/lib/api/openapi.json`, then in `web/`: `npm run api:types`.
CI fails if these types are out of date.
