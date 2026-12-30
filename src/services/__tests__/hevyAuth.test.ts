import { afterEach, describe, expect, it, vi } from 'vitest';
import { refreshOAuthToken } from '../hevyAuth';
import type { OAuthSession } from '../../types/workout';

describe('hevyAuth single-flight OAuth refresh', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('deduplicates concurrent refresh calls and preserves user profile metadata', async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        access_token: 'new_access_123',
        refresh_token: 'rotated_refresh_456',
        expires_in: 3600,
      }),
    }));
    vi.stubGlobal('fetch', fetchMock);

    const existing: OAuthSession = {
      accessToken: 'expired_access',
      refreshToken: 'single_use_refresh_1',
      expiresAt: Date.now() - 5000,
      userId: 'user-uuid-1',
      username: 'jane_lifts',
      profilePic: 'https://example.com/pic.jpg',
    };

    // Fire two parallel refreshes (simulating Promise.all when access token expires)
    const [resA, resB] = await Promise.all([
      refreshOAuthToken(existing),
      refreshOAuthToken(existing),
    ]);

    // Must hit /api/oauth/refresh ONCE so single-use refresh token rotation never collides
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(resA.accessToken).toBe('new_access_123');
    expect(resA.refreshToken).toBe('rotated_refresh_456');
    expect(resB).toEqual(resA);
    // Preserves identity fields that Hevy does not return on refresh
    expect(resA.userId).toBe('user-uuid-1');
    expect(resA.username).toBe('jane_lifts');
    expect(resA.profilePic).toBe('https://example.com/pic.jpg');
  });
});
