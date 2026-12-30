/**
 * Server-side OAuth 2.0 Refresh Token Exchange for Hevy.
 * Keeps HEVY_OAUTH_CLIENT_SECRET strictly off the client browser.
 */

interface ReqLike {
  method?: string;
  body?: { refresh_token?: string } | string;
}

interface ResLike {
  status: (code: number) => ResLike;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
}

export default async function handler(req: ReqLike, res: ResLike) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const clientId = process.env.HEVY_OAUTH_CLIENT_ID;
  const clientSecret = process.env.HEVY_OAUTH_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    res.status(503).json({
      error: 'oauth_not_configured',
      error_description:
        'Server is missing HEVY_OAUTH_CLIENT_ID or HEVY_OAUTH_CLIENT_SECRET.',
    });
    return;
  }

  const parsed =
    typeof req.body === 'string'
      ? (JSON.parse(req.body || '{}') as { refresh_token?: string })
      : (req.body ?? {});

  const refreshToken = parsed.refresh_token?.trim();
  if (!refreshToken) {
    res
      .status(400)
      .json({ error: 'invalid_request', error_description: 'Missing refresh_token' });
    return;
  }

  const params = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: clientId,
    client_secret: clientSecret,
  });

  try {
    const tokenRes = await fetch('https://hevy.com/api/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: params.toString(),
    });

    const data = await tokenRes.json().catch(() => ({}));
    res.status(tokenRes.status).json(data);
  } catch (err) {
    res.status(502).json({
      error: 'upstream_error',
      error_description:
        err instanceof Error ? err.message : 'Failed to reach Hevy token endpoint.',
    });
  }
}
