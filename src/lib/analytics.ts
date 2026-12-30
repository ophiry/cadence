import type { SetType, Workout, WorkoutExercise } from '../types/hevy';
import type { CompletedWorkoutLog } from '../types/workout';

/**
 * Unified, lightweight representation of a single timed set used for client-side analytics.
 * Can come either from local IndexedDB (`CompletedWorkoutLog`) OR parsed back out of
 * Hevy cloud workout notes (`[Cadence Set Timing]`), enabling zero-database multi-device analytics.
 */
export interface AnalyticSet {
  setIndex: number;
  workingSetIndex: number | null; // 0-based index among non-warmup sets
  type: SetType;
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
  rpe: number | null;
  activeSeconds: number | null;
  restBeforeSeconds: number | null;
  /** Seconds per rep for rep-based sets (primary velocity-loss proxy without HR/VBT hardware) */
  secPerRep: number | null;
}

export interface AnalyticExercise {
  exerciseTemplateId: string;
  title: string;
  /** 0-based position in the workout/routine */
  positionIndex: number;
  /** Normalized 0..1 position within the workout (0 = first exercise, 1 = last exercise) */
  normalizedPosition: number;
  supersetId: number | null;
  sets: AnalyticSet[];
}

export interface AnalyticWorkout {
  id: string;
  hevyWorkoutId: string | null;
  source: 'local' | 'hevy_cloud';
  title: string;
  startedAt: number;
  endedAt: number;
  totalDurationSec: number;
  exercises: AnalyticExercise[];
}

export type ProgressionSignal =
  | 'increase_weight'
  | 'productive_fatigue'
  | 'high_fatigue'
  | 'insufficient_data';

export interface ExerciseSessionSummary {
  workoutId: string;
  workoutTitle: string;
  startedAt: number;
  positionIndex: number;
  totalExercisesInWorkout: number;
  normalizedPosition: number;
  supersetId: number | null;
  workingSetCount: number;
  timedWorkingSetCount: number;
  avgWeightKg: number | null;
  maxWeightKg: number | null;
  firstSetPace: number | null; // sec/rep
  lastSetPace: number | null; // sec/rep
  avgPace: number | null; // sec/rep
  /** Percentage pace slowdown from first timed working set to last (positive = slowed down) */
  slowdownPct: number | null;
  /** Percentage rep drop from first working set to last at equal/higher weight */
  repDropPct: number | null;
  avgRestSec: number | null;
  avgRpe: number | null;
  sets: AnalyticSet[];
}

export interface ExerciseAnalytics {
  exerciseTemplateId: string;
  title: string;
  sessionCount: number;
  timedSessionCount: number;
  baselinePace: number | null; // median sec/rep across first working sets
  latestSession: ExerciseSessionSummary | null;
  previousSession: ExerciseSessionSummary | null;
  sessions: ExerciseSessionSummary[]; // newest first
  avgSlowdownPct: number | null;
  avgRepDropPct: number | null;
  avgPositionIndex: number;
  minPositionIndex: number;
  maxPositionIndex: number;
  signal: ProgressionSignal;
  suggestedIncrementKg: number | null;
  reason: string;
  /** Non-null when routine placement appears to hurt output / induce heavy fatigue */
  orderingNote: string | null;
  orderingSeverity: 'none' | 'watch' | 'reorder';
}

export interface PositionBucketPoint {
  position: number; // 1-indexed exercise slot (#1, #2, ...)
  sampleCount: number;
  avgSlowdownPct: number | null;
  /** Avg % pace difference vs each exercise's personal first-set baseline */
  avgBaselineDriftPct: number | null;
  avgRestSec: number | null;
  exercises: string[];
}

export interface OrderingComparisonRow {
  exerciseTemplateId: string;
  title: string;
  avgPosition: number; // 1-indexed
  earliestPosition: number; // 1-indexed
  latestPosition: number; // 1-indexed
  earlySlowdownPct: number | null;
  lateSlowdownPct: number | null;
  earlyPace: number | null;
  latePace: number | null;
  avgSlowdownPct: number | null;
  orderingSeverity: 'none' | 'watch' | 'reorder';
  orderingNote: string | null;
}

