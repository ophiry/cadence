# Architecture & Cloudflare Free-Tier Design

Cadence is designed to run on **Cloudflare Workers Free Tier (with Static Assets)** — **zero managed database** and **zero server-side analytics compute**.

## Zero-Database Data Flow

```
Browser PWA (React + IndexedDB)
   │
   ├── Direct CORS API calls (OAuth Bearer token)
   │      └──▶ https://api.hevyapp.com/v1/*
   │             • GET /v1/routines & /v1/routine_folders (cached in IndexedDB)
   │             • POST /v1/workouts (writes [Cadence Set Timing] into exercise pinned_notes)
   │             • GET /v1/workouts (fetched in batches, parsed for [Cadence Set Timing], cached locally)
   │
   └── Stateless Cloudflare Worker (worker/index.ts, invoked ONLY on /api/*)
          ├── GET  /api/oauth/config    -> returns public clientId (never client_secret)
          ├── POST /api/oauth/exchange  -> brokers Hevy authorization_code with https://hevy.com/api/token
          ├── POST /api/oauth/refresh   -> brokers single-use refresh_token rotation
          ├── POST /api/telemetry       -> logs anonymous operational counts (login / workout saved / dropped)
          └── GET  /api/health          -> deployment & OAuth readiness check
```

### Why This Fits Cloudflare Free Tier
1. **Hevy Is the Cloud Store:** Because Cadence writes structured `[Cadence Set Timing]` blocks directly into each exercise's notes on `POST /v1/workouts`, any device can re-hydrate your historical set timings purely from `GET /v1/workouts` via `parseCadenceExerciseNote()`.
2. **IndexedDB Local Cache:** Local sessions (millisecond precision) and fetched Hevy cloud workouts are cached in browser IndexedDB (`cadence-hevy-db`), enabling offline resilience and avoiding repeated API calls.
3. **100% Client-Side Analytics (`src/lib/analytics.ts`):** Set pace (`sec/rep`), fatigue slowdown %, load-progression recommendations, normalized routine-position curves, rest creep, and exercise ordering sensitivity all run in pure TypeScript in the browser in `<5ms`.
4. **Minimal Edge Footprint:** `wrangler.toml` configures `run_worker_first = ["/api/*"]` and `not_found_handling = "single-page-application"`, so all static PWA assets and page routes serve from free CDN without consuming Worker invocations. Only `/api/*` hits the Worker (well inside Cloudflare's 100k free requests/day).

## Analytics Methodology (Without Heart Rate / VBT Hardware)

- **Primary Proxy — Seconds per Rep (`sec/rep = activeSetSeconds / reps`):** As muscular fatigue rises toward failure (RIR 0–2), concentric bar velocity declines and average `sec/rep` climbs across working sets (warmups excluded).
- **Load Progression Signals:**
  - **Increase Weight:** `<8%` slowdown from Set 1 to Last Set, `<=5%` rep drop-off, and RPE `<9` → suggests a smart load increment (`+1 kg` to `+2.5 kg`).
  - **Productive Failure Zone:** `8–25%` slowdown (or moderate rep drop) → hold load until tempo stabilizes.
  - **High Fatigue / Grind:** `>25%` slowdown or `>=25%` rep collapse → hold load, inspect rest duration, or evaluate routine order.
- **Routine Position & Ordering:** Each exercise is normalized against its own median first-set `sec/rep` baseline (`Pace Drift vs Baseline %`) alongside intra-exercise `Slowdown %` and `Rest Creep` across routine slots `#1..#N`, highlighting exercises whose output degrades significantly when performed late in a workout.
