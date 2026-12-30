import { describe, expect, it } from 'vitest';
import {
  buildWorkoutQueue,
  findNextOpenIndex,
  findPrevOpenIndex,
  getProgressSummary,
  resolveCurrentQueueIndex,
} from '../workoutQueue';
import { createSessionFromRoutine } from '../workoutFactory';
import { DEMO_ROUTINES } from '../../services/demoData';

describe('workoutQueue (Focus Mode superset-aware ordering)', () => {
  it('interleaves superset exercises round-by-round while keeping standalone exercises sequential', () => {
    const session = createSessionFromRoutine(DEMO_ROUTINES[0], new Map(), new Map());
    const queue = buildWorkoutQueue(session.exercises);

    // DEMO_ROUTINES[0] starts with Bench Press (4 sets, ss=1) + Chest Supported Row (4 sets, ss=1),
    // followed by Incline Bench Press (3 sets, ss=null)
    expect(queue[0].exercise.title).toBe('Bench Press (Barbell)');
    expect(queue[0].setIndex).toBe(0);
    expect(queue[1].exercise.title).toBe('Chest Supported Row (Machine)');
    expect(queue[1].setIndex).toBe(0);
    expect(queue[2].exercise.title).toBe('Bench Press (Barbell)');
    expect(queue[2].setIndex).toBe(1);
    expect(queue[3].exercise.title).toBe('Chest Supported Row (Machine)');
    expect(queue[3].setIndex).toBe(1);

    // After 8 interleaved sets of SS 1, Incline Bench Press runs sequentially
    expect(queue[8].exercise.title).toBe('Incline Bench Press (Dumbbell)');
    expect(queue[8].setIndex).toBe(0);
    expect(queue[9].exercise.title).toBe('Incline Bench Press (Dumbbell)');
    expect(queue[9].setIndex).toBe(1);
  });

  it('supports skipping, stepping back/forward, and wrapping back to skipped sets', () => {
    const session = createSessionFromRoutine(DEMO_ROUTINES[0], new Map(), new Map());
    // Mark all sets complete except index 0 and index 2 in queue
    const queue = buildWorkoutQueue(session.exercises);
    queue.forEach((item, idx) => {
      if (idx !== 0 && idx !== 2) {
        item.set.completed = true;
      }
    });

    const first = resolveCurrentQueueIndex(queue, null, null);
    expect(first).toBe(0);

    // Skip index 0 -> advances to index 2
    const afterSkip = findNextOpenIndex(queue, first);
    expect(afterSkip).toBe(2);

    // From index 2, next open wraps back to skipped index 0
    const wrappedNext = findNextOpenIndex(queue, afterSkip);
    expect(wrappedNext).toBe(0);

    // Previous from index 2 goes back to index 0
    expect(findPrevOpenIndex(queue, afterSkip)).toBe(0);

    const summary = getProgressSummary(session.exercises);
    expect(summary.remainingSets).toBe(2);
    expect(summary.completedSets).toBe(queue.length - 2);
  });

  it('returns -1 when every set in the workout is completed', () => {
    const session = createSessionFromRoutine(DEMO_ROUTINES[0], new Map(), new Map());
    session.exercises.forEach((ex) => ex.sets.forEach((s) => (s.completed = true)));
    const queue = buildWorkoutQueue(session.exercises);

    expect(resolveCurrentQueueIndex(queue, null, null)).toBe(-1);
    const summary = getProgressSummary(session.exercises);
    expect(summary.remainingSets).toBe(0);
    expect(summary.percentComplete).toBe(100);
  });
});
