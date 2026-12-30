# Enabling Hevy OAuth 2.0 in Cadence

Cadence uses **Hevy OAuth 2.0** in production (Personal API Key mode is available in local `npm run dev` only and is stripped from production builds).

## Does OAuth Support Non-Pro Hevy Accounts?

**Yes.** Per Hevy Developer Terms (Clause 4, *Access, the Pro plan and integration review*):
- **You (the developer)** need Hevy Pro to create an OAuth app on `developers.hevy.com` (waived during Hevy Labs competition windows).
- **Your users do NOT need Hevy Pro** once your OAuth integration is approved: *"Hevy users can use an approved Integration without subscribing to Hevy Pro or paying Hevy a separate charge for that use."*
- During development, your OAuth app works immediately for up to **10 Hevy accounts** (including free/non-Pro test accounts) with no manual review required.

---

## 1. Register Your OAuth App

1. Open [Hevy Developer Portal — OAuth Apps](https://developers.hevy.com/apps) and click **Create app**.
2. Name it clearly as an independent companion (e.g., **Cadence for Hevy** — do not use the Hevy logo).
3. Select the **minimal scopes** Cadence needs:
   - `modify-workout` *(Read, log and edit workouts + exercise history)*
   - `read-routine` *(Read routines and routine folders — Cadence never edits routines)*
   - `read-exercise` *(Read exercise templates and pinned notes)*
   - `read-profile` *(Read user preferred weight/distance units)*
4. Add your redirect URI(s):
   - Production: `https://<your-worker>.workers.dev/oauth/callback`
   - Local development: `http://localhost:5173/oauth/callback`
5. Copy the generated **`client_id`** and **`client_secret`**.

---

## 2. Deploy on Cloudflare Workers with Static Assets (Free Tier)

Cadence ships with `wrangler.toml` and `worker/index.ts` configured for Cloudflare Workers Static Assets (`npm run build` + `npx wrangler deploy`).

1. Connect your GitHub repository in **Cloudflare Dashboard → Workers & Pages → Create**.
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
2. Set two encrypted Worker Secrets (via Dashboard or `wrangler secret put`):
   - `HEVY_OAUTH_CLIENT_ID` *(Secret / Text)*
   - `HEVY_OAUTH_CLIENT_SECRET` *(**Encrypted Secret** — write-only, never exposed to browser)*

No build-time `VITE_*` variables are required: the frontend automatically discovers `{ enabled, clientId }` at runtime from `GET /api/oauth/config`.

---

## 3. Test OAuth Locally (in `npm run dev`)

Vite's local dev server (`vite.config.ts`) proxies `/api/oauth/config`, `/api/oauth/exchange`, and `/api/oauth/refresh`:

1. Copy `.env.example` to `.env.local` *(gitignored — never commit secrets!)*:
   ```bash
   cp .env.example .env.local
   ```
2. Set `HEVY_OAUTH_CLIENT_ID` and `HEVY_OAUTH_CLIENT_SECRET` in `.env.local`.
3. Run `npm run dev` — **Continue with Hevy** automatically activates at `http://localhost:5173`.

---

## 4. Security & Token Rotation Details

- **CSRF Protection:** `buildOAuthAuthorizeUrl()` stores a 192-bit cryptographic `state` with a 15-minute TTL in `localStorage` (surviving mobile PWA ↔ browser redirects) and verifies it on `/oauth/callback`.
- **Single-Use Refresh Token Safety:** Hevy rotates refresh tokens on every refresh. `refreshOAuthToken()` in `src/services/hevyAuth.ts` uses a single-flight lock so parallel API calls share one refresh request, persist the rotated refresh token before resolving, and preserve `userId`, `username`, and `profilePic`.
- **No Shared Server Rate-Limit Bottleneck:** Only token exchange/refresh runs on Cloudflare Workers; all workout/routine API calls go directly from each user's browser to `https://api.hevyapp.com`, so users never share a single server IP rate limit.
