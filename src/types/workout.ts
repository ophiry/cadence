import type {
  DistanceUnit,
  ExerciseType,
  RepRange,
  RpeValue,
  SetType,
  UserInfo,
  WeightUnit,
} from './hevy';

export type AuthMode = 'none' | 'api_key' | 'oauth' | 'demo';

export interface OAuthSession {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: number; // epoch ms
  userId?: string;
  username?: string;
  profilePic?: string;
}

export interface AuthState {
  mode: AuthMode;
  apiKey: string | null;
  oauth: OAuthSession | null;
  user: UserInfo | null;
}

export type TimingSyncTarget =
  | 'notes_and_description'
  | 'exercise_notes'
  | 'workout_description'
  | 'local_only';

export type ThemeMode = 'dark' | 'light';

export type TrackerViewMode = 'focus' | 'plan';

export interface AppPreferences {
  theme: ThemeMode;
  trackerViewMode: TrackerViewMode;
  weightUnitOverride: WeightUnit | 'auto';
  distanceUnitOverride: DistanceUnit | 'auto';
  timingSyncTarget: TimingSyncTarget;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  wakeLockEnabled: boolean;
  showRpe: boolean;
  autoStartRestOnStop: boolean;
}

export interface PreviousSetReference {
  weight_kg: number | null;
  reps: number | null;
  distance_meters: number | null;
  duration_seconds: number | null;
  rpe: number | null;
  custom_metric: number | null;
  set_type: SetType;
}

export interface TrackedSet {
  id: string;
  type: SetType;
  weight_kg: number | null;
  reps: number | null;
  rep_range: RepRange | null;
  distance_meters: number | null;
  duration_seconds: number | null;
  custom_metric: number | null;
  rpe: RpeValue | null;
  completed: boolean;
  /** Epoch ms when user started performing this set */
  startedAt: number | null;
  /** Epoch ms when user stopped performing this set */
  endedAt: number | null;
  /** Measured rest duration in ms between previous completed set stop and this set start */
  restBeforeMs: number | null;
  /** Reference from last session for this exercise/set index */
  previous: PreviousSetReference | null;
}

export interface TrackedExercise {
  id: string;
  exercise_template_id: string;
  title: string;
  exerciseType: ExerciseType;
  primaryMuscleGroup?: string;
  thumbnailUrl?: string | null;
  superset_id: number | null;
  rest_seconds: number | null;
  notes: string;
  routinePinnedNotes: string[];
  sets: TrackedSet[];
}

export interface ActiveRestTimer {
  startedAt: number;
  targetEndAt: number;
  durationSeconds: number;
  exerciseId: string;
  exerciseTitle: string;
}

export interface ActiveWorkoutSession {
  id: string;
  routineId: string | null;
  routineTitle: string | null;
  title: string;
  description: string;
  isPrivate: boolean;
  startedAt: number;
  exercises: TrackedExercise[];
  /** Currently running set timer (only one active at a time) */
  activeSetRef: {
    exerciseId: string;
    setId: string;
  } | null;
  /** Timestamp of the most recently stopped set for computing actual rest intervals */
  lastSetEndedAt: number | null;
  /** Active rest countdown timer */
  restTimer: ActiveRestTimer | null;
}

export interface TimelineSegment {
  kind: 'set' | 'rest';
  startMs: number;
  endMs: number;
  durationMs: number;
  label?: string;
  exerciseId?: string;
  setId?: string;
}

export interface WorkoutTimingStats {
  totalWorkoutMs: number;
  totalActiveMs: number;
  totalRestMs: number;
  untrackedMs: number;
  timedSetCount: number;
  completedSetCount: number;
  totalSetCount: number;
  avgSetMs: number | null;
  avgRestMs: number | null;
  workToRestRatio: number | null;
  totalVolumeKg: number;
  timeline: TimelineSegment[];
}

export interface CompletedWorkoutLog {
  id: string;
  hevyWorkoutId: string | null;
  syncStatus: 'synced' | 'local_only' | 'pending_sync' | 'demo';
  syncError: string | null;
  syncedAt: number | null;
  timingSyncTarget: TimingSyncTarget;
  routineId: string | null;
  title: string;
  description: string;
  isPrivate: boolean;
  startedAt: number;
  endedAt: number;
  exercises: TrackedExercise[];
  stats: WorkoutTimingStats;
}
