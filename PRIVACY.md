# Privacy & Data Handling — Cadence

Cadence is an independent workout-timing and pace-insights companion for Hevy. It is not affiliated with, sponsored by, or endorsed by Hevy.

## How Cadence Processes & Stores User Data

- **Client-Side Only Storage:** Cadence processes and stores workout data **exclusively client-side in the user's own browser** (using `IndexedDB` and `localStorage` for offline workout drafts, cached routines, local set-timing telemetry, and session tokens).
- **Direct Hevy API Communication:** The PWA communicates directly from your browser to Hevy's official API (`https://api.hevyapp.com`) to fetch your routines/history and save completed workouts (`POST /v1/workouts`, including optional `[Cadence Set Timing]` text notes).
- **No Backend Database:** Cadence operates **no database** and does not store user workouts, routines, profiles, or OAuth tokens on any server.
- **Stateless OAuth Broker:** Our Cloudflare Worker (`worker/index.ts`) brokers OAuth authorization code and refresh token exchanges with `https://hevy.com/api/token` so the OAuth `client_secret` never reaches the browser. Tokens are returned directly to your browser and are not persisted server-side.
- **Anonymous Operational Telemetry:** Our Cloudflare Worker logs minimal anonymous operational counts (`login`, `workout_saved`, `workout_dropped`) with a one-way 12-character SHA-256 hash prefix (`userHash`) and aggregate numeric counts (set count, duration). No usernames, emails, workout titles, exercise names, weights, or notes are logged.
- **No Third-Party Sharing or AI Processing:** No user data is shared with third parties, sold, tracked via advertising SDKs, or sent to any AI/LLM services.

## Deleting Your Data

You can clear all locally stored Cadence data at any time by signing out inside **Settings** or clearing site data for `cadence.ophiry.workers.dev` in your browser. You can also revoke Cadence's OAuth access at any time from your Hevy account settings.