export interface AnalyticsReport {
  workoutCount: number;
  timedWorkoutCount: number;
  timedSetCount: number;
  cloudParsedCount: number;
  localCount: number;
  avgSlowdownPct: number | null;
  avgWorkToRestRatio: number | null;
  increaseWeightCount: number;
  reorderSuggestionCount: number;
  exercises: ExerciseAnalytics[];
  positionCurve: PositionBucketPoint[];
  orderingRows: OrderingComparisonRow[];
  routinesAvailable: string[];
}

/**
 * Parses compact duration tokens emitted by `formatCompactDuration`, e.g. "37s", "1m 32s", "2m", "1h 2m 5s".
 */
export function parseCompactDurationSeconds(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let total = 0;
  let matched = false;
  const regex = /(\d+)\s*([hms])/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(trimmed)) !== null) {
    matched = true;
    const val = Number(m[1]);
    const unit = m[2].toLowerCase();
    if (unit === 'h') total += val * 3600;
    else if (unit === 'm') total += val * 60;
    else if (unit === 's') total += val;
  }
  return matched ? total : null;
}

export interface ParsedTimingLine {
  tag: string;
  activeSeconds: number | null;
  restBeforeSeconds: number | null;
}

/**
 * Extracts per-set active duration and rest duration from a `[Cadence Set Timing]` note block
 * stored in Hevy's `exercise.notes` or `exercise.pinned_notes`.
 */
export function parseCadenceExerciseNote(noteText: string | null | undefined): ParsedTimingLine[] {
  if (!noteText || !noteText.includes('[Cadence Set Timing]')) return [];
  const startIdx = noteText.indexOf('[Cadence Set Timing]');
  const block = noteText.slice(startIdx).split('\n').slice(1);
  const results: ParsedTimingLine[] = [];

  // Matches lines like:
  // "S1: 19:04:12–19:04:49 (37s) | rest 1m 32s"
  // "W: 19:02:10-19:02:38 (28s)"
  // "S2: untimed"
  const lineRegex = /^([A-Z]\d*):\s*(.+)$/;
  const durRegex = /\(([^)]+)\)/;
  const restRegex = /\|\s*rest\s+(.+)$/i;

  for (const rawLine of block) {
    const line = rawLine.trim();
    if (!line) break;
    if (line.startsWith('[')) break;
    const match = lineRegex.exec(line);
    if (!match) continue;

    const tag = match[1];
    const body = match[2];
    if (body.toLowerCase().startsWith('untimed')) {
      results.push({ tag, activeSeconds: null, restBeforeSeconds: null });
      continue;
    }

    const durMatch = durRegex.exec(body);
    const restMatch = restRegex.exec(body);
    const activeSeconds = durMatch ? parseCompactDurationSeconds(durMatch[1]) : null;
    const restBeforeSeconds = restMatch ? parseCompactDurationSeconds(restMatch[1]) : null;
    results.push({ tag, activeSeconds, restBeforeSeconds });
  }

  return results;
}

function getExerciseNoteText(ex: WorkoutExercise): string {
  const parts: string[] = [];
  if (ex.pinned_notes?.length) {
    for (const n of ex.pinned_notes) {
      if (n.content) parts.push(n.content);
    }
  }
  if (ex.notes) parts.push(ex.notes);
  return parts.join('\n');
}

export function normalizeLocalWorkout(log: CompletedWorkoutLog): AnalyticWorkout {
  const totalEx = log.exercises.length;
  const exercises: AnalyticExercise[] = log.exercises.map((ex, posIdx) => {
    let workingIdx = 0;
    const completedSets = ex.sets.filter((s) => s.completed);
    const sets: AnalyticSet[] = completedSets.map((s, sIdx) => {
      const activeSeconds =
        s.startedAt !== null && s.endedAt !== null && s.endedAt >= s.startedAt
          ? Math.round((s.endedAt - s.startedAt) / 100) / 10
          : null;
      const restBeforeSeconds =
        s.restBeforeMs !== null && s.restBeforeMs >= 0
          ? Math.round(s.restBeforeMs / 1000)
          : null;
      const secPerRep =
        activeSeconds !== null && activeSeconds > 0 && s.reps !== null && s.reps > 0
          ? Math.round((activeSeconds / s.reps) * 100) / 100
          : null;

      const wIdx = s.type === 'warmup' ? null : workingIdx++;

      return {
        setIndex: sIdx,
        workingSetIndex: wIdx,
        type: s.type,
        weightKg: s.weight_kg,
        reps: s.reps,
        durationSeconds: s.duration_seconds,
        rpe: s.rpe,
        activeSeconds,
        restBeforeSeconds,
        secPerRep,
      };
    });

    return {
      exerciseTemplateId: ex.exercise_template_id,
      title: ex.title,
      positionIndex: posIdx,
      normalizedPosition: totalEx > 1 ? posIdx / (totalEx - 1) : 0,
      supersetId: ex.superset_id,
      sets,
    };
  });

  return {
    id: log.id,
    hevyWorkoutId: log.hevyWorkoutId,
    source: 'local',
    title: log.title,
    startedAt: log.startedAt,
    endedAt: log.endedAt,
    totalDurationSec: Math.max(0, Math.round((log.endedAt - log.startedAt) / 1000)),
    exercises,
  };
}

