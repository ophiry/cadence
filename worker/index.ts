/**
 * Cloudflare Worker entry point for Cadence.
 * Serves the static PWA from ./dist (via [assets]) and handles only
 * stateless OAuth token broker routes under /api/oauth/*.
 */

interface FetcherLike {
  fetch(request: Request): Promise<Response>;
}

interface Env {
  ASSETS: FetcherLike;
  HEVY_OAUTH_CLIENT_ID?: string;
  HEVY_OAUTH_CLIENT_SECRET?: string;
  HEVY_OAUTH_REDIRECT_URI?: string;
}

async function handleOAuthProxy(
  request: Request,
  env: Env,
  grantType: 'authorization_code' | 'refresh_token',
): Promise<Response> {
  if (request.method !== 'POST') {
    return Response.json(
      { error: 'method_not_allowed' },
      { status: 405, headers: { Allow: 'POST' } },
    );
  }

  if (!env.HEVY_OAUTH_CLIENT_ID || !env.HEVY_OAUTH_CLIENT_SECRET) {
    return Response.json(
      {
        error: 'oauth_not_configured',
        error_description:
          'Cloudflare Worker is missing HEVY_OAUTH_CLIENT_ID or HEVY_OAUTH_CLIENT_SECRET.',
      },
      { status: 503 },
    );
  }

  let body: { code?: string; refresh_token?: string } = {};
  try {
    body = (await request.json()) as { code?: string; refresh_token?: string };
  } catch {
    return Response.json(
      { error: 'invalid_request', error_description: 'Invalid JSON body.' },
      { status: 400 },
    );
  }

  const params = new URLSearchParams({
    grant_type: grantType,
    client_id: env.HEVY_OAUTH_CLIENT_ID,
    client_secret: env.HEVY_OAUTH_CLIENT_SECRET,
  });

  if (grantType === 'authorization_code') {
    const code = body.code?.trim();
    if (!code) {
      return Response.json(
        { error: 'invalid_request', error_description: 'Missing authorization code.' },
        { status: 400 },
      );
    }
    params.set('code', code);
    if (env.HEVY_OAUTH_REDIRECT_URI) {
      params.set('redirect_uri', env.HEVY_OAUTH_REDIRECT_URI);
    }
  } else {
    const refreshToken = body.refresh_token?.trim();
    if (!refreshToken) {
      return Response.json(
        { error: 'invalid_request', error_description: 'Missing refresh_token.' },
        { status: 400 },
      );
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
    const rawText = await upstream.text();
    let data: Record<string, unknown> = {};
    try {
      data = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      data = { error: 'invalid_upstream_response', error_description: rawText.slice(0, 200) };
    }
    if (!upstream.ok) {
      console.error(
        JSON.stringify({
          event: 'hevy_oauth_error',
          grantType,
          status: upstream.status,
          error: data.error ?? null,
          errorDescription: data.error_description ?? null,
        }),
      );
    } else {
      console.log(
        JSON.stringify({
          event: 'hevy_oauth_success',
          grantType,
          status: upstream.status,
          hasAccessToken: Boolean(data.access_token),
          hasRefreshToken: Boolean(data.refresh_token),
          username: typeof data.username === 'string' ? data.username : null,
        }),
      );
    }
    return Response.json(data, { status: upstream.status });
  } catch (err) {
    console.error(
      JSON.stringify({
        event: 'hevy_oauth_network_error',
        grantType,
        message: err instanceof Error ? err.message : String(err),
      }),
    );
    return Response.json(
      {
        error: 'upstream_error',
        error_description:
          err instanceof Error ? err.message : 'Failed to reach Hevy token endpoint.',
      },
      { status: 502 },
    );
  }
}

const ALLOWED_TELEMETRY_EVENTS = new Set([
  'login',
  'workout_saved',
  'workout_dropped',
]);

async function handleTelemetry(request: Request): Promise<Response> {
  if (request.method !== 'POST') {
    return Response.json(
      { error: 'method_not_allowed' },
      { status: 405, headers: { Allow: 'POST' } },
    );
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return new Response(null, { status: 400 });
  }

  const event = typeof body.event === 'string' ? body.event : '';
  if (!ALLOWED_TELEMETRY_EVENTS.has(event)) {
    return new Response(null, { status: 400 });
  }

  // Strictly allow-listed, PII-free structured log for Cloudflare Workers Observability
  const record: Record<string, unknown> = {
    telemetry: true,
    event,
    authMode: typeof body.authMode === 'string' ? body.authMode.slice(0, 16) : 'unknown',
    userHash: typeof body.userHash === 'string' ? body.userHash.slice(0, 16) : null,
    ts: new Date().toISOString(),
  };

  if (typeof body.isPro === 'boolean') record.isPro = body.isPro;
  if (typeof body.syncStatus === 'string') record.syncStatus = body.syncStatus.slice(0, 20);
  if (typeof body.durationSec === 'number' && Number.isFinite(body.durationSec)) {
    record.durationSec = Math.max(0, Math.round(body.durationSec));
  }
  if (typeof body.completedSets === 'number' && Number.isFinite(body.completedSets)) {
    record.completedSets = Math.max(0, Math.round(body.completedSets));
  }
  if (typeof body.timedSets === 'number' && Number.isFinite(body.timedSets)) {
    record.timedSets = Math.max(0, Math.round(body.timedSets));
  }
  if (typeof body.exerciseCount === 'number' && Number.isFinite(body.exerciseCount)) {
    record.exerciseCount = Math.max(0, Math.round(body.exerciseCount));
  }
  if (typeof body.timingSyncTarget === 'string') {
    record.timingSyncTarget = body.timingSyncTarget.slice(0, 32);
  }
  if (typeof body.fromRoutine === 'boolean') record.fromRoutine = body.fromRoutine;

  console.log(JSON.stringify(record));
  return new Response(null, { status: 204 });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/telemetry') {
      return handleTelemetry(request);
    }

    if (url.pathname === '/api/oauth/exchange') {
      return handleOAuthProxy(request, env, 'authorization_code');
    }

    if (url.pathname === '/api/oauth/refresh') {
      return handleOAuthProxy(request, env, 'refresh_token');
    }

    if (url.pathname === '/api/oauth/config') {
      const enabled = Boolean(
        env.HEVY_OAUTH_CLIENT_ID && env.HEVY_OAUTH_CLIENT_SECRET,
      );
      return Response.json({
        enabled,
        clientId: enabled ? env.HEVY_OAUTH_CLIENT_ID : null,
      });
    }

    if (url.pathname === '/api/health') {
      return Response.json({
        ok: true,
        oauthConfigured: Boolean(
          env.HEVY_OAUTH_CLIENT_ID && env.HEVY_OAUTH_CLIENT_SECRET,
        ),
      });
    }

    return env.ASSETS.fetch(request);
  },
};
