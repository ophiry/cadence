/**
 * Cloudflare Pages Function: POST /api/oauth/exchange
 * Exchanges a single-use Hevy OAuth authorization code for access/refresh tokens
 * without exposing HEVY_OAUTH_CLIENT_SECRET to the browser.
 *
 * Free-tier friendly: zero database, zero KV, pure stateless token broker.
 */

interface CfEnv {
  HEVY_OAUTH_CLIENT_ID?: string;
  HEVY_OAUTH_CLIENT_SECRET?: string;
  HEVY_OAUTH_REDIRECT_URI?: string;
}

interface CfContext {
  request: Request;
  env: CfEnv;
}

export async function onRequestPost(context: CfContext): Promise<Response> {
  const { request, env } = context;

  if (!env.HEVY_OAUTH_CLIENT_ID || !env.HEVY_OAUTH_CLIENT_SECRET) {
    return Response.json(
      {
        error: 'oauth_not_configured',
        error_description:
          'Cloudflare Pages environment is missing HEVY_OAUTH_CLIENT_ID or HEVY_OAUTH_CLIENT_SECRET.',
      },
      { status: 503 },
    );
  }

  let body: { code?: string; redirect_uri?: string } = {};
  try {
    body = (await request.json()) as { code?: string; redirect_uri?: string };
  } catch {
    return Response.json(
      { error: 'invalid_request', error_description: 'Invalid JSON body.' },
      { status: 400 },
    );
  }

  const code = body.code?.trim();
  if (!code) {
    return Response.json(
      { error: 'invalid_request', error_description: 'Missing authorization code.' },
      { status: 400 },
    );
  }

  const params = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    client_id: env.HEVY_OAUTH_CLIENT_ID,
    client_secret: env.HEVY_OAUTH_CLIENT_SECRET,
  });

  if (env.HEVY_OAUTH_REDIRECT_URI) {
    params.set('redirect_uri', env.HEVY_OAUTH_REDIRECT_URI);
  }

  const upstream = await fetch('https://hevy.com/api/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: params.toString(),
  });

  const data = await upstream.json().catch(() => ({}));
  return Response.json(data, { status: upstream.status });
}
