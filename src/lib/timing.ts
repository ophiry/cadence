import type {
  ExerciseNoteInput,
  PostWorkoutsRequestBody,
  PostWorkoutsRequestExercise,
  PostWorkoutsRequestSet,
  SetType,
} from '../types/hevy';
import type {
  ActiveWorkoutSession,
  CompletedWorkoutLog,
  TimelineSegment,
  TimingSyncTarget,
  TrackedExercise,
  TrackedSet,
  WorkoutTimingStats,
} from '../types/workout';

const DURATION_EXERCISE_TYPES = new Set(['duration', 'weight_duration', 'distance_duration']);

export function formatStopwatch(ms: number, showTenths = false): string {
  const clamped = Math.max(0, ms);
  const totalSeconds = Math.floor(clamped / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const tenths = Math.floor((clamped % 1000) / 100);

  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  if (hours > 0) {
    const hh = String(hours).padStart(2, '0');
    return showTenths ? `${hh}:${mm}:${ss}.${tenths}` : `${hh}:${mm}:${ss}`;
  }
  return showTenths ? `${mm}:${ss}.${tenths}` : `${mm}:${ss}`;
}

export function formatCompactDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.round(ms / 1000));
  if (totalSeconds < 60) return `${totalSeconds}s`;
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return seconds > 0 ? `${hours}h ${minutes}m ${seconds}s` : `${hours}h ${minutes}m`;
  }
  return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
}