export function normalizeHevyCloudWorkout(workout: Workout): AnalyticWorkout {
  const sortedExercises = [...workout.exercises].sort((a, b) => a.index - b.index);
  const totalEx = sortedExercises.length;
  const startedAt = new Date(workout.start_time).getTime();
  const endedAt = new Date(workout.end_time).getTime();

  const exercises: AnalyticExercise[] = sortedExercises.map((ex, posIdx) => {
    const parsedLines = parseCadenceExerciseNote(getExerciseNoteText(ex));
    const sortedSets = [...ex.sets].sort((a, b) => a.index - b.index);
    let workingIdx = 0;

    const sets: AnalyticSet[] = sortedSets.map((s, sIdx) => {
      const parsed = parsedLines[sIdx] ?? null;
      const activeSeconds = parsed?.activeSeconds ?? null;
      const restBeforeSeconds = parsed?.restBeforeSeconds ?? null;
      const secPerRep =
        activeSeconds !== null && activeSeconds > 0 && s.reps !== null && s.reps > 0
          ? Math.round((activeSeconds / s.reps) * 100) / 100
          : null;
      const wIdx = s.type === 'warmup' ? null : workingIdx++;

      return {
        setIndex: sIdx,
        workingSetIndex: wIdx,
        type: s.type,
        weightKg: s.weight_kg,
        reps: s.reps,
        durationSeconds: s.duration_seconds,
        rpe: s.rpe,
        activeSeconds,
        restBeforeSeconds,
        secPerRep,
      };
    });

    return {
      exerciseTemplateId: ex.exercise_template_id,
      title: ex.title,
      positionIndex: posIdx,
      normalizedPosition: totalEx > 1 ? posIdx / (totalEx - 1) : 0,
      supersetId: ex.superset_id,
      sets,
    };
  });

  return {
    id: `hevy_${workout.id}`,
    hevyWorkoutId: workout.id,
    source: 'hevy_cloud',
    title: workout.title,
    startedAt,
    endedAt,
    totalDurationSec: Math.max(0, Math.round((endedAt - startedAt) / 1000)),
    exercises,
  };
}

/**
 * Merges local IndexedDB workout logs with Hevy cloud workouts (deduplicating by hevyWorkoutId,
 * preferring richer local logs when both exist).
 */
