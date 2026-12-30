import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

async function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

function loadLocalDevOAuthCreds(env: Record<string, string>): {
  clientId: string;
  clientSecret: string;
} {
  let clientId = env.HEVY_OAUTH_CLIENT_ID || env.VITE_HEVY_OAUTH_CLIENT_ID || '';
  let clientSecret = env.HEVY_OAUTH_CLIENT_SECRET || '';

  if (!clientId || !clientSecret) {
    for (const name of ['hevi_oath', 'hevy_oauth', 'hevy_oath']) {
      const candidate = path.join(os.homedir(), name);
      if (!fs.existsSync(candidate)) continue;
      const lines = fs.readFileSync(candidate, 'utf8').split(/\r?\n/);
      for (const line of lines) {
        const m = line.match(/^\s*([^=:\s]+)\s*[:=]\s*(.+)$/);
        if (!m) continue;
        const k = m[1].trim().toUpperCase();
        const v = m[2].trim();
        if (!clientId && (k === 'CLIENT_ID' || k === 'HEVY_OAUTH_CLIENT_ID')) {
          clientId = v;
        }
        if (!clientSecret && (k === 'CLIENT_SECRET' || k === 'HEVY_OAUTH_CLIENT_SECRET')) {
          clientSecret = v;
        }
      }
      if (clientId && clientSecret) break;
    }
  }

  return { clientId, clientSecret };
}

/**
 * Local-dev-only middleware:
 * 1. GET /__dev/local-key -> detects a Hevy personal key in ~/hevi or ~/hevy.
 * 2. GET /api/oauth/config & POST /api/oauth/{exchange,refresh} -> proxies Hevy OAuth
 *    using server-only credentials from .env.local or ~/hevi_oath.
 * Never active or bundled in production builds (`apply: 'serve'`).
 */
function localDevPlugin(env: Record<string, string>): Plugin {
  return {
    name: 'cadence-local-dev',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__dev/local-key', (_req, res) => {
        let key: string | null = null;
        let source: string | null = null;
        for (const name of ['hevi', 'hevy']) {
          const candidate = path.join(os.homedir(), name);
          if (fs.existsSync(candidate)) {
            const val = fs.readFileSync(candidate, 'utf8').trim();
            if (val) {
              key = val;
              source = `~/${name}`;
              break;
            }
          }
        }
        sendJson(res, 200, { available: Boolean(key), source, key });
      });

      server.middlewares.use('/api/oauth/config', (_req, res) => {
        const { clientId, clientSecret } = loadLocalDevOAuthCreds(env);
        const enabled = Boolean(clientId && clientSecret);
        sendJson(res, 200, {
          enabled,
          clientId: enabled ? clientId : null,
        });
      });

      const handleOAuthProxy = (grantType: 'authorization_code' | 'refresh_token') =>
        async (req: IncomingMessage, res: ServerResponse) => {
          if (req.method !== 'POST') {
            res.setHeader('Allow', 'POST');
            sendJson(res, 405, { error: 'method_not_allowed' });
            return;
          }

          const { clientId, clientSecret } = loadLocalDevOAuthCreds(env);
          if (!clientId || !clientSecret) {
            sendJson(res, 503, {
              error: 'oauth_not_configured',
              error_description:
                'Add HEVY_OAUTH_CLIENT_ID and HEVY_OAUTH_CLIENT_SECRET to .env.local to test OAuth locally.',
            });
            return;
          }

          let body: Record<string, unknown>;
          try {
            body = await readJsonBody(req);
          } catch {
            sendJson(res, 400, { error: 'invalid_request', error_description: 'Invalid JSON body.' });
            return;
          }

          const params = new URLSearchParams({
            grant_type: grantType,
            client_id: clientId,
            client_secret: clientSecret,
          });

          if (grantType === 'authorization_code') {
            const code = typeof body.code === 'string' ? body.code.trim() : '';
            if (!code) {
              sendJson(res, 400, { error: 'invalid_request', error_description: 'Missing code.' });
              return;
            }
            params.set('code', code);
          } else {
            const refreshToken =
              typeof body.refresh_token === 'string' ? body.refresh_token.trim() : '';
            if (!refreshToken) {
              sendJson(res, 400, {
                error: 'invalid_request',
                error_description: 'Missing refresh_token.',
              });
              return;
            }
            params.set('refresh_token', refreshToken);
          }

          try {
            const upstream = await fetch('https://hevy.com/api/token', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
                Accept: 'application/json',
              },
              body: params.toString(),
            });
            const data = await upstream.json().catch(() => ({}));
            sendJson(res, upstream.status, data);
          } catch (err) {
            sendJson(res, 502, {
              error: 'upstream_error',
              error_description:
                err instanceof Error ? err.message : 'Failed to reach Hevy token endpoint.',
            });
          }
        };

      server.middlewares.use('/api/oauth/exchange', handleOAuthProxy('authorization_code'));
      server.middlewares.use('/api/oauth/refresh', handleOAuthProxy('refresh_token'));
      server.middlewares.use('/api/telemetry', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end();
          return;
        }
        try {
          const body = await readJsonBody(req);
          console.log('[cadence:telemetry]', JSON.stringify(body));
        } catch {
          // Ignore malformed dev payload
        }
        res.statusCode = 204;
        res.end();
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [
      react(),
      tailwindcss(),
      localDevPlugin(env),
      VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons/icon-192.svg', 'icons/icon-512.svg', 'icons/maskable-512.svg'],
      manifest: {
        name: 'Cadence — Workout Timing Companion for Hevy',
        short_name: 'Cadence',
        description:
          'Precision workout tracker and per-set start/stop chronometer built for Hevy.',
        theme_color: '#090b0e',
        background_color: '#090b0e',
        display: 'standalone',
        orientation: 'portrait-primary',
        scope: '/',
        start_url: '/',
        categories: ['fitness', 'health', 'sports'],
        icons: [
          {
            src: 'icons/icon-192.svg',
            sizes: '192x192',
            type: 'image/svg+xml',
            purpose: 'any',
          },
          {
            src: 'icons/icon-512.svg',
            sizes: '512x512',
            type: 'image/svg+xml',
            purpose: 'any',
          },
          {
            src: 'icons/maskable-512.svg',
            sizes: '512x512',
            type: 'image/svg+xml',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        navigateFallbackDenylist: [/^\/api\//, /^\/__dev\//],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'gstatic-fonts-cache',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 365 },
            },
          },
        ],
      },
    }),
  ],
    server: {
      port: 5173,
      allowedHosts: ['.ts.net'],
    },
  };
});
