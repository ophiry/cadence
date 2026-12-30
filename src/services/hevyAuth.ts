import type { OAuthSession } from '../types/workout';

const HEVY_OAUTH_AUTHORIZE_URL = 'https://hevy.com/oauth/authorize';
const OAUTH_STATE_KEY = 'cadence.oauth.state';

export interface OAuthConfig {
  enabled: boolean;
  clientId: string;
  redirectUri: string;
  proxyBase: string;
}

let runtimeClientId: string | null = null;

export function getOAuthConfig(): OAuthConfig {
  const clientId = (
    runtimeClientId ||
    import.meta.env.VITE_HEVY_OAUTH_CLIENT_ID ||
    ''
  ).trim();
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const redirectUri =
    (import.meta.env.VITE_HEVY_OAUTH_REDIRECT_URI ?? '').trim() ||
    `${origin}/oauth/callback`;
  const proxyBase = (import.meta.env.VITE_OAUTH_PROXY_BASE ?? '').trim().replace(/\/$/, '');

  return {
    enabled: clientId.length > 0,
    clientId,
    redirectUri,
    proxyBase,
  };
}

/**
 * Discovers public OAuth client configuration from the Worker/backend (/api/oauth/config)
 * so client_id doesn't need to be baked at build time and client_secret stays strictly server-side.
 */
export async function fetchRuntimeOAuthConfig(): Promise<OAuthConfig> {
  const current = getOAuthConfig();
  if (current.enabled) return current;

  try {
    const res = await fetch(`${current.proxyBase}/api/oauth/config`, {
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const data = (await res.json()) as { enabled?: boolean; clientId?: string | null };
      if (data.enabled && data.clientId) {
        runtimeClientId = data.clientId.trim();
      }
    }
  } catch {
    // Offline or no backend configured — fall back to static config
  }

  return getOAuthConfig();
}

function generateRandomState(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

const OAUTH_STATE_TTL_MS = 15 * 60 * 1000;

interface StoredOAuthState {
  value: string;
  createdAt: number;
}

function readStoredStates(): StoredOAuthState[] {
  const now = Date.now();
  const collected: StoredOAuthState[] = [];

  for (const store of [localStorage, sessionStorage]) {
    try {
      const raw = store.getItem(OAUTH_STATE_KEY);
      if (!raw) continue;
      if (raw.startsWith('[')) {
        const parsed = JSON.parse(raw) as StoredOAuthState[];
        for (const item of parsed) {
          if (item?.value && now - item.createdAt <= OAUTH_STATE_TTL_MS) {
            collected.push(item);
          }
        }
      } else {
        collected.push({ value: raw, createdAt: now });
      }
    } catch {
      // Ignore storage access errors
    }
  }

  return collected;
}

function writeStoredStates(states: StoredOAuthState[]): void {
  const trimmed = states.slice(-5);
  const serialized = JSON.stringify(trimmed);
  for (const store of [localStorage, sessionStorage]) {
    try {
      if (trimmed.length === 0) store.removeItem(OAUTH_STATE_KEY);
      else store.setItem(OAUTH_STATE_KEY, serialized);
    } catch {
      // Ignore storage access errors
    }
  }
}

export function buildOAuthAuthorizeUrl(): string {
  const config = getOAuthConfig();
  if (!config.enabled) {
    throw new Error('Hevy OAuth is not configured yet (missing OAuth client ID).');
  }
  const state = generateRandomState();
  const existing = readStoredStates();
  writeStoredStates([...existing, { value: state, createdAt: Date.now() }]);

  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    state,
  });

  return `${HEVY_OAUTH_AUTHORIZE_URL}?${params.toString()}`;
}

export function verifyOAuthState(returnedState: string | null): boolean {
  if (!returnedState) return false;
  const states = readStoredStates();
  const matched = states.some((s) => s.value === returnedState);
  if (matched) {
    writeStoredStates(states.filter((s) => s.value !== returnedState));
  }
  return matched;
}

interface TokenResponsePayload {
  access_token: string;
  token_type?: string;
  expires_in?: number;
  refresh_token?: string;
  user_id?: string;
  username?: string;
  profile_pic?: string;
  error?: string;
  error_description?: string;
}

export async function exchangeOAuthCode(code: string): Promise<OAuthSession> {
  const config = getOAuthConfig();
  const res = await fetch(`${config.proxyBase}/api/oauth/exchange`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      code,
      redirect_uri: config.redirectUri,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as TokenResponsePayload;
  if (!res.ok || !data.access_token) {
    throw new Error(
      data.error_description || data.error || `OAuth code exchange failed (${res.status})`,
    );
  }

  const expiresInMs = (data.expires_in ?? 3600) * 1000;
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? null,
    expiresAt: Date.now() + expiresInMs - 60_000, // refresh 60s early
    userId: data.user_id,
    username: data.username,
    profilePic: data.profile_pic,
  };
}

let inFlightRefresh: {
  forRefreshToken: string;
  promise: Promise<OAuthSession>;
} | null = null;

/**
 * Refreshes an expired OAuth token with single-flight deduplication.
 * Hevy refresh tokens are single-use (rotated on every refresh), so concurrent
 * API calls MUST share one refresh request and persist the new token before use.
 */
export async function refreshOAuthToken(
  currentSession: OAuthSession,
): Promise<OAuthSession> {
  const refreshToken = currentSession.refreshToken;
  if (!refreshToken) {
    throw new Error('No OAuth refresh token available. Please sign in again.');
  }

  if (inFlightRefresh && inFlightRefresh.forRefreshToken === refreshToken) {
    return inFlightRefresh.promise;
  }

  const config = getOAuthConfig();
  const promise = (async () => {
    const res = await fetch(`${config.proxyBase}/api/oauth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        refresh_token: refreshToken,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as TokenResponsePayload;
    if (!res.ok || !data.access_token) {
      throw new Error(
        data.error_description || data.error || `OAuth token refresh failed (${res.status})`,
      );
    }

    const expiresInMs = (data.expires_in ?? 3600) * 1000;
    // Note: Hevy refresh responses do not re-send user_id / username / profile_pic,
    // so preserve them from the prior session.
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token ?? refreshToken,
      expiresAt: Date.now() + expiresInMs - 60_000,
      userId: data.user_id ?? currentSession.userId,
      username: data.username ?? currentSession.username,
      profilePic: data.profile_pic ?? currentSession.profilePic,
    };
  })().finally(() => {
    if (inFlightRefresh?.forRefreshToken === refreshToken) {
      inFlightRefresh = null;
    }
  });

  inFlightRefresh = { forRefreshToken: refreshToken, promise };
  return promise;
}