export function mergeWorkoutSources(
  localLogs: CompletedWorkoutLog[],
  cloudWorkouts: Workout[],
): AnalyticWorkout[] {
  const localNormalized = localLogs.map(normalizeLocalWorkout);
  const seenHevyIds = new Set<string>();
  for (const w of localNormalized) {
    if (w.hevyWorkoutId) seenHevyIds.add(w.hevyWorkoutId);
  }

  const cloudOnly = cloudWorkouts
    .filter((w) => !seenHevyIds.has(w.id))
    .map(normalizeHevyCloudWorkout);

  return [...localNormalized, ...cloudOnly].sort((a, b) => b.startedAt - a.startedAt);
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((a, b) => a + b, 0) / values.length;
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

function summarizeExerciseSession(
  workout: AnalyticWorkout,
  ex: AnalyticExercise,
): ExerciseSessionSummary {
  const workingSets = ex.sets.filter((s) => s.type !== 'warmup');
  const timedWorkingSets = workingSets.filter((s) => s.secPerRep !== null);

  const weights = workingSets
    .map((s) => s.weightKg)
    .filter((w): w is number => w !== null && w > 0);
  const paces = timedWorkingSets
    .map((s) => s.secPerRep)
    .filter((p): p is number => p !== null);
  const rests = workingSets
    .map((s) => s.restBeforeSeconds)
    .filter((r): r is number => r !== null && r > 0);
  const rpes = workingSets
    .map((s) => s.rpe)
    .filter((r): r is number => r !== null);

  const firstTimed = timedWorkingSets[0] ?? null;
  const lastTimed =
    timedWorkingSets.length >= 2
      ? timedWorkingSets[timedWorkingSets.length - 1]
      : null;

  const firstSetPace = firstTimed?.secPerRep ?? null;
  const lastSetPace = lastTimed?.secPerRep ?? null;

  const slowdownPct =
    firstSetPace !== null && lastSetPace !== null && firstSetPace > 0
      ? round1(((lastSetPace - firstSetPace) / firstSetPace) * 100)
      : null;

  // Compute rep drop-off between first and last working set (only when weight didn't intentionally drop, e.g. dropset)
  let repDropPct: number | null = null;
  if (workingSets.length >= 2) {
    const firstW = workingSets[0];
    const lastW = workingSets[workingSets.length - 1];
    const sameOrHigherLoad =
      firstW.weightKg === null ||
      lastW.weightKg === null ||
      lastW.weightKg >= firstW.weightKg * 0.95;
    if (
      sameOrHigherLoad &&
      firstW.reps !== null &&
      firstW.reps > 0 &&
      lastW.reps !== null
    ) {
      repDropPct = round1(((firstW.reps - lastW.reps) / firstW.reps) * 100);
    }
  }

  return {
    workoutId: workout.id,
    workoutTitle: workout.title,
    startedAt: workout.startedAt,
    positionIndex: ex.positionIndex,
    totalExercisesInWorkout: workout.exercises.length,
    normalizedPosition: ex.normalizedPosition,
    supersetId: ex.supersetId,
    workingSetCount: workingSets.length,
    timedWorkingSetCount: timedWorkingSets.length,
    avgWeightKg: weights.length > 0 ? round1(mean(weights)!) : null,
    maxWeightKg: weights.length > 0 ? Math.max(...weights) : null,
    firstSetPace,
    lastSetPace,
    avgPace: paces.length > 0 ? round2(mean(paces)!) : null,
    slowdownPct,
    repDropPct,
    avgRestSec: rests.length > 0 ? Math.round(mean(rests)!) : null,
    avgRpe: rpes.length > 0 ? round1(mean(rpes)!) : null,
    sets: ex.sets,
  };
}

function suggestWeightIncrementKg(maxWeightKg: number | null): number | null {
  if (maxWeightKg === null || maxWeightKg <= 0) return null;
  if (maxWeightKg >= 60) return 2.5;
  if (maxWeightKg >= 20) return 2;
  return 1;
}

export interface AnalyticsFilter {
  routineTitle?: string | 'all';
  daysBack?: number | 'all';
}

/**
 * Pure, fast client-side analytics engine (<5ms for hundreds of workouts).
 * Computes:
 * 1. Intra-exercise pace slowdown (sec/rep) & load progression recommendations
 * 2. Routine-position fatigue & rest-creep curve
 * 3. Exercise ordering sensitivity insights
 */
export function computeAnalyticsReport(
  workouts: AnalyticWorkout[],
  filter: AnalyticsFilter = {},
): AnalyticsReport {
  const routinesAvailable = Array.from(
    new Set(workouts.map((w) => w.title).filter(Boolean)),
  ).sort();

  const cutoffMs =
    filter.daysBack && filter.daysBack !== 'all'
      ? Date.now() - filter.daysBack * 86_400_000
      : null;

  const filtered = workouts.filter((w) => {
    if (filter.routineTitle && filter.routineTitle !== 'all' && w.title !== filter.routineTitle) {
      return false;
    }
    if (cutoffMs !== null && w.startedAt < cutoffMs) {
      return false;
    }
    return true;
  });

  // Group exercise sessions by exerciseTemplateId
  const sessionsByTemplate = new Map<
    string,
    { title: string; sessions: ExerciseSessionSummary[] }
  >();

  let timedWorkoutCount = 0;
  let timedSetCount = 0;
  let totalActiveSec = 0;
  let totalRestSec = 0;
  let cloudParsedCount = 0;
  let localCount = 0;

  for (const w of filtered) {
    let workoutHasTimedSet = false;
    for (const ex of w.exercises) {
      for (const s of ex.sets) {
        if (s.activeSeconds !== null && s.activeSeconds > 0) {
          timedSetCount += 1;
          totalActiveSec += s.activeSeconds;
          workoutHasTimedSet = true;
        }
        if (s.restBeforeSeconds !== null && s.restBeforeSeconds > 0) {
          totalRestSec += s.restBeforeSeconds;
        }
      }

      const summary = summarizeExerciseSession(w, ex);
      const bucket = sessionsByTemplate.get(ex.exerciseTemplateId);
      if (bucket) {
        bucket.sessions.push(summary);
      } else {
        sessionsByTemplate.set(ex.exerciseTemplateId, {
          title: ex.title,
          sessions: [summary],
        });
      }
    }

    if (workoutHasTimedSet) {
      timedWorkoutCount += 1;
      if (w.source === 'hevy_cloud') cloudParsedCount += 1;
      else localCount += 1;
    }
  }

  // Analyze each exercise
  const exercises: ExerciseAnalytics[] = [];
  const baselineByTemplate = new Map<string, number>();

  for (const [templateId, entry] of sessionsByTemplate.entries()) {
    const sortedSessions = [...entry.sessions].sort((a, b) => b.startedAt - a.startedAt);
    const timedSessions = sortedSessions.filter((s) => s.timedWorkingSetCount >= 2);
    const firstPaces = sortedSessions
      .map((s) => s.firstSetPace)
      .filter((p): p is number => p !== null);
    const baselinePace = firstPaces.length > 0 ? round2(median(firstPaces)!) : null;
    if (baselinePace !== null) {
      baselineByTemplate.set(templateId, baselinePace);
    }

    const recentTimed = timedSessions.slice(0, 3);
    const slowdowns = recentTimed
      .map((s) => s.slowdownPct)
      .filter((v): v is number => v !== null);
    const repDrops = recentTimed
      .map((s) => s.repDropPct)
      .filter((v): v is number => v !== null);

    const avgSlowdownPct = slowdowns.length > 0 ? round1(mean(slowdowns)!) : null;
    const avgRepDropPct = repDrops.length > 0 ? round1(mean(repDrops)!) : null;

    const positions = sortedSessions.map((s) => s.positionIndex);
    const avgPositionIndex = round1(mean(positions) ?? 0);
    const minPositionIndex = Math.min(...positions);
    const maxPositionIndex = Math.max(...positions);

    const latest = timedSessions[0] ?? sortedSessions[0] ?? null;
    const previous = timedSessions[1] ?? sortedSessions[1] ?? null;

    // Classify Progression Signal based on pace slowdown + rep drop + RPE
    let signal: ProgressionSignal = 'insufficient_data';
    let suggestedIncrementKg: number | null = null;
    let reason = 'Time at least 2 working sets with reps to analyze pace slowdown.';

    if (latest && latest.slowdownPct !== null && avgSlowdownPct !== null) {
      const effectiveSlowdown = latest.slowdownPct;
      const effectiveRepDrop = latest.repDropPct ?? 0;
      const highRpe = latest.avgRpe !== null && latest.avgRpe >= 9;

      if (effectiveSlowdown < 8 && effectiveRepDrop <= 5 && !highRpe) {
        signal = 'increase_weight';
        suggestedIncrementKg = suggestWeightIncrementKg(latest.maxWeightKg);
        const paceStr =
          latest.firstSetPace !== null && latest.lastSetPace !== null
            ? `${latest.firstSetPace.toFixed(1)} → ${latest.lastSetPace.toFixed(1)} s/rep (${effectiveSlowdown >= 0 ? '+' : ''}${effectiveSlowdown}%)`
            : `${effectiveSlowdown}% slowdown`;
        reason = `Minimal slowdown across sets (${paceStr}) with steady reps — likely far from failure. Ready to increase load.`;
      } else if (effectiveSlowdown > 25 || effectiveRepDrop >= 25) {
        signal = 'high_fatigue';
        const paceStr =
          latest.firstSetPace !== null && latest.lastSetPace !== null
            ? `${latest.firstSetPace.toFixed(1)} → ${latest.lastSetPace.toFixed(1)} s/rep (+${effectiveSlowdown}%)`
            : `+${effectiveSlowdown}% slowdown`;
        reason = `Steep late-set slowdown (${paceStr}${effectiveRepDrop > 10 ? `, reps -${effectiveRepDrop}%` : ''}) — reached near/true failure. Hold weight or add rest.`;
      } else {
        signal = 'productive_fatigue';
        const paceStr =
          latest.firstSetPace !== null && latest.lastSetPace !== null
            ? `${latest.firstSetPace.toFixed(1)} → ${latest.lastSetPace.toFixed(1)} s/rep (${effectiveSlowdown >= 0 ? '+' : ''}${effectiveSlowdown}%)`
            : `${effectiveSlowdown}% slowdown`;
        reason = `Controlled set-to-set slowdown (${paceStr}) — solid proximity to failure. Maintain load until pace levels out.`;
      }
    }

    // Exercise Ordering Analysis:
    // Case 1: Performed at multiple routine slots (compare early vs late)
    // Case 2: Always placed late in routine (>50% through) with heavy fatigue (>20% slowdown)
    let orderingNote: string | null = null;
    let orderingSeverity: 'none' | 'watch' | 'reorder' = 'none';

    const positionSpread = maxPositionIndex - minPositionIndex;
    if (positionSpread >= 2 && timedSessions.length >= 2) {
      const midPos = (minPositionIndex + maxPositionIndex) / 2;
      const earlySessions = timedSessions.filter((s) => s.positionIndex <= midPos);
      const lateSessions = timedSessions.filter((s) => s.positionIndex > midPos);
      const earlySlow = mean(
        earlySessions.map((s) => s.slowdownPct).filter((v): v is number => v !== null),
      );
      const lateSlow = mean(
        lateSessions.map((s) => s.slowdownPct).filter((v): v is number => v !== null),
      );
      const earlyPace = mean(
        earlySessions.map((s) => s.avgPace).filter((v): v is number => v !== null),
      );
      const latePace = mean(
        lateSessions.map((s) => s.avgPace).filter((v): v is number => v !== null),
      );

      if (earlySlow !== null && lateSlow !== null && lateSlow - earlySlow >= 8) {
        orderingSeverity = 'reorder';
        orderingNote = `Slows +${round1(lateSlow)}% when placed at #${maxPositionIndex + 1} vs +${round1(earlySlow)}% at #${minPositionIndex + 1} — sensitive to routine order.`;
      } else if (
        earlyPace !== null &&
        latePace !== null &&
        earlyPace > 0 &&
        ((latePace - earlyPace) / earlyPace) * 100 >= 12
      ) {
        orderingSeverity = 'watch';
        const pct = round1(((latePace - earlyPace) / earlyPace) * 100);
        orderingNote = `Rep pace runs ${pct}% slower later in the workout (#${maxPositionIndex + 1} vs #${minPositionIndex + 1}).`;
      }
    } else if (
      latest &&
      latest.totalExercisesInWorkout >= 4 &&
      latest.normalizedPosition >= 0.6 &&
      avgSlowdownPct !== null &&
      avgSlowdownPct >= 22
    ) {
      orderingSeverity = 'watch';
      orderingNote = `Placed late (#${latest.positionIndex + 1}/${latest.totalExercisesInWorkout}) with +${avgSlowdownPct}% slowdown — test moving earlier if this lift is a priority.`;
    }

    exercises.push({
      exerciseTemplateId: templateId,
      title: entry.title,
      sessionCount: sortedSessions.length,
      timedSessionCount: timedSessions.length,
      baselinePace,
      latestSession: latest,
      previousSession: previous,
      sessions: sortedSessions,
      avgSlowdownPct,
      avgRepDropPct,
      avgPositionIndex,
      minPositionIndex,
      maxPositionIndex,
      signal,
      suggestedIncrementKg,
      reason,
      orderingNote,
      orderingSeverity,
    });
  }

  // Sort exercises: actionable progression signals first, then timed sessions count
  const signalRank: Record<ProgressionSignal, number> = {
    increase_weight: 0,
    high_fatigue: 1,
    productive_fatigue: 2,
    insufficient_data: 3,
  };
  exercises.sort((a, b) => {
    const rankDiff = signalRank[a.signal] - signalRank[b.signal];
    if (rankDiff !== 0) return rankDiff;
    return b.timedSessionCount - a.timedSessionCount;
  });

  // Build Routine Position Curve (Position #1, #2, #3 ... vs slowdown, baseline pace drift, and rest creep)
  const posBuckets = new Map<
    number,
    {
      slowdowns: number[];
      drifts: number[];
      rests: number[];
      exercises: Set<string>;
      sampleCount: number;
    }
  >();

  for (const ex of exercises) {
    const baseline = baselineByTemplate.get(ex.exerciseTemplateId) ?? null;
    for (const s of ex.sessions) {
      if (s.timedWorkingSetCount === 0 && s.avgRestSec === null) continue;
      const pos1 = s.positionIndex + 1;
      let bucket = posBuckets.get(pos1);
      if (!bucket) {
        bucket = {
          slowdowns: [],
          drifts: [],
          rests: [],
          exercises: new Set<string>(),
          sampleCount: 0,
        };
        posBuckets.set(pos1, bucket);
      }
      bucket.sampleCount += 1;
      bucket.exercises.add(ex.title);
      if (s.slowdownPct !== null) bucket.slowdowns.push(s.slowdownPct);
      if (s.avgPace !== null && baseline !== null && baseline > 0) {
        bucket.drifts.push(((s.avgPace - baseline) / baseline) * 100);
      }
      if (s.avgRestSec !== null) bucket.rests.push(s.avgRestSec);
    }
  }

  const positionCurve: PositionBucketPoint[] = Array.from(posBuckets.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([position, b]) => ({
      position,
      sampleCount: b.sampleCount,
      avgSlowdownPct: b.slowdowns.length > 0 ? round1(mean(b.slowdowns)!) : null,
      avgBaselineDriftPct: b.drifts.length > 0 ? round1(mean(b.drifts)!) : null,
      avgRestSec: b.rests.length > 0 ? Math.round(mean(b.rests)!) : null,
      exercises: Array.from(b.exercises),
    }));

  // Build Exercise Ordering Table
  const orderingRows: OrderingComparisonRow[] = exercises
    .filter((ex) => ex.timedSessionCount > 0)
    .map((ex) => {
      const midPos = (ex.minPositionIndex + ex.maxPositionIndex) / 2;
      const spread = ex.maxPositionIndex - ex.minPositionIndex;
      const timed = ex.sessions.filter((s) => s.timedWorkingSetCount >= 2);
      const early = spread >= 1 ? timed.filter((s) => s.positionIndex <= midPos) : [];
      const late = spread >= 1 ? timed.filter((s) => s.positionIndex > midPos) : [];

      const earlySlow = mean(
        early.map((s) => s.slowdownPct).filter((v): v is number => v !== null),
      );
      const lateSlow = mean(
        late.map((s) => s.slowdownPct).filter((v): v is number => v !== null),
      );
      const earlyPace = mean(
        early.map((s) => s.avgPace).filter((v): v is number => v !== null),
      );
      const latePace = mean(
        late.map((s) => s.avgPace).filter((v): v is number => v !== null),
      );

      return {
        exerciseTemplateId: ex.exerciseTemplateId,
        title: ex.title,
        avgPosition: round1(ex.avgPositionIndex + 1),
        earliestPosition: ex.minPositionIndex + 1,
        latestPosition: ex.maxPositionIndex + 1,
        earlySlowdownPct: earlySlow !== null ? round1(earlySlow) : null,
        lateSlowdownPct: lateSlow !== null ? round1(lateSlow) : null,
        earlyPace: earlyPace !== null ? round2(earlyPace) : null,
        latePace: latePace !== null ? round2(latePace) : null,
        avgSlowdownPct: ex.avgSlowdownPct,
        orderingSeverity: ex.orderingSeverity,
        orderingNote: ex.orderingNote,
      };
    })
    .sort((a, b) => {
      const sevRank = { reorder: 0, watch: 1, none: 2 };
      const diff = sevRank[a.orderingSeverity] - sevRank[b.orderingSeverity];
      if (diff !== 0) return diff;
      return (b.avgSlowdownPct ?? -999) - (a.avgSlowdownPct ?? -999);
    });

  const allSlowdowns = exercises
    .map((e) => e.avgSlowdownPct)
    .filter((v): v is number => v !== null);

  return {
    workoutCount: filtered.length,
    timedWorkoutCount,
    timedSetCount,
    cloudParsedCount,
    localCount,
    avgSlowdownPct: allSlowdowns.length > 0 ? round1(mean(allSlowdowns)!) : null,
    avgWorkToRestRatio:
      totalActiveSec > 0 && totalRestSec > 0
        ? round1(totalRestSec / totalActiveSec)
        : null,
    increaseWeightCount: exercises.filter((e) => e.signal === 'increase_weight').length,
    reorderSuggestionCount: exercises.filter((e) => e.orderingSeverity !== 'none').length,
    exercises,
    positionCurve,
    orderingRows,
    routinesAvailable,
  };
}
