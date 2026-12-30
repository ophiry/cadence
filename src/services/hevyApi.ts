import type {
  ExerciseHistoryEntry,
  ExerciseTemplate,
  PostWorkoutsRequestBody,
  Routine,
  RoutineFolder,
  UserInfo,
  UserInfoResponse,
  Workout,
} from '../types/hevy';
import type { AuthState, OAuthSession } from '../types/workout';
import {
  DEMO_EXERCISE_TEMPLATES,
  DEMO_FOLDERS,
  DEMO_HISTORY,
  DEMO_RECENT_WORKOUTS,
  DEMO_ROUTINES,
  DEMO_USER,
} from './demoData';
import { refreshOAuthToken } from './hevyAuth';

const HEVY_API_BASE = 'https://api.hevyapp.com';

export class HevyApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'HevyApiError';
    this.status = status;
  }
}

export class HevyClient {
  private auth: AuthState;
  private onOAuthRefresh?: (session: OAuthSession) => void;

  constructor(auth: AuthState, onOAuthRefresh?: (session: OAuthSession) => void) {
    this.auth = auth;
    this.onOAuthRefresh = onOAuthRefresh;
  }

  private async getAuthHeaders(): Promise<Record<string, string>> {
    if (this.auth.mode === 'api_key' && this.auth.apiKey) {
      return { 'api-key': this.auth.apiKey };
    }

    if (this.auth.mode === 'oauth' && this.auth.oauth) {
      let session = this.auth.oauth;
      if (Date.now() >= session.expiresAt && session.refreshToken) {
        session = await refreshOAuthToken(session);
        this.auth = { ...this.auth, oauth: session };
        this.onOAuthRefresh?.(session);
      }
      return { Authorization: `Bearer ${session.accessToken}` };
    }

    throw new HevyApiError('Not authenticated with Hevy.', 401);
  }