export function formatClockTime(epochMs: number): string {
  const d = new Date(epochMs);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function setTypeCode(type: SetType): string {
  switch (type) {
    case 'warmup':
      return 'W';
    case 'dropset':
      return 'D';
    case 'failure':
      return 'F';
    default:
      return 'N';
  }
}

export function getSetDurationMs(set: TrackedSet, nowMs?: number): number | null {
  if (set.startedAt === null) return null;
  const end = set.endedAt ?? nowMs ?? null;
  if (end === null) return null;
  return Math.max(0, end - set.startedAt);
}

export function computeWorkoutTimingStats(
  exercises: TrackedExercise[],
  startedAt: number,
  endedAt: number,
): WorkoutTimingStats {
  const totalWorkoutMs = Math.max(0, endedAt - startedAt);
  let completedSetCount = 0;
  let totalSetCount = 0;
  let totalVolumeKg = 0;

  interface TimedEntry {
    startMs: number;
    endMs: number;
    label: string;
    exerciseId: string;
    setId: string;
  }

  const timedEntries: TimedEntry[] = [];

  for (const ex of exercises) {
    ex.sets.forEach((set, idx) => {
      totalSetCount += 1;
      if (set.completed) {
        completedSetCount += 1;
        if (set.weight_kg !== null && set.reps !== null && set.weight_kg > 0 && set.reps > 0) {
          totalVolumeKg += set.weight_kg * set.reps;
        }
      }
      if (set.startedAt !== null && set.endedAt !== null && set.endedAt >= set.startedAt) {
        timedEntries.push({
          startMs: set.startedAt,
          endMs: set.endedAt,
          label: `${ex.title} · Set ${idx + 1}`,
          exerciseId: ex.id,
          setId: set.id,
        });
      }
    });
  }

  timedEntries.sort((a, b) => a.startMs - b.startMs);

  const timeline: TimelineSegment[] = [];
  let totalActiveMs = 0;
  let totalRestMs = 0;
  let restIntervalCount = 0;

  for (let i = 0; i < timedEntries.length; i++) {
    const entry = timedEntries[i];
    const durationMs = Math.max(0, entry.endMs - entry.startMs);
    totalActiveMs += durationMs;

    if (i > 0) {
      const prev = timedEntries[i - 1];
      if (entry.startMs > prev.endMs) {
        const restMs = entry.startMs - prev.endMs;
        totalRestMs += restMs;
        restIntervalCount += 1;
        timeline.push({
          kind: 'rest',
          startMs: prev.endMs,
          endMs: entry.startMs,
          durationMs: restMs,
        });
      }
    }

    timeline.push({
      kind: 'set',
      startMs: entry.startMs,
      endMs: entry.endMs,
      durationMs,
      label: entry.label,
      exerciseId: entry.exerciseId,
      setId: entry.setId,
    });
  }

  const untrackedMs = Math.max(0, totalWorkoutMs - totalActiveMs - totalRestMs);
  const timedSetCount = timedEntries.length;
  const avgSetMs = timedSetCount > 0 ? Math.round(totalActiveMs / timedSetCount) : null;
  const avgRestMs = restIntervalCount > 0 ? Math.round(totalRestMs / restIntervalCount) : null;
  const workToRestRatio =
    totalActiveMs > 0 && totalRestMs > 0
      ? Math.round((totalRestMs / totalActiveMs) * 10) / 10
      : null;

  return {
    totalWorkoutMs,
    totalActiveMs,
    totalRestMs,
    untrackedMs,
    timedSetCount,
    completedSetCount,
    totalSetCount,
    avgSetMs,
    avgRestMs,
    workToRestRatio,
    totalVolumeKg,
    timeline,
  };
}

/**
 * Formats per-set start/stop timing for storage inside Hevy's exercise note text field.
 * Clean, readable in the Hevy app, and structured for downstream parsing.
 */
export function formatExerciseTimingNote(exercise: TrackedExercise): string | null {
  const completedSets = exercise.sets.filter((s) => s.completed);
  const timedSets = completedSets.filter((s) => s.startedAt !== null && s.endedAt !== null);
  if (timedSets.length === 0) return null;

  const lines: string[] = ['[Cadence Set Timing]'];
  let workingIndex = 0;

  for (const set of completedSets) {
    if (set.type === 'normal') workingIndex += 1;
    const tag = set.type === 'normal' ? `S${workingIndex}` : setTypeCode(set.type);
    if (set.startedAt !== null && set.endedAt !== null) {
      const dur = formatCompactDuration(set.endedAt - set.startedAt);
      const restPart =
        set.restBeforeMs !== null && set.restBeforeMs >= 1000
          ? ` | rest ${formatCompactDuration(set.restBeforeMs)}`
          : '';
      lines.push(
        `${tag}: ${formatClockTime(set.startedAt)}–${formatClockTime(set.endedAt)} (${dur})${restPart}`,
      );
    } else {
      lines.push(`${tag}: untimed`);
    }
  }

  return lines.join('\n');
}

/**
 * Formats a concise workout-level timing summary for Hevy's workout description field.
 */
export function formatWorkoutTimingSummary(
  stats: WorkoutTimingStats,
  includePerExerciseLines = false,
  exercises: TrackedExercise[] = [],
): string | null {
  if (stats.timedSetCount === 0) return null;

  const parts: string[] = [
    `Active: ${formatCompactDuration(stats.totalActiveMs)}`,
    `Rest: ${formatCompactDuration(stats.totalRestMs)}`,
  ];
  if (stats.avgSetMs !== null) {
    parts.push(`Avg Set: ${formatCompactDuration(stats.avgSetMs)}`);
  }
  if (stats.workToRestRatio !== null) {
    parts.push(`Work/Rest 1:${stats.workToRestRatio}`);
  }
  parts.push(`Timed: ${stats.timedSetCount}/${stats.completedSetCount} sets`);

  const header = `[Cadence Timing] ${parts.join(' · ')}`;

  if (!includePerExerciseLines) {
    return header;
  }

  const perExerciseBlocks: string[] = [header];
  for (const ex of exercises) {
    const completed = ex.sets.filter((s) => s.completed && s.startedAt !== null && s.endedAt !== null);
    if (completed.length === 0) continue;
    const setSegments = completed.map((s, idx) => {
      const dur = formatCompactDuration((s.endedAt ?? 0) - (s.startedAt ?? 0));
      return `#${idx + 1} ${formatClockTime(s.startedAt!)}-${formatClockTime(s.endedAt!)} (${dur})`;
    });
    perExerciseBlocks.push(`${ex.title}: ${setSegments.join(', ')}`);
  }

  return perExerciseBlocks.join('\n');
}

/**
 * Builds a strict Hevy API v1 `POST /v1/workouts` payload.
 * Only completed sets are exported (matching Hevy's behavior).
 */
export function buildPostWorkoutPayload(
  session: ActiveWorkoutSession,
  endedAt: number,
  timingTarget: TimingSyncTarget,
): { payload: PostWorkoutsRequestBody; stats: WorkoutTimingStats } {
  const stats = computeWorkoutTimingStats(session.exercises, session.startedAt, endedAt);

  const includeTimingInExerciseNotes =
    timingTarget === 'notes_and_description' || timingTarget === 'exercise_notes';
  const includeTimingInDescription =
    timingTarget === 'notes_and_description' || timingTarget === 'workout_description';

  const descriptionParts: string[] = [];
  if (session.description.trim()) {
    descriptionParts.push(session.description.trim());
  }
  if (includeTimingInDescription) {
    const summary = formatWorkoutTimingSummary(
      stats,
      timingTarget === 'workout_description',
      session.exercises,
    );
    if (summary) descriptionParts.push(summary);
  }

  const exercisesPayload: PostWorkoutsRequestExercise[] = [];

  for (const ex of session.exercises) {
    const completedSets = ex.sets.filter((s) => s.completed);
    if (completedSets.length === 0) continue;

    const usesWeight =
      ex.exerciseType === 'weight_reps' ||
      ex.exerciseType === 'bodyweight_reps' ||
      ex.exerciseType === 'bodyweight_assisted_reps' ||
      ex.exerciseType === 'weight_duration' ||
      ex.exerciseType === 'short_distance_weight';
    const usesReps =
      ex.exerciseType === 'weight_reps' ||
      ex.exerciseType === 'reps_only' ||
      ex.exerciseType === 'bodyweight_reps' ||
      ex.exerciseType === 'bodyweight_assisted_reps';
    const usesDistance =
      ex.exerciseType === 'distance_duration' ||
      ex.exerciseType === 'short_distance_weight';
    const usesDuration = DURATION_EXERCISE_TYPES.has(ex.exerciseType);

    const setsPayload: PostWorkoutsRequestSet[] = completedSets.map((s) => {
      let durationSeconds = usesDuration ? s.duration_seconds : null;
      if (
        durationSeconds === null &&
        usesDuration &&
        s.startedAt !== null &&
        s.endedAt !== null
      ) {
        durationSeconds = Math.max(1, Math.round((s.endedAt - s.startedAt) / 1000));
      }

      return {
        type: s.type,
        weight_kg: usesWeight ? s.weight_kg : null,
        reps: usesReps && s.reps !== null ? Math.round(s.reps) : null,
        distance_meters:
          usesDistance && s.distance_meters !== null
            ? Math.round(s.distance_meters)
            : null,
        duration_seconds:
          usesDuration && durationSeconds !== null
            ? Math.round(durationSeconds)
            : null,
        custom_metric: s.custom_metric,
        rpe: s.rpe,
      };
    });

    const pinnedNotes: ExerciseNoteInput[] = [];
    if (ex.notes.trim()) {
      pinnedNotes.push({ content: ex.notes.trim() });
    }
    if (includeTimingInExerciseNotes) {
      const timingNote = formatExerciseTimingNote(ex);
      if (timingNote) {
        pinnedNotes.push({ content: timingNote });
      }
    }

    const exerciseBody: PostWorkoutsRequestExercise = {
      exercise_template_id: ex.exercise_template_id,
      superset_id: ex.superset_id,
      sets: setsPayload,
    };

    if (pinnedNotes.length > 0) {
      exerciseBody.pinned_notes = pinnedNotes;
    }

    exercisesPayload.push(exerciseBody);
  }

  const payload: PostWorkoutsRequestBody = {
    workout: {
      title: session.title.trim() || 'Workout',
      description: descriptionParts.length > 0 ? descriptionParts.join('\n\n') : null,
      start_time: new Date(session.startedAt).toISOString(),
      end_time: new Date(endedAt).toISOString(),
      is_private: session.isPrivate,
      exercises: exercisesPayload,
    },
  };

  return { payload, stats };
}

export function exportWorkoutAsJson(log: CompletedWorkoutLog): string {
  return JSON.stringify(log, null, 2);
}

export function exportWorkoutAsCsv(log: CompletedWorkoutLog): string {
  const headers = [
    'workout_title',
    'workout_start_iso',
    'workout_end_iso',
    'exercise_title',
    'exercise_template_id',
    'superset_id',
    'set_index',
    'set_type',
    'completed',
    'weight_kg',
    'reps',
    'distance_meters',
    'duration_seconds',
    'rpe',
    'set_start_iso',
    'set_end_iso',
    'set_active_seconds',
    'rest_before_seconds',
  ];

  const escapeCsv = (v: string | number | boolean | null | undefined): string => {
    if (v === null || v === undefined) return '';
    const str = String(v);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows: string[] = [headers.join(',')];

  for (const ex of log.exercises) {
    ex.sets.forEach((s, idx) => {
      const activeSec =
        s.startedAt !== null && s.endedAt !== null
          ? ((s.endedAt - s.startedAt) / 1000).toFixed(2)
          : '';
      const restSec =
        s.restBeforeMs !== null ? (s.restBeforeMs / 1000).toFixed(2) : '';

      rows.push(
        [
          log.title,
          new Date(log.startedAt).toISOString(),
          new Date(log.endedAt).toISOString(),
          ex.title,
          ex.exercise_template_id,
          ex.superset_id ?? '',
          idx + 1,
          s.type,
          s.completed,
          s.weight_kg ?? '',
          s.reps ?? '',
          s.distance_meters ?? '',
          s.duration_seconds ?? '',
          s.rpe ?? '',
          s.startedAt !== null ? new Date(s.startedAt).toISOString() : '',
          s.endedAt !== null ? new Date(s.endedAt).toISOString() : '',
          activeSec,
          restSec,
        ]
          .map(escapeCsv)
          .join(','),
      );
    });
  }

  return rows.join('\n');
}
