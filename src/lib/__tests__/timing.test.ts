import { describe, expect, it } from 'vitest';
import {
  buildPostWorkoutPayload,
  computeWorkoutTimingStats,
  exportWorkoutAsCsv,
  formatExerciseTimingNote,
  formatStopwatch,
} from '../timing';
import { displayToKg, kgToDisplay } from '../units';
import type { ActiveWorkoutSession, CompletedWorkoutLog } from '../../types/workout';

function makeSampleSession(): ActiveWorkoutSession {
  const base = Date.UTC(2026, 11, 28, 18, 0, 0);
  return {
    id: 'w_1',
    routineId: 'r_1',
    routineTitle: 'Upper A',
    title: 'Upper A',
    description: 'Strong session',
    isPrivate: false,
    startedAt: base,
    activeSetRef: null,
    lastSetEndedAt: base + 190_000,
    restTimer: null,
    exercises: [
      {
        id: 'ex_1',
        exercise_template_id: '79D0BB3A',
        title: 'Bench Press (Barbell)',
        exerciseType: 'weight_reps',
        superset_id: 1,
        rest_seconds: 90,
        notes: 'Paused reps',
        routinePinnedNotes: [],
        sets: [
          {
            id: 's_1',
            type: 'warmup',
            weight_kg: 60,
            reps: 8,
            rep_range: null,
            distance_meters: null,
            duration_seconds: null,
            custom_metric: null,
            rpe: 6,
            completed: true,
            startedAt: base + 10_000,
            endedAt: base + 40_000, // 30s
            restBeforeMs: null,
            previous: null,
          },
          {
            id: 's_2',
            type: 'normal',
            weight_kg: 90,
            reps: 6,
            rep_range: { start: 6, end: 8 },
            distance_meters: null,
            duration_seconds: null,
            custom_metric: null,
            rpe: 8.5,
            completed: true,
            startedAt: base + 130_000, // 90s rest
            endedAt: base + 170_000, // 40s
            restBeforeMs: 90_000,
            previous: null,
          },
          {
            id: 's_3',
            type: 'normal',
            weight_kg: 90,
            reps: 6,
            rep_range: null,
            distance_meters: null,
            duration_seconds: null,
            custom_metric: null,
            rpe: null,
            completed: false, // uncompleted sets must be excluded from Hevy POST
            startedAt: null,
            endedAt: null,
            restBeforeMs: null,
            previous: null,
          },
        ],
      },
      {
        id: 'ex_2',
        exercise_template_id: 'C6C9B8A0',
        title: 'Plank',
        exerciseType: 'duration',
        superset_id: null,
        rest_seconds: 60,
        notes: '',
        routinePinnedNotes: [],
        sets: [
          {
            id: 's_4',
            type: 'normal',
            weight_kg: null,
            reps: null,
            rep_range: null,
            distance_meters: null,
            duration_seconds: null, // auto-filled from start/stop timing
            custom_metric: null,
            rpe: null,
            completed: true,
            startedAt: base + 200_000, // 30s rest
            endedAt: base + 260_000, // 60s hold
            restBeforeMs: 30_000,
            previous: null,
          },
        ],
      },
    ],
  };
}

describe('timing & Hevy payload builder', () => {
  it('formats stopwatches cleanly with and without tenths', () => {
    expect(formatStopwatch(0)).toBe('00:00');
    expect(formatStopwatch(65_400)).toBe('01:05');
    expect(formatStopwatch(65_400, true)).toBe('01:05.4');
    expect(formatStopwatch(3_661_200)).toBe('01:01:01');
  });

  it('computes active set time, measured rest, volume, and timeline segments', () => {
    const session = makeSampleSession();
    const endedAt = session.startedAt + 300_000;
    const stats = computeWorkoutTimingStats(session.exercises, session.startedAt, endedAt);

    expect(stats.totalWorkoutMs).toBe(300_000);
    expect(stats.totalActiveMs).toBe(130_000); // 30s + 40s + 60s
    expect(stats.totalRestMs).toBe(120_000); // 90s + 30s
    expect(stats.completedSetCount).toBe(3);
    expect(stats.timedSetCount).toBe(3);
    expect(stats.totalSetCount).toBe(4);
    expect(stats.totalVolumeKg).toBe(60 * 8 + 90 * 6);
    expect(stats.timeline.map((s) => s.kind)).toEqual(['set', 'rest', 'set', 'rest', 'set']);
  });

  it('writes per-set start/stop timing into Hevy text fields and excludes incomplete sets', () => {
    const session = makeSampleSession();
    const endedAt = session.startedAt + 300_000;
    const { payload } = buildPostWorkoutPayload(session, endedAt, 'notes_and_description');

    expect(payload.workout.title).toBe('Upper A');
    expect(payload.workout.description).toContain('Strong session');
    expect(payload.workout.description).toContain('[Cadence Timing]');
    expect(payload.workout.exercises).toHaveLength(2);

    // Bench press: 2 completed sets, superset_id preserved, pinned_notes contains user note + timing note
    const bench = payload.workout.exercises[0];
    expect(bench.superset_id).toBe(1);
    expect(bench.sets).toHaveLength(2);
    expect(bench.pinned_notes).toHaveLength(2);
    expect(bench.pinned_notes?.[0].content).toBe('Paused reps');
    expect(bench.pinned_notes?.[1].content).toContain('[Cadence Set Timing]');
    expect(bench.pinned_notes?.[1].content).toContain('(30s)');
    expect(bench.pinned_notes?.[1].content).toContain('(40s)');

    // Plank: duration_seconds automatically populated from 60s timed hold
    const plank = payload.workout.exercises[1];
    expect(plank.sets[0].duration_seconds).toBe(60);
  });

  it('formats exercise timing note cleanly and exports valid CSV', () => {
    const session = makeSampleSession();
    const note = formatExerciseTimingNote(session.exercises[0]);
    expect(note).toContain('[Cadence Set Timing]');
    expect(note).toContain('W:');
    expect(note).toContain('S1:');
    expect(note).toContain('rest 1m 30s');

    const stats = computeWorkoutTimingStats(
      session.exercises,
      session.startedAt,
      session.startedAt + 300_000,
    );
    const log: CompletedWorkoutLog = {
      id: 'log_1',
      hevyWorkoutId: 'hw_1',
      syncStatus: 'synced',
      syncError: null,
      syncedAt: Date.now(),
      timingSyncTarget: 'notes_and_description',
      routineId: session.routineId,
      title: session.title,
      description: session.description,
      isPrivate: false,
      startedAt: session.startedAt,
      endedAt: session.startedAt + 300_000,
      exercises: session.exercises,
      stats,
    };

    const csv = exportWorkoutAsCsv(log);
    const lines = csv.split('\n');
    expect(lines[0]).toContain('set_start_iso,set_end_iso,set_active_seconds');
    expect(lines).toHaveLength(5); // header + 4 sets
  });

  it('converts weight units cleanly between kg and lbs', () => {
    expect(kgToDisplay(100, 'kg')).toBe(100);
    expect(kgToDisplay(100, 'lbs')).toBe(220.5);
    expect(displayToKg(220.4623, 'lbs')).toBeCloseTo(100, 2);
  });
});
