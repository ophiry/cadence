import type { AuthMode, TimingSyncTarget } from '../types/workout';

export type TelemetryEventName = 'login' | 'workout_saved' | 'workout_dropped';

export interface TelemetryPayload {
  event: TelemetryEventName;
  authMode: AuthMode;
  userHash?: string;
  isPro?: boolean;
  syncStatus?: 'synced' | 'local_only' | 'pending_sync' | 'demo';
  durationSec?: number;
  completedSets?: number;
  timedSets?: number;
  exerciseCount?: number;
  timingSyncTarget?: TimingSyncTarget;
  fromRoutine?: boolean;
}

/**
 * Computes a short, non-reversible anonymous hash prefix from a user ID
 * so unique sessions can be counted in Cloudflare logs without logging PII.
 */
async function hashUserId(userId: string | undefined | null): Promise<string | undefined> {
  if (!userId) return undefined;
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const encoded = new TextEncoder().encode(`cadence:${userId}`);
      const digest = await crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(digest).slice(0, 6))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fallback omitted
  }
  return undefined;
}

export async function sendTelemetry(
  payload: Omit<TelemetryPayload, 'userHash'>,
  userId?: string | null,
): Promise<void> {
  try {
    const userHash = await hashUserId(userId);
    const body = JSON.stringify({
      ...payload,
      ...(userHash ? { userHash } : {}),
    });

    const base = (import.meta.env.VITE_OAUTH_PROXY_BASE ?? '').trim().replace(/\/$/, '');
    const url = `${base}/api/telemetry`;

    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([body], { type: 'application/json' });
      if (navigator.sendBeacon(url, blob)) return;
    }

    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    });
  } catch {
    // Telemetry is strictly best-effort and must never affect workout tracking
  }
}

export function trackLogin(opts: {
  authMode: AuthMode;
  userId?: string | null;
  isPro?: boolean;
}): void {
  void sendTelemetry(
    {
      event: 'login',
      authMode: opts.authMode,
      isPro: opts.isPro,
    },
    opts.userId,
  );
}

export function trackWorkoutSaved(opts: {
  authMode: AuthMode;
  userId?: string | null;
  syncStatus: 'synced' | 'local_only' | 'pending_sync' | 'demo';
  durationSec: number;
  completedSets: number;
  timedSets: number;
  exerciseCount: number;
  timingSyncTarget: TimingSyncTarget;
  fromRoutine: boolean;
}): void {
  void sendTelemetry(
    {
      event: 'workout_saved',
      authMode: opts.authMode,
      syncStatus: opts.syncStatus,
      durationSec: Math.max(0, Math.round(opts.durationSec)),
      completedSets: opts.completedSets,
      timedSets: opts.timedSets,
      exerciseCount: opts.exerciseCount,
      timingSyncTarget: opts.timingSyncTarget,
      fromRoutine: opts.fromRoutine,
    },
    opts.userId,
  );
}

export function trackWorkoutDropped(opts: {
  authMode: AuthMode;
  userId?: string | null;
  durationSec: number;
  completedSets: number;
  timedSets: number;
  exerciseCount: number;
  fromRoutine: boolean;
}): void {
  void sendTelemetry(
    {
      event: 'workout_dropped',
      authMode: opts.authMode,
      durationSec: Math.max(0, Math.round(opts.durationSec)),
      completedSets: opts.completedSets,
      timedSets: opts.timedSets,
      exerciseCount: opts.exerciseCount,
      fromRoutine: opts.fromRoutine,
    },
    opts.userId,
  );
}
