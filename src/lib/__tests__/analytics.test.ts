import { describe, expect, it } from 'vitest';
import {
  computeAnalyticsReport,
  mergeWorkoutSources,
  parseCadenceExerciseNote,
  parseCompactDurationSeconds,
} from '../analytics';
import { DEMO_RECENT_WORKOUTS } from '../../services/demoData';

describe('Cadence analytics & Hevy timing-note parser', () => {
  it('parses compact durations and [Cadence Set Timing] blocks accurately', () => {
    expect(parseCompactDurationSeconds('37s')).toBe(37);
    expect(parseCompactDurationSeconds('1m 32s')).toBe(92);
    expect(parseCompactDurationSeconds('2m')).toBe(120);

    const note = [
      'Controlled eccentric.',
      '[Cadence Set Timing]',
      'W: 17:02:10–17:02:34 (24s)',
      'S1: 17:04:30–17:04:53 (23s) | rest 1m 56s',
      'S2: 17:07:05–17:07:36 (31s) | rest 2m 12s',
      'S3: untimed',
    ].join('\n');

    const parsed = parseCadenceExerciseNote(note);
    expect(parsed).toHaveLength(4);
    expect(parsed[0]).toEqual({ tag: 'W', activeSeconds: 24, restBeforeSeconds: null });
    expect(parsed[1]).toEqual({ tag: 'S1', activeSeconds: 23, restBeforeSeconds: 116 });
    expect(parsed[2]).toEqual({ tag: 'S2', activeSeconds: 31, restBeforeSeconds: 132 });
    expect(parsed[3]).toEqual({ tag: 'S3', activeSeconds: null, restBeforeSeconds: null });
  });

  it('detects weight-increase candidates, high fatigue, and routine-order sensitivity from cloud notes', () => {
    const merged = mergeWorkoutSources([], DEMO_RECENT_WORKOUTS);
    const report = computeAnalyticsReport(merged, { daysBack: 'all' });

    expect(report.timedWorkoutCount).toBe(3);
    expect(report.cloudParsedCount).toBe(3);
    expect(report.increaseWeightCount).toBeGreaterThanOrEqual(2);
    expect(report.positionCurve.length).toBeGreaterThanOrEqual(3);

    // Chest Supported Row has nearly flat pace (26s -> 27s -> 27s for 9 reps) => increase_weight
    const row = report.exercises.find((e) => e.exerciseTemplateId === '018CAD21');
    expect(row?.signal).toBe('increase_weight');
    expect(row?.suggestedIncrementKg).toBe(2.5);

    // Bench Press slowed +34.8% (23s -> 31s for 7 reps) => high_fatigue
    const bench = report.exercises.find((e) => e.exerciseTemplateId === '79D0BB3A');
    expect(bench?.signal).toBe('high_fatigue');

    // Incline DB Press ran at #1 (+13.3% slowdown) and at #3 (+41.4% slowdown) => reorder sensitivity
    const incline = report.exercises.find((e) => e.exerciseTemplateId === '07B38369');
    expect(incline?.orderingSeverity).toBe('reorder');
    expect(incline?.orderingNote).toContain('#3');
    expect(incline?.orderingNote).toContain('#1');
  });

  it('deduplicates local logs and Hevy cloud workouts sharing the same hevyWorkoutId', () => {
    const cloud = DEMO_RECENT_WORKOUTS.slice(0, 1);
    const fakeLocal = {
      id: 'local_1',
      hevyWorkoutId: cloud[0].id,
      syncStatus: 'synced' as const,
      syncError: null,
      syncedAt: Date.now(),
      timingSyncTarget: 'notes_and_description' as const,
      routineId: null,
      title: cloud[0].title,
      description: '',
      isPrivate: false,
      startedAt: new Date(cloud[0].start_time).getTime(),
      endedAt: new Date(cloud[0].end_time).getTime(),
      exercises: [],
      stats: {
        totalWorkoutMs: 1000,
        totalActiveMs: 0,
        totalRestMs: 0,
        untrackedMs: 1000,
        timedSetCount: 0,
        completedSetCount: 0,
        totalSetCount: 0,
        avgSetMs: null,
        avgRestMs: null,
        workToRestRatio: null,
        totalVolumeKg: 0,
        timeline: [],
      },
    };

    const merged = mergeWorkoutSources([fakeLocal], cloud);
    expect(merged).toHaveLength(1);
    expect(merged[0].source).toBe('local');
  });
});
