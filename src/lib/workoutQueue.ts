import type { TrackedExercise, TrackedSet } from '../types/workout';

export interface QueueItem {
  key: string;
  exerciseId: string;
  setId: string;
  exerciseIndex: number;
  setIndex: number;
  totalSetsInExercise: number;
  exercise: TrackedExercise;
  set: TrackedSet;
}

export function queueKey(exerciseId: string, setId: string): string {
  return `${exerciseId}:${setId}`;
}

/**
 * Builds an execution-ordered queue of sets across the workout.
 * Standalone exercises run sequentially (Set 1..N).
 * Exercises sharing a non-null `superset_id` are interleaved round-by-round
 * (Ex A Set 1 -> Ex B Set 1 -> Ex A Set 2 -> Ex B Set 2 ...) in first-seen group order.
 */
export function buildWorkoutQueue(exercises: TrackedExercise[]): QueueItem[] {
  const queue: QueueItem[] = [];
  const visitedExerciseIds = new Set<string>();

  for (let i = 0; i < exercises.length; i++) {
    const ex = exercises[i];
    if (visitedExerciseIds.has(ex.id)) continue;

    if (ex.superset_id === null) {
      visitedExerciseIds.add(ex.id);
      ex.sets.forEach((set, setIndex) => {
        queue.push({
          key: queueKey(ex.id, set.id),
          exerciseId: ex.id,
          setId: set.id,
          exerciseIndex: i,
          setIndex,
          totalSetsInExercise: ex.sets.length,
          exercise: ex,
          set,
        });
      });
    } else {
      // Collect all exercises belonging to this superset_id in routine order
      const group: { exercise: TrackedExercise; exerciseIndex: number }[] = [];
      for (let j = i; j < exercises.length; j++) {
        if (exercises[j].superset_id === ex.superset_id && !visitedExerciseIds.has(exercises[j].id)) {
          visitedExerciseIds.add(exercises[j].id);
          group.push({ exercise: exercises[j], exerciseIndex: j });
        }
      }

      const maxSets = group.reduce((m, g) => Math.max(m, g.exercise.sets.length), 0);
      for (let round = 0; round < maxSets; round++) {
        for (const member of group) {
          const set = member.exercise.sets[round];
          if (!set) continue;
          queue.push({
            key: queueKey(member.exercise.id, set.id),
            exerciseId: member.exercise.id,
            setId: set.id,
            exerciseIndex: member.exerciseIndex,
            setIndex: round,
            totalSetsInExercise: member.exercise.sets.length,
            exercise: member.exercise,
            set,
          });
        }
      }
    }
  }

  return queue;
}

/**
 * Resolves the index in `queue` that should currently be focused:
 * 1. If a set is actively running, always focus that set.
 * 2. If the user explicitly navigated/skipped to an uncompleted item (`pinnedKey`), keep focus on it.
 * 3. Otherwise, focus the first uncompleted item in queue order.
 * Returns -1 when all sets in the queue are completed (or queue is empty).
 */
export function resolveCurrentQueueIndex(
  queue: QueueItem[],
  activeSetRef: { exerciseId: string; setId: string } | null,
  pinnedKey: string | null,
): number {
  if (queue.length === 0) return -1;

  if (activeSetRef) {
    const activeKey = queueKey(activeSetRef.exerciseId, activeSetRef.setId);
    const activeIdx = queue.findIndex((item) => item.key === activeKey);
    if (activeIdx !== -1) return activeIdx;
  }

  if (pinnedKey) {
    const pinnedIdx = queue.findIndex((item) => item.key === pinnedKey && !item.set.completed);
    if (pinnedIdx !== -1) return pinnedIdx;
  }

  return queue.findIndex((item) => !item.set.completed);
}

/**
 * Finds the next uncompleted item after `currentIndex` (wrapping around to earlier
 * skipped sets if nothing remains after `currentIndex`).
 */
export function findNextOpenIndex(queue: QueueItem[], currentIndex: number): number {
  if (queue.length === 0) return -1;
  const start = currentIndex < 0 ? 0 : currentIndex + 1;

  for (let i = start; i < queue.length; i++) {
    if (!queue[i].set.completed) return i;
  }
  for (let i = 0; i < Math.min(start, queue.length); i++) {
    if (i !== currentIndex && !queue[i].set.completed) return i;
  }
  return -1;
}

/**
 * Finds the previous uncompleted item before `currentIndex` (wrapping around if needed).
 */
export function findPrevOpenIndex(queue: QueueItem[], currentIndex: number): number {
  if (queue.length === 0) return -1;
  const start = currentIndex <= 0 ? queue.length - 1 : currentIndex - 1;

  for (let i = start; i >= 0; i--) {
    if (i !== currentIndex && !queue[i].set.completed) return i;
  }
  for (let i = queue.length - 1; i > start; i--) {
    if (i !== currentIndex && !queue[i].set.completed) return i;
  }
  return -1;
}

export interface ProgressSummary {
  completedSets: number;
  remainingSets: number;
  totalSets: number;
  completedExercises: number;
  totalExercises: number;
  percentComplete: number;
}

export function getProgressSummary(exercises: TrackedExercise[]): ProgressSummary {
  let completedSets = 0;
  let totalSets = 0;
  let completedExercises = 0;

  for (const ex of exercises) {
    const exTotal = ex.sets.length;
    const exDone = ex.sets.filter((s) => s.completed).length;
    totalSets += exTotal;
    completedSets += exDone;
    if (exTotal > 0 && exDone === exTotal) {
      completedExercises += 1;
    }
  }

  const remainingSets = Math.max(0, totalSets - completedSets);
  const percentComplete = totalSets > 0 ? Math.round((completedSets / totalSets) * 100) : 0;

  return {
    completedSets,
    remainingSets,
    totalSets,
    completedExercises,
    totalExercises: exercises.length,
    percentComplete,
  };
}
