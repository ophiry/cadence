# Cadence — Workout & Per-Set Timing Companion for Hevy

> **Independent Companion Notice:** Cadence is an independent workout-timing and analytics companion built for [Hevy](https://www.hevyapp.com/) using the official Hevy Public API. It is not affiliated with, sponsored by, or endorsed by Hevy.

**Live PWA:** [https://cadence.ophiry.workers.dev/](https://cadence.ophiry.workers.dev/)

Cadence is a clean, installable Progressive Web App (PWA) for executing your Hevy routines while capturing **exact start and stop timestamps for every individual set** — and turning that set-tempo data into actionable fatigue, load-progression, and routine-ordering insights.

---

## Demo Video & Screenshots

**[Watch 16-Second Vertical Demo (MP4)](screenshots/cadence-demo.mp4)** — Routines → Focus Mode live set start/stop → Rest HUD → 1-tap Detailed Plan view → Performance Insights.

| Focus Mode (Zero-Scroll HUD) | Detailed Plan & Live Set Timing | Performance Insights |
| :---: | :---: | :---: |
| ![Cadence Focus Mode](screenshots/01-focus-tracking.png) | ![Cadence Detailed Plan View](screenshots/02-detailed-plan.png) | ![Cadence Performance Insights](screenshots/03-insights.png) |

---

## Key Features

- **Per-Set Start / Stop Chronometer:** One-tap **Start** and thumb-friendly **Stop Set** controls record exact wall-clock start/stop times, active set duration (time under tension), and true measured rest intervals between sets.
- **Two Workout Modes (`Focus | Plan`):** Switch anytime in one tap — even mid-set or mid-rest:
  - **Focus Mode:** Zero-scroll, watch-style HUD showing current set, up-next preview, segmented done/remaining bar, round-robin superset queue, inline weight/rep/RPE steppers, and large Start / Stop / Skip controls.
  - **Detailed Plan View:** Full routine view with superset rails, previous session numbers, rep ranges, mid-workout set/exercise edits, and clickable timestamp pills (`17:04:12 → 17:04:49 · 37s`) to inspect or adjust start/stop times.
- **Performance Insights (Zero Hardware Needed):** Uses `sec/rep` (`activeSetSeconds ÷ reps`) across working sets to detect pace slowdown, suggest weight increases when tempo stays flat (`<8%` drift), plot routine-position fatigue & rest creep (`#1 → #N`), and highlight order-sensitive lifts.
- **Syncs Directly to Hevy:** Writes workouts via `POST /v1/workouts` with structured `[Cadence Set Timing]` notes and `[Cadence Timing]` summaries, and re-parses those notes client-side across devices — **zero external database required**.
- **Built for Cloudflare Workers Free Tier:** Static PWA + stateless edge OAuth broker ([worker/index.ts](worker/index.ts)). All workout storage and analytics run 100% in the browser via IndexedDB + direct CORS requests to `https://api.hevyapp.com`.

---

## Testing Cadence (For Users & Hevy Labs Judges)

1. Open **[https://cadence.ophiry.workers.dev/](https://cadence.ophiry.workers.dev/)**.
2. Click **Continue with Hevy** to sign in with your own Hevy account via OAuth 2.0 *(supports both Free and Pro accounts; up to 10 test accounts pre-review)* — **or** click **Try Demo** to explore sample routines, live set timing, and multi-session Insights immediately without an account.
3. Select any routine, toggle between **Focus** and **Plan** at the top of the workout screen, time sets with **Start / Stop**, and inspect the **Insights** and **History** tabs.

---

## Why This Matters Natively Inside Hevy

While Cadence is useful standalone today, the greatest long-term value comes from integrating per-set start/stop tracking natively into the main Hevy app:
- **Trainer & Coach Sessions:** Record set timing on Coach/Trainer-assigned routines and structured programs.
- **First-Class Structured Data:** Store native `started_at` / `ended_at` fields on every set instead of serializing into exercise notes.
- **Heart Rate & Wearable Correlation:** Align set windows with Apple Watch / Wear OS / chest-strap heart rate to separate peak working HR from inter-set heart-rate recovery.

---

## Local Development

```bash
npm install
npm run dev
```

In local development (`npm run dev`), Personal API Key mode is also available alongside OAuth (automatically stripped from production builds).

### Tests & Production Build

```bash
npm run typecheck
npm test
npm run build
```

See [docs/OAUTH_SETUP.md](docs/OAUTH_SETUP.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for Cloudflare Workers deployment and OAuth configuration details.

---

## Privacy & Security

See [PRIVACY.md](PRIVACY.md) for the full data-handling summary.

- **Client-Side Only Storage:** Workout data, drafts, and analytics live exclusively in your browser (`IndexedDB` / `localStorage`) and your Hevy account (`api.hevyapp.com`).
- **No Secrets in Repository:** OAuth `client_secret` is stored exclusively as an encrypted Cloudflare Worker Secret (`secret_text`) and never leaves the edge runtime.
- **No External Database or AI Sharing:** Zero backend database, zero third-party tracking SDKs, and zero data sent to AI/LLM services. Only minimal anonymous operational counts (login, workout saved/discarded — no personal or exercise data) are logged to Cloudflare Observability.
