/**
 * Cloudflare Pages Function: POST /api/oauth/refresh
 * Refreshes an expired Hevy OAuth access token using the server-side client_secret.
 */

interface CfEnv {
  HEVY_OAUTH_CLIENT_ID?: string;
  HEVY_OAUTH_CLIENT_SECRET?: string;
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

  let body: { refresh_token?: string } = {};
  try {
    body = (await request.json()) as { refresh_token?: string };
  } catch {
    return Response.json(
      { error: 'invalid_request', error_description: 'Invalid JSON body.' },
      { status: 400 },
    );
  }

  const refreshToken = body.refresh_token?.trim();
  if (!refreshToken) {
    return Response.json(
      { error: 'invalid_request', error_description: 'Missing refresh_token.' },
      { status: 400 },
    );
  }

  const params = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: env.HEVY_OAUTH_CLIENT_ID,
    client_secret: env.HEVY_OAUTH_CLIENT_SECRET,
  });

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
