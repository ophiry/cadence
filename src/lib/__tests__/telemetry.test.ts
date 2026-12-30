import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendTelemetry } from '../telemetry';

describe('telemetry helper', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sends anonymous hashed user id and event metadata without throwing on network errors', async () => {
    const fetchMock = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>(
      async () => new Response(null, { status: 204 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await sendTelemetry(
      {
        event: 'workout_saved',
        authMode: 'oauth',
        syncStatus: 'synced',
        durationSec: 2410,
        completedSets: 14,
        timedSets: 12,
        exerciseCount: 5,
        timingSyncTarget: 'notes_and_description',
        fromRoutine: true,
      },
      'user-raw-id-123',
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/telemetry');
    const parsed = JSON.parse(String(init?.body)) as Record<string, unknown>;
    expect(parsed.event).toBe('workout_saved');
    expect(parsed.completedSets).toBe(14);
    expect(parsed.userHash).toMatch(/^[a-f0-9]{12}$/);
    expect(parsed.userHash).not.toContain('user-raw-id-123');

    // Must never throw if fetch fails offline
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('offline');
      }),
    );
    await expect(
      sendTelemetry({ event: 'workout_dropped', authMode: 'oauth', durationSec: 45 }),
    ).resolves.toBeUndefined();
  });
});
