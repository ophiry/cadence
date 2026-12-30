/**
 * Server-side OAuth 2.0 Authorization Code Exchange for Hevy.
 * Keeps HEVY_OAUTH_CLIENT_SECRET strictly off the client browser.
 *
 * Compatible with Vercel Serverless Functions (and trivially adaptable to Cloudflare Workers / Node).
 */

interface ReqLike {
  method?: string;
  body?: { code?: string; redirect_uri?: string } | string;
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
  const configuredRedirect = process.env.HEVY_OAUTH_REDIRECT_URI;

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
      ? (JSON.parse(req.body || '{}') as { code?: string; redirect_uri?: string })
      : (req.body ?? {});

  const code = parsed.code?.trim();
  if (!code) {
    res.status(400).json({ error: 'invalid_request', error_description: 'Missing code' });
    return;
  }

  const params = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    client_id: clientId,
    client_secret: clientSecret,
  });

  if (configuredRedirect) {
    params.set('redirect_uri', configuredRedirect);
  }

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
