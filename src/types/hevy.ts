export type SetType = 'warmup' | 'normal' | 'failure' | 'dropset';

export type RpeValue = 6 | 7 | 7.5 | 8 | 8.5 | 9 | 9.5 | 10;

export const RPE_VALUES: RpeValue[] = [6, 7, 7.5, 8, 8.5, 9, 9.5, 10];

export type ExerciseType =
  | 'weight_reps'
  | 'reps_only'
  | 'bodyweight_reps'
  | 'bodyweight_assisted_reps'
  | 'duration'
  | 'weight_duration'
  | 'distance_duration'
  | 'short_distance_weight';

export type WeightUnit = 'kg' | 'lbs';
export type DistanceUnit = 'kilometers' | 'miles';

export interface UserInfo {
  id: string;
  username: string;
  name: string;
  url: string;
  weight_unit: WeightUnit;
  distance_unit: DistanceUnit;
  is_pro: boolean;
}

export interface UserInfoResponse {
  data: UserInfo;
}

export interface RoutineFolder {
  id: number;
  index: number;
  title: string;
  updated_at: string;
  created_at: string;
}

export interface ExerciseNote {
  id: string;
  content: string;
  created_at: string;
}

export interface ExerciseNoteInput {
  content: string;
}

export interface RepRange {
  start: number | null;
  end: number | null;
}

export interface RoutineSet {
  index: number;
  type: SetType;
  weight_kg: number | null;
  reps: number | null;
  rep_range?: RepRange | null;
  distance_meters: number | null;
  duration_seconds: number | null;
  custom_metric?: number | null;
}

export interface RoutineExercise {
  index: number;
  title: string;
  rest_seconds: number | null;
  notes: string | null;
  pinned_notes?: ExerciseNote[];
  exercise_template_id: string;
  superset_id: number | null;
  sets: RoutineSet[];
}

export interface Routine {
  id: string;
  title: string;
  folder_id: number | null;
  updated_at: string;
  created_at: string;
  exercises: RoutineExercise[];
}

export interface ExerciseTemplate {
  id: string;
  title: string;
  type: ExerciseType;
  primary_muscle_group: string;
  secondary_muscle_groups: string[];
  equipment?: string;
  is_custom: boolean;
  thumbnail_url?: string | null;
}

export interface ExerciseHistoryEntry {
  workout_id: string;
  workout_title: string;
  workout_start_time: string;
  workout_end_time: string;
  exercise_template_id: string;
  weight_kg: number | null;
  reps: number | null;
  distance_meters: number | null;
  duration_seconds: number | null;
  rpe: number | null;
  custom_metric: number | null;
  set_type: SetType;
}

export interface WorkoutSet {
  index: number;
  type: SetType;
  weight_kg: number | null;
  reps: number | null;
  distance_meters: number | null;
  duration_seconds: number | null;
  rpe: number | null;
  custom_metric: number | null;
}

export interface WorkoutExercise {
  index: number;
  title: string;
  notes: string | null;
  pinned_notes?: ExerciseNote[];
  exercise_template_id: string;
  superset_id: number | null;
  sets: WorkoutSet[];
}

export interface Workout {
  id: string;
  title: string;
  routine_id?: string | null;
  description: string | null;
  start_time: string;
  end_time: string;
  updated_at: string;
  created_at: string;
  exercises: WorkoutExercise[];
}

export interface PostWorkoutsRequestSet {
  type: SetType;
  weight_kg: number | null;
  reps: number | null;
  distance_meters: number | null;
  duration_seconds: number | null;
  custom_metric: number | null;
  rpe: RpeValue | null;
}

export interface PostWorkoutsRequestExercise {
  exercise_template_id: string;
  superset_id: number | null;
  notes?: string | null;
  pinned_notes?: ExerciseNoteInput[];
  sets: PostWorkoutsRequestSet[];
}

export interface PostWorkoutsRequestBody {
  workout: {
    title: string;
    description: string | null;
    start_time: string;
    end_time: string;
    is_private: boolean;
    exercises: PostWorkoutsRequestExercise[];
  };
}