  private async request<T>(
    path: string,
    init: RequestInit = {},
    allowRefreshRetry = true,
  ): Promise<T> {
    const headers = await this.getAuthHeaders();
    const res = await fetch(`${HEVY_API_BASE}${path}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
        ...(init.headers ?? {}),
      },
    });

    if (
      res.status === 401 &&
      allowRefreshRetry &&
      this.auth.mode === 'oauth' &&
      this.auth.oauth?.refreshToken
    ) {
      const refreshed = await refreshOAuthToken(this.auth.oauth);
      this.auth = { ...this.auth, oauth: refreshed };
      this.onOAuthRefresh?.(refreshed);
      return this.request<T>(path, init, false);
    }

    if (!res.ok) {
      let detail = `Hevy API error (${res.status})`;
      try {
        const errJson = (await res.json()) as { error?: string; message?: string };
        detail = errJson.error || errJson.message || detail;
      } catch {
        // Use generic message
      }
      throw new HevyApiError(detail, res.status);
    }

    return (await res.json()) as T;
  }

  async getUserInfo(): Promise<UserInfo> {
    if (this.auth.mode === 'demo') return DEMO_USER;
    const res = await this.request<UserInfoResponse>('/v1/user/info');
    return res.data;
  }

  async getAllRoutineFolders(): Promise<RoutineFolder[]> {
    if (this.auth.mode === 'demo') return DEMO_FOLDERS;

    const all: RoutineFolder[] = [];
    let page = 1;
    let pageCount = 1;
    const maxPages = 20;

    while (page <= pageCount && page <= maxPages) {
      const res = await this.request<{
        page: number;
        page_count: number;
        routine_folders: RoutineFolder[];
      }>(`/v1/routine_folders?page=${page}&pageSize=10`);
      all.push(...(res.routine_folders ?? []));
      pageCount = res.page_count ?? 1;
      page += 1;
    }

    return all.sort((a, b) => a.index - b.index);
  }

  async getAllRoutines(): Promise<Routine[]> {
    if (this.auth.mode === 'demo') return DEMO_ROUTINES;

    const all: Routine[] = [];
    let page = 1;
    let pageCount = 1;
    const maxPages = 30;

    while (page <= pageCount && page <= maxPages) {
      const res = await this.request<{
        page: number;
        page_count: number;
        routines: Routine[];
      }>(`/v1/routines?page=${page}&pageSize=10`);
      all.push(...(res.routines ?? []));
      pageCount = res.page_count ?? 1;
      page += 1;
    }

    return all;
  }

  async getExerciseTemplate(id: string): Promise<ExerciseTemplate | null> {
    if (this.auth.mode === 'demo') {
      return DEMO_EXERCISE_TEMPLATES.find((t) => t.id === id) ?? null;
    }
    try {
      return await this.request<ExerciseTemplate>(
        `/v1/exercise_templates/${encodeURIComponent(id)}`,
      );
    } catch {
      return null;
    }
  }

  async getAllExerciseTemplates(maxPages = 12): Promise<ExerciseTemplate[]> {
    if (this.auth.mode === 'demo') return DEMO_EXERCISE_TEMPLATES;

    const all: ExerciseTemplate[] = [];
    let page = 1;
    let pageCount = 1;

    while (page <= pageCount && page <= maxPages) {
      const res = await this.request<{
        page: number;
        page_count: number;
        exercise_templates: ExerciseTemplate[];
      }>(`/v1/exercise_templates?page=${page}&pageSize=100`);
      all.push(...(res.exercise_templates ?? []));
      pageCount = res.page_count ?? 1;
      page += 1;
    }

    return all;
  }

  async getExerciseHistory(exerciseTemplateId: string): Promise<ExerciseHistoryEntry[]> {
    if (this.auth.mode === 'demo') {
      return DEMO_HISTORY[exerciseTemplateId] ?? [];
    }
    try {
      const res = await this.request<{ exercise_history: ExerciseHistoryEntry[] }>(
        `/v1/exercise_history/${encodeURIComponent(exerciseTemplateId)}`,
      );
      return res.exercise_history ?? [];
    } catch {
      return [];
    }
  }

  async getWorkouts(page = 1, pageSize = 10): Promise<{
    page: number;
    page_count: number;
    workouts: Workout[];
  }> {
    if (this.auth.mode === 'demo') {
      return { page: 1, page_count: 1, workouts: DEMO_RECENT_WORKOUTS };
    }
    return this.request(`/v1/workouts?page=${page}&pageSize=${Math.min(10, pageSize)}`);
  }

  /**
   * Fetches up to `maxPages` (10 workouts/page) for client-side analytics aggregation.
   * Stops early once all pages are fetched.
   */
  async getRecentWorkoutsForAnalytics(maxPages = 5): Promise<Workout[]> {
    if (this.auth.mode === 'demo') {
      return DEMO_RECENT_WORKOUTS;
    }

    const all: Workout[] = [];
    let page = 1;
    let pageCount = 1;

    while (page <= pageCount && page <= maxPages) {
      const res = await this.getWorkouts(page, 10);
      all.push(...(res.workouts ?? []));
      pageCount = res.page_count ?? 1;
      page += 1;
    }

    return all;
  }

  async createWorkout(body: PostWorkoutsRequestBody): Promise<Workout> {
    if (this.auth.mode === 'demo') {
      const nowIso = new Date().toISOString();
      return {
        id: `demo-synced-${Date.now()}`,
        title: body.workout.title,
        description: body.workout.description,
        start_time: body.workout.start_time,
        end_time: body.workout.end_time,
        created_at: nowIso,
        updated_at: nowIso,
        exercises: body.workout.exercises.map((ex, idx) => ({
          index: idx,
          title:
            DEMO_EXERCISE_TEMPLATES.find((t) => t.id === ex.exercise_template_id)?.title ??
            'Exercise',
          exercise_template_id: ex.exercise_template_id,
          superset_id: ex.superset_id,
          notes: ex.pinned_notes?.map((n) => n.content).join('\n') ?? ex.notes ?? null,
          sets: ex.sets.map((s, sIdx) => ({
            index: sIdx,
            ...s,
          })),
        })),
      };
    }

    const res = await this.request<{ workout: Workout[] | Workout }>('/v1/workouts', {
      method: 'POST',
      body: JSON.stringify(body),
    });
    if (Array.isArray(res.workout)) {
      return res.workout[0];
    }
    return res.workout;
  }
}

/**
 * Extracts sets from the most recent completed workout in an exercise's history array.
 */
export function extractLatestSessionSets(
  history: ExerciseHistoryEntry[],
): ExerciseHistoryEntry[] {
  if (history.length === 0) return [];
  const sorted = [...history].sort(
    (a, b) =>
      new Date(b.workout_start_time).getTime() - new Date(a.workout_start_time).getTime(),
  );
  const latestWorkoutId = sorted[0].workout_id;
  return history.filter((entry) => entry.workout_id === latestWorkoutId);
}
