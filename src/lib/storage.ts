import type { ExerciseTemplate, Routine, RoutineFolder, Workout } from '../types/hevy';
import type {
  ActiveWorkoutSession,
  AppPreferences,
  AuthState,
  CompletedWorkoutLog,
} from '../types/workout';

const DB_NAME = 'cadence-hevy-db';
const DB_VERSION = 1;

const STORE_KV = 'kv';
const STORE_LOGS = 'workout_logs';

const AUTH_STORAGE_KEY = 'cadence.auth.v1';
const PREFS_STORAGE_KEY = 'cadence.prefs.v1';

export const DEFAULT_PREFERENCES: AppPreferences = {
  theme: 'dark',
  trackerViewMode: 'focus',
  weightUnitOverride: 'auto',
  distanceUnitOverride: 'auto',
  timingSyncTarget: 'notes_and_description',
  soundEnabled: true,
  hapticsEnabled: true,
  wakeLockEnabled: true,
  showRpe: true,
  autoStartRestOnStop: true,
};

export const DEFAULT_AUTH_STATE: AuthState = {
  mode: 'none',
  apiKey: null,
  oauth: null,
  user: null,
};

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
      if (!db.objectStoreNames.contains(STORE_LOGS)) {
        const logStore = db.createObjectStore(STORE_LOGS, { keyPath: 'id' });
        logStore.createIndex('startedAt', 'startedAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function kvGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openDb();
    return await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readonly');
      const req = tx.objectStore(STORE_KV).get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

async function kvSet<T>(key: string, value: T | null): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readwrite');
      const store = tx.objectStore(STORE_KV);
      const req = value === null ? store.delete(key) : store.put(value, key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Fallback silent failure when storage is restricted
  }
}

export function loadAuthState(): AuthState {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUTH_STATE };
    const parsed = JSON.parse(raw) as Partial<AuthState>;
    const mode = parsed.mode ?? 'none';
    // Production builds allow only Hevy OAuth or Demo sessions (no personal API key mode)
    if (!import.meta.env.DEV && mode === 'api_key') {
      return { ...DEFAULT_AUTH_STATE };
    }
    return {
      mode,
      apiKey: parsed.apiKey ?? null,
      oauth: parsed.oauth ?? null,
      user: parsed.user ?? null,
    };
  } catch {
    return { ...DEFAULT_AUTH_STATE };
  }
}

export function saveAuthState(auth: AuthState): void {
  try {
    localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(auth));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPreferences(): AppPreferences {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCES };
    return {
      ...DEFAULT_PREFERENCES,
      ...(JSON.parse(raw) as Partial<AppPreferences>),
    };
  } catch {
    return { ...DEFAULT_PREFERENCES };
  }
}

export function savePreferences(prefs: AppPreferences): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadActiveWorkout(): Promise<ActiveWorkoutSession | null> {
  return kvGet<ActiveWorkoutSession>('active_workout');
}

export function saveActiveWorkout(session: ActiveWorkoutSession | null): Promise<void> {
  return kvSet('active_workout', session);
}

export async function listCompletedWorkouts(): Promise<CompletedWorkoutLog[]> {
  try {
    const db = await openDb();
    return await new Promise<CompletedWorkoutLog[]>((resolve, reject) => {
      const tx = db.transaction(STORE_LOGS, 'readonly');
      const req = tx.objectStore(STORE_LOGS).getAll();
      req.onsuccess = () => {
        const logs = (req.result as CompletedWorkoutLog[]) ?? [];
        logs.sort((a, b) => b.startedAt - a.startedAt);
        resolve(logs);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveCompletedWorkout(log: CompletedWorkoutLog): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_LOGS, 'readwrite');
      const req = tx.objectStore(STORE_LOGS).put(log);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore storage error
  }
}

export async function deleteCompletedWorkout(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_LOGS, 'readwrite');
      const req = tx.objectStore(STORE_LOGS).delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  } catch {
    // Ignore storage error
  }
}

export interface CachedRoutineLibrary {
  fetchedAt: number;
  folders: RoutineFolder[];
  routines: Routine[];
}

export function loadCachedRoutines(cacheScope: string): Promise<CachedRoutineLibrary | null> {
  return kvGet<CachedRoutineLibrary>(`routines_${cacheScope}`);
}

export function saveCachedRoutines(
  cacheScope: string,
  data: CachedRoutineLibrary,
): Promise<void> {
  return kvSet(`routines_${cacheScope}`, data);
}

export function loadCachedTemplates(cacheScope: string): Promise<ExerciseTemplate[] | null> {
  return kvGet<ExerciseTemplate[]>(`templates_${cacheScope}`);
}

export function saveCachedTemplates(
  cacheScope: string,
  templates: ExerciseTemplate[],
): Promise<void> {
  return kvSet(`templates_${cacheScope}`, templates);
}

export interface CachedCloudWorkouts {
  fetchedAt: number;
  workouts: Workout[];
}

export function loadCachedCloudWorkouts(
  cacheScope: string,
): Promise<CachedCloudWorkouts | null> {
  return kvGet<CachedCloudWorkouts>(`cloud_workouts_${cacheScope}`);
}

export function saveCachedCloudWorkouts(
  cacheScope: string,
  data: CachedCloudWorkouts,
): Promise<void> {
  return kvSet(`cloud_workouts_${cacheScope}`, data);
}
