import type {
  ExerciseHistoryEntry,
  ExerciseTemplate,
  ExerciseType,
  Routine,
  RoutineExercise,
  SetType,
} from '../types/hevy';
import type {
  ActiveWorkoutSession,
  PreviousSetReference,
  TrackedExercise,
  TrackedSet,
} from '../types/workout';

let idCounter = 0;

export function makeId(prefix: string): string {
  idCounter += 1;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${idCounter}`;
}

export interface SupersetVisual {
  label: string;
  accentHex: string;
  badgeClass: string;
  borderColor: string;
}

const SUPERSET_PALETTE: Omit<SupersetVisual, 'label'>[] = [
  {
    accentHex: '#3b82f6',
    badgeClass: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
    borderColor: '#3b82f6',
  },
  {
    accentHex: '#8b5cf6',
    badgeClass: 'bg-violet-500/15 text-violet-400 border-violet-500/30',
    borderColor: '#8b5cf6',
  },
  {
    accentHex: '#14b8a6',
    badgeClass: 'bg-teal-500/15 text-teal-400 border-teal-500/30',
    borderColor: '#14b8a6',
  },
  {
    accentHex: '#f59e0b',
    badgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    borderColor: '#f59e0b',
  },
];

export function buildSupersetMap(
  exercises: { superset_id: number | null }[],
): Map<number, SupersetVisual> {
  const map = new Map<number, SupersetVisual>();
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let idx = 0;

  for (const ex of exercises) {
    if (ex.superset_id === null || map.has(ex.superset_id)) continue;
    const palette = SUPERSET_PALETTE[idx % SUPERSET_PALETTE.length];
    map.set(ex.superset_id, {
      ...palette,
      label: `SS ${letters[idx % letters.length]}`,
    });
    idx += 1;
  }

  return map;
}

export function inferExerciseTypeFromRoutineExercise(ex: RoutineExercise): ExerciseType {
  const hasDistance = ex.sets.some((s) => s.distance_meters != null && s.distance_meters > 0);
  const hasDuration = ex.sets.some((s) => s.duration_seconds != null && s.duration_seconds > 0);
  const hasWeight = ex.sets.some((s) => s.weight_kg != null && s.weight_kg > 0);
  const hasReps = ex.sets.some((s) => (s.reps != null && s.reps > 0) || s.rep_range != null);

  if (hasDistance && hasDuration) return 'distance_duration';
  if (hasDistance && hasWeight) return 'short_distance_weight';
  if (hasDuration && hasWeight) return 'weight_duration';
  if (hasDuration && !hasReps) return 'duration';
  if (!hasWeight && hasReps) return 'reps_only';
  return 'weight_reps';
}

function sanitizeSetByExerciseType(
  exerciseType: ExerciseType,
  raw: {
    weight_kg: number | null;
    reps: number | null;
    distance_meters: number | null;
    duration_seconds: number | null;
  },
) {
  const usesWeight =
    exerciseType === 'weight_reps' ||
    exerciseType === 'bodyweight_reps' ||
    exerciseType === 'bodyweight_assisted_reps' ||
    exerciseType === 'weight_duration' ||
    exerciseType === 'short_distance_weight';
  const usesReps =
    exerciseType === 'weight_reps' ||
    exerciseType === 'reps_only' ||
    exerciseType === 'bodyweight_reps' ||
    exerciseType === 'bodyweight_assisted_reps';
  const usesDistance =
    exerciseType === 'distance_duration' || exerciseType === 'short_distance_weight';
  const usesDuration =
    exerciseType === 'duration' ||
    exerciseType === 'weight_duration' ||
    exerciseType === 'distance_duration';

  return {
    weight_kg: usesWeight ? raw.weight_kg : null,
    reps: usesReps ? raw.reps : null,
    distance_meters: usesDistance ? raw.distance_meters : null,
    duration_seconds: usesDuration ? raw.duration_seconds : null,
  };
}

export function createSessionFromRoutine(
  routine: Routine,
  templatesById: Map<string, ExerciseTemplate>,
  historyByTemplateId: Map<string, ExerciseHistoryEntry[]>,
): ActiveWorkoutSession {
  const sortedExercises = [...routine.exercises].sort((a, b) => a.index - b.index);

  const exercises: TrackedExercise[] = sortedExercises.map((rex) => {
    const template = templatesById.get(rex.exercise_template_id);
    const historySets = historyByTemplateId.get(rex.exercise_template_id) ?? [];
    const sortedSets = [...rex.sets].sort((a, b) => a.index - b.index);

    const pinned = (rex.pinned_notes ?? [])
      .map((n) => n.content.trim())
      .filter(Boolean);
    if (pinned.length === 0 && rex.notes?.trim()) {
      pinned.push(rex.notes.trim());
    }

    const exerciseType = template?.type ?? inferExerciseTypeFromRoutineExercise(rex);

    const sets: TrackedSet[] = sortedSets.map((rs, idx) => {
      const prevEntry = historySets[idx] ?? null;
      const previous: PreviousSetReference | null = prevEntry
        ? {
            weight_kg: prevEntry.weight_kg,
            reps: prevEntry.reps,
            distance_meters: prevEntry.distance_meters,
            duration_seconds: prevEntry.duration_seconds,
            rpe: prevEntry.rpe,
            custom_metric: prevEntry.custom_metric,
            set_type: prevEntry.set_type,
          }
        : null;

      const cleaned = sanitizeSetByExerciseType(exerciseType, {
        weight_kg: rs.weight_kg ?? null,
        reps: rs.reps ?? null,
        distance_meters: rs.distance_meters ?? null,
        duration_seconds: rs.duration_seconds ?? null,
      });

      return {
        id: makeId('set'),
        type: rs.type ?? 'normal',
        weight_kg: cleaned.weight_kg,
        reps: cleaned.reps,
        rep_range: rs.rep_range ?? null,
        distance_meters: cleaned.distance_meters,
        duration_seconds: cleaned.duration_seconds,
        custom_metric: rs.custom_metric ?? null,
        rpe: null,
        completed: false,
        startedAt: null,
        endedAt: null,
        restBeforeMs: null,
        previous,
      };
    });

    return {
      id: makeId('ex'),
      exercise_template_id: rex.exercise_template_id,
      title: rex.title || template?.title || 'Exercise',
      exerciseType,
      primaryMuscleGroup: template?.primary_muscle_group,
      thumbnailUrl: template?.thumbnail_url ?? null,
      superset_id: rex.superset_id ?? null,
      rest_seconds: rex.rest_seconds ?? null,
      notes: '',
      routinePinnedNotes: pinned,
      sets,
    };
  });

  return {
    id: makeId('workout'),
    routineId: routine.id,
    routineTitle: routine.title,
    title: routine.title,
    description: '',
    isPrivate: false,
    startedAt: Date.now(),
    exercises,
    activeSetRef: null,
    lastSetEndedAt: null,
    restTimer: null,
  };
}

export function createEmptyWorkoutSession(): ActiveWorkoutSession {
  return {
    id: makeId('workout'),
    routineId: null,
    routineTitle: null,
    title: 'Freestyle Workout',
    description: '',
    isPrivate: false,
    startedAt: Date.now(),
    exercises: [],
    activeSetRef: null,
    lastSetEndedAt: null,
    restTimer: null,
  };
}

export function createTrackedExerciseFromTemplate(
  template: ExerciseTemplate,
  historySets: ExerciseHistoryEntry[] = [],
): TrackedExercise {
  const defaultSetCount = Math.max(1, Math.min(3, historySets.length || 3));
  const sets: TrackedSet[] = Array.from({ length: defaultSetCount }, (_, idx) => {
    const prev = historySets[idx] ?? null;
    return {
      id: makeId('set'),
      type: (prev?.set_type ?? 'normal') as SetType,
      weight_kg: prev?.weight_kg ?? null,
      reps: prev?.reps ?? null,
      rep_range: null,
      distance_meters: prev?.distance_meters ?? null,
      duration_seconds: prev?.duration_seconds ?? null,
      custom_metric: prev?.custom_metric ?? null,
      rpe: null,
      completed: false,
      startedAt: null,
      endedAt: null,
      restBeforeMs: null,
      previous: prev
        ? {
            weight_kg: prev.weight_kg,
            reps: prev.reps,
            distance_meters: prev.distance_meters,
            duration_seconds: prev.duration_seconds,
            rpe: prev.rpe,
            custom_metric: prev.custom_metric,
            set_type: prev.set_type,
          }
        : null,
    };
  });

  return {
    id: makeId('ex'),
    exercise_template_id: template.id,
    title: template.title,
    exerciseType: template.type,
    primaryMuscleGroup: template.primary_muscle_group,
    thumbnailUrl: template.thumbnail_url ?? null,
    superset_id: null,
    rest_seconds: 90,
    notes: '',
    routinePinnedNotes: [],
    sets,
  };
}

export function createNextSet(lastSet: TrackedSet | undefined): TrackedSet {
  return {
    id: makeId('set'),
    type: lastSet?.type === 'warmup' ? 'normal' : (lastSet?.type ?? 'normal'),
    weight_kg: lastSet?.weight_kg ?? null,
    reps: lastSet?.reps ?? null,
    rep_range: lastSet?.rep_range ?? null,
    distance_meters: lastSet?.distance_meters ?? null,
    duration_seconds: lastSet?.duration_seconds ?? null,
    custom_metric: lastSet?.custom_metric ?? null,
    rpe: null,
    completed: false,
    startedAt: null,
    endedAt: null,
    restBeforeMs: null,
    previous: null,
  };
}

/**
 * Given the exercise & set index that was just completed inside a superset,
 * returns the next uncompleted set in a paired exercise of the same superset (if any).
 */
export function findNextSupersetTarget(
  exercises: TrackedExercise[],
  currentExerciseId: string,
  completedSetIndex: number,
): { exercise: TrackedExercise; set: TrackedSet; setIndex: number } | null {
  const currentIdx = exercises.findIndex((e) => e.id === currentExerciseId);
  if (currentIdx === -1) return null;
  const current = exercises[currentIdx];
  if (current.superset_id === null) return null;

  const groupIndices: number[] = [];
  exercises.forEach((ex, i) => {
    if (ex.superset_id === current.superset_id) {
      groupIndices.push(i);
    }
  });
  if (groupIndices.length < 2) return null;

  const posInGroup = groupIndices.indexOf(currentIdx);
  // Look at subsequent exercises in this superset for the same round (or first uncompleted)
  for (let offset = 1; offset < groupIndices.length; offset++) {
    const candidateIdx = groupIndices[(posInGroup + offset) % groupIndices.length];
    const candidate = exercises[candidateIdx];
    // Prefer matching set index if not completed
    const matchingSet = candidate.sets[completedSetIndex];
    if (matchingSet && !matchingSet.completed) {
      return { exercise: candidate, set: matchingSet, setIndex: completedSetIndex };
    }
    const firstOpenIdx = candidate.sets.findIndex((s) => !s.completed);
    if (firstOpenIdx !== -1 && offset + posInGroup < groupIndices.length) {
      return {
        exercise: candidate,
        set: candidate.sets[firstOpenIdx],
        setIndex: firstOpenIdx,
      };
    }
  }

  return null;
}

export function getNextSupersetId(exercises: TrackedExercise[]): number {
  let maxId = 0;
  for (const ex of exercises) {
    if (ex.superset_id !== null && ex.superset_id > maxId) {
      maxId = ex.superset_id;
    }
  }
  return maxId + 1;
}
