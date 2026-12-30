import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FastForward,
  Focus,
  LayoutList,
  Minus,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Square,
  Timer,
  Trash2,
} from 'lucide-react';
import type {
  DistanceUnit,
  RpeValue,
  SetType,
  WeightUnit,
} from '../types/hevy';
import { RPE_VALUES } from '../types/hevy';
import type {
  ActiveWorkoutSession,
  AppPreferences,
  TrackedExercise,
  TrackedSet,
  TrackerViewMode,
  WorkoutTimingStats,
} from '../types/workout';
import {
  formatClockTime,
  formatCompactDuration,
  formatStopwatch,
  setTypeCode,
} from '../lib/timing';
import {
  displayToKg,
  displayToMeters,
  distanceUnitShort,
  formatVolume,
  kgToDisplay,
  metersToDisplay,
  parseNullableNumber,
} from '../lib/units';
import { buildSupersetMap } from '../lib/workoutFactory';
import {
  buildWorkoutQueue,
  findNextOpenIndex,
  findPrevOpenIndex,
  getProgressSummary,
  resolveCurrentQueueIndex,
} from '../lib/workoutQueue';

interface FocusWorkoutViewProps {
  session: ActiveWorkoutSession;
  now: number;
  liveStats: WorkoutTimingStats;
  weightUnit: WeightUnit;
  distanceUnit: DistanceUnit;
  prefs: AppPreferences;
  onChangeViewMode: (mode: TrackerViewMode) => void;
  onBackToRoutines: () => void;
  onStartSet: (exerciseId: string, setId: string) => void;
  onStopActiveSet: () => void;
  onCancelActiveSet: () => void;
  onQuickComplete: (exercise: TrackedExercise, set: TrackedSet) => void;
  onUpdateSetField: (
    exerciseId: string,
    setId: string,
    patch: Partial<TrackedSet>,
  ) => void;
  onAdjustRestTimer: (deltaSeconds: number) => void;
  onDismissRestTimer: () => void;
  onRequestFinish: () => void;
  onRequestDiscard: () => void;
  onRequestAddExercise: () => void;
}

const SET_TYPE_BADGE: Record<SetType, { label: string; cls: string }> = {
  normal: {
    label: 'Working',
    cls: 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-strong)]',
  },
  warmup: {
    label: 'Warmup',
    cls: 'bg-amber-500/15 text-amber-400 border-amber-500/35',
  },
  dropset: {
    label: 'Dropset',
    cls: 'bg-violet-500/15 text-violet-400 border-violet-500/35',
  },
  failure: {
    label: 'Failure',
    cls: 'bg-red-500/15 text-red-400 border-red-500/35',
  },
};

function formatSetBrief(
  ex: TrackedExercise,
  set: TrackedSet,
  weightUnit: WeightUnit,
  distanceUnit: DistanceUnit,
): string {
  const parts: string[] = [];
  if (
    (ex.exerciseType === 'weight_reps' ||
      ex.exerciseType === 'bodyweight_reps' ||
      ex.exerciseType === 'bodyweight_assisted_reps' ||
      ex.exerciseType === 'weight_duration' ||
      ex.exerciseType === 'short_distance_weight') &&
    set.weight_kg !== null &&
    set.weight_kg > 0
  ) {
    parts.push(`${kgToDisplay(set.weight_kg, weightUnit)} ${weightUnit}`);
  }
  if (set.reps !== null) {
    parts.push(`${set.reps} reps`);
  } else if (set.rep_range && (set.rep_range.start || set.rep_range.end)) {
    parts.push(`${set.rep_range.start ?? ''}–${set.rep_range.end ?? ''} reps`);
  }
  if (set.distance_meters !== null && set.distance_meters > 0) {
    parts.push(
      `${metersToDisplay(set.distance_meters, distanceUnit)} ${distanceUnitShort(distanceUnit)}`,
    );
  }
  if (set.duration_seconds !== null && set.duration_seconds > 0) {
    parts.push(formatCompactDuration(set.duration_seconds * 1000));
  }
  return parts.length > 0 ? parts.join(' × ') : 'Open target';
}

export function FocusWorkoutView({
  session,
  now,
  liveStats,
  weightUnit,
  distanceUnit,
  prefs,
  onChangeViewMode,
  onBackToRoutines,
  onStartSet,
  onStopActiveSet,
  onCancelActiveSet,
  onQuickComplete,
  onUpdateSetField,
  onAdjustRestTimer,
  onDismissRestTimer,
  onRequestFinish,
  onRequestDiscard,
  onRequestAddExercise,
}: FocusWorkoutViewProps) {
  // Tracks which uncompleted queue item the user stepped/skipped to
  const [pinnedKey, setPinnedKey] = useState<string | null>(null);

  const queue = useMemo(
    () => buildWorkoutQueue(session.exercises),
    [session.exercises],
  );
  const supersetMap = useMemo(
    () => buildSupersetMap(session.exercises),
    [session.exercises],
  );
  const progress = useMemo(
    () => getProgressSummary(session.exercises),
    [session.exercises],
  );

  const currentIdx = useMemo(
    () => resolveCurrentQueueIndex(queue, session.activeSetRef, pinnedKey),
    [queue, session.activeSetRef, pinnedKey],
  );

  const currentItem = currentIdx >= 0 ? queue[currentIdx] : null;
  const nextIdx = useMemo(
    () => (currentIdx >= 0 ? findNextOpenIndex(queue, currentIdx) : -1),
    [queue, currentIdx],
  );
  const nextItem = nextIdx >= 0 ? queue[nextIdx] : null;

  const prevIdx = useMemo(
    () => (currentIdx >= 0 ? findPrevOpenIndex(queue, currentIdx) : -1),
    [queue, currentIdx],
  );

  const isRunning = Boolean(
    session.activeSetRef &&
      currentItem &&
      session.activeSetRef.exerciseId === currentItem.exerciseId &&
      session.activeSetRef.setId === currentItem.setId,
  );
  const isResting = !isRunning && Boolean(session.restTimer) && Boolean(currentItem);
  const isWorkoutDone = !isRunning && currentItem === null && queue.length > 0;
  const isEmptyWorkout = queue.length === 0;

  const restRemainingMs = session.restTimer
    ? session.restTimer.targetEndAt - now
    : null;
  const restDone = restRemainingMs !== null && restRemainingMs <= 0;
  const restProgressPct =
    session.restTimer && session.restTimer.durationSeconds > 0
      ? Math.max(
          0,
          Math.min(
            100,
            ((session.restTimer.targetEndAt - now) /
              (session.restTimer.durationSeconds * 1000)) *
              100,
          ),
        )
      : 0;

  const activeElapsedMs =
    isRunning && currentItem?.set.startedAt != null
      ? Math.max(0, now - currentItem.set.startedAt)
      : 0;

  const handleSkipCurrent = () => {
    if (nextIdx >= 0) {
      setPinnedKey(queue[nextIdx].key);
    }
  };

  const handlePrevSet = () => {
    if (prevIdx >= 0) {
      setPinnedKey(queue[prevIdx].key);
    }
  };

  const handleNextSet = () => {
    if (nextIdx >= 0) {
      setPinnedKey(queue[nextIdx].key);
    }
  };

  const weightStep = weightUnit === 'kg' ? 2.5 : 5;

  const stepWeight = (deltaDisplay: number) => {
    if (!currentItem) return;
    const currDisplay = kgToDisplay(currentItem.set.weight_kg, weightUnit) ?? 0;
    const nextDisplay = Math.max(0, Math.round((currDisplay + deltaDisplay) * 10) / 10);
    onUpdateSetField(currentItem.exerciseId, currentItem.setId, {
      weight_kg: displayToKg(nextDisplay, weightUnit),
    });
  };

  const stepReps = (delta: number) => {
    if (!currentItem) return;
    const curr =
      currentItem.set.reps ?? currentItem.set.rep_range?.start ?? 0;
    onUpdateSetField(currentItem.exerciseId, currentItem.setId, {
      reps: Math.max(0, curr + delta),
    });
  };

  const stepDuration = (deltaSec: number) => {
    if (!currentItem) return;
    const curr = currentItem.set.duration_seconds ?? 0;
    onUpdateSetField(currentItem.exerciseId, currentItem.setId, {
      duration_seconds: Math.max(0, curr + deltaSec),
    });
  };

  const currentType = currentItem?.exercise.exerciseType ?? 'weight_reps';
  const showWeight =
    currentType === 'weight_reps' ||
    currentType === 'bodyweight_reps' ||
    currentType === 'bodyweight_assisted_reps' ||
    currentType === 'weight_duration' ||
    currentType === 'short_distance_weight';
  const showReps =
    currentType === 'weight_reps' ||
    currentType === 'reps_only' ||
    currentType === 'bodyweight_reps' ||
    currentType === 'bodyweight_assisted_reps';
  const showDuration =
    currentType === 'duration' ||
    currentType === 'weight_duration' ||
    currentType === 'distance_duration';
  const showDistance =
    currentType === 'distance_duration' ||
    currentType === 'short_distance_weight';

  const currentSS =
    currentItem && currentItem.exercise.superset_id !== null
      ? supersetMap.get(currentItem.exercise.superset_id)
      : null;

  return (
    <div className="h-dvh overflow-hidden flex flex-col justify-between max-w-xl mx-auto px-4 pt-safe pb-safe">
      {/* 1. Compact Top HUD Bar */}
      <header className="shrink-0 pt-2 pb-2 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={onBackToRoutines}
              aria-label="Back to routines"
              className="h-8 w-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer shrink-0"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {/* Instant Focus / Plan Mode Switcher */}
            <div
              role="tablist"
              aria-label="Workout view mode"
              className="inline-flex rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0.5 shrink-0"
            >
              <button
                type="button"
                role="tab"
                aria-selected={true}
                onClick={() => onChangeViewMode('focus')}
                className="h-7 px-2.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 bg-[var(--accent-primary)] text-white cursor-pointer"
              >
                <Focus className="w-3.5 h-3.5" />
                <span>Focus</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={false}
                onClick={() => onChangeViewMode('plan')}
                className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <LayoutList className="w-3.5 h-3.5" />
                <span>Plan</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="hidden xs:inline-flex items-center gap-1 text-xs font-mono-tabular text-[var(--text-secondary)] mr-1">
              <Clock className="w-3 h-3 text-[var(--text-muted)]" />
              {formatStopwatch(Math.max(0, now - session.startedAt))}
            </span>
            <button
              type="button"
              onClick={onRequestDiscard}
              aria-label="Discard workout"
              className="h-8 w-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-red-500/10 hover:border-red-500/40 text-[var(--text-muted)] hover:text-red-400 flex items-center justify-center cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onRequestFinish}
              className="h-8 px-3 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs font-semibold cursor-pointer"
            >
              Finish
            </button>
          </div>
        </div>

        {/* Done / Remaining Progress Summary Strip */}
        <div className="space-y-1.5">
          {/* Segmented Progress Bar */}
          <div className="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden flex gap-0.5">
            {queue.length > 0 ? (
              queue.map((item, idx) => {
                const active = idx === currentIdx;
                return (
                  <div
                    key={item.key}
                    className={`flex-1 h-full rounded-full transition-colors ${
                      item.set.completed
                        ? 'bg-emerald-500'
                        : active && isRunning
                          ? 'bg-emerald-400 animate-live-dot'
                          : active
                            ? 'bg-blue-500'
                            : 'bg-[var(--border-strong)]/60'
                    }`}
                  />
                );
              })
            ) : (
              <div className="flex-1 h-full bg-[var(--border-subtle)]" />
            )}
          </div>

          <div className="flex items-center justify-between text-[11px] font-mono-tabular text-[var(--text-muted)]">
            <div className="flex items-center gap-2">
              <span className="text-emerald-400 font-semibold">
                {progress.completedSets} done
              </span>
              <span>·</span>
              <span className="text-[var(--text-secondary)]">
                {progress.remainingSets} left
              </span>
              <span className="hidden sm:inline">
                · {progress.completedExercises}/{progress.totalExercises} ex
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[var(--text-secondary)]">
                {formatStopwatch(Math.max(0, now - session.startedAt))}
              </span>
              <span>·</span>
              <span className="text-emerald-400">
                W {formatStopwatch(liveStats.totalActiveMs)}
              </span>
              <span className="text-amber-400">
                R {formatStopwatch(liveStats.totalRestMs)}
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* 2. Center Watch-Style Hero Stage (Fits viewport, zero scroll) */}
      <section className="flex-1 min-h-0 flex flex-col justify-center py-2">
        {isEmptyWorkout ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 text-center space-y-3">
            <div className="text-base font-semibold text-[var(--text-primary)]">
              Empty Workout
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Add an exercise to begin guided set-by-set tracking.
            </p>
            <button
              type="button"
              onClick={onRequestAddExercise}
              className="h-10 px-4 rounded-xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Exercise
            </button>
          </div>
        ) : isWorkoutDone ? (
          /* STATE D: ALL SETS COMPLETE */
          <div className="rounded-2xl border border-emerald-500/35 bg-[var(--bg-surface)] p-6 text-center space-y-5">
            <div className="w-12 h-12 rounded-full bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-6 h-6 text-emerald-400" />
            </div>
            <div className="space-y-1">
              <div className="text-[11px] font-mono-tabular uppercase tracking-widest text-emerald-400 font-semibold">
                All Sets Complete
              </div>
              <h2 className="text-xl font-semibold text-[var(--text-primary)]">
                {session.title}
              </h2>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-2.5 px-2">
                <div className="text-[10px] uppercase text-[var(--text-muted)]">Active</div>
                <div className="text-sm font-mono-tabular font-semibold text-emerald-400 mt-0.5">
                  {formatCompactDuration(liveStats.totalActiveMs)}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-2.5 px-2">
                <div className="text-[10px] uppercase text-[var(--text-muted)]">Rest</div>
                <div className="text-sm font-mono-tabular font-semibold text-amber-400 mt-0.5">
                  {formatCompactDuration(liveStats.totalRestMs)}
                </div>
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] py-2.5 px-2">
                <div className="text-[10px] uppercase text-[var(--text-muted)]">Volume</div>
                <div className="text-sm font-mono-tabular font-semibold text-[var(--text-primary)] mt-0.5 truncate">
                  {formatVolume(liveStats.totalVolumeKg, weightUnit)}
                </div>
              </div>
            </div>
          </div>
        ) : isRunning && currentItem ? (
          /* STATE B: LIVE ACTIVE SET CHRONOMETER */
          <div className="rounded-2xl border-2 border-emerald-500/55 bg-[var(--bg-surface)] px-5 py-6 flex flex-col items-center text-center justify-center space-y-4">
            <div className="flex items-center gap-2 flex-wrap justify-center">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-[11px] font-mono-tabular font-semibold text-emerald-400">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-live-dot" />
                LIVE · SET {currentItem.setIndex + 1}/{currentItem.totalSetsInExercise}
              </span>
              {currentSS && (
                <span
                  className={`text-[10px] font-mono-tabular font-semibold px-2 py-0.5 rounded-full border ${currentSS.badgeClass}`}
                >
                  {currentSS.label}
                </span>
              )}
              {currentItem.set.type !== 'normal' && (
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${SET_TYPE_BADGE[currentItem.set.type].cls}`}
                >
                  {SET_TYPE_BADGE[currentItem.set.type].label}
                </span>
              )}
            </div>

            <div className="space-y-1 max-w-full">
              <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text-primary)] line-clamp-2">
                {currentItem.exercise.title}
              </h2>
              <div className="text-sm font-mono-tabular text-[var(--text-secondary)]">
                {formatSetBrief(
                  currentItem.exercise,
                  currentItem.set,
                  weightUnit,
                  distanceUnit,
                )}
              </div>
            </div>

            {/* Huge Arm's-Length Stopwatch */}
            <div className="py-2">
              <div className="text-6xl sm:text-7xl font-mono-tabular font-bold tracking-tight text-emerald-400 leading-none">
                {formatStopwatch(activeElapsedMs, true)}
              </div>
              {currentItem.set.startedAt && (
                <div className="text-[11px] font-mono-tabular text-[var(--text-muted)] mt-2">
                  Started at {formatClockTime(currentItem.set.startedAt)}
                </div>
              )}
            </div>
          </div>
        ) : isResting && currentItem && session.restTimer && restRemainingMs !== null ? (
          /* STATE C: RESTING COUNTDOWN HUD */
          <div
            className={`rounded-2xl border-2 bg-[var(--bg-surface)] px-5 py-5 flex flex-col items-center text-center justify-center space-y-4 ${
              restDone ? 'border-emerald-500/55' : 'border-amber-500/45'
            }`}
          >
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-mono-tabular font-semibold uppercase tracking-wider bg-[var(--bg-canvas)] border-[var(--border-strong)]">
              <Timer
                className={`w-3.5 h-3.5 ${restDone ? 'text-emerald-400' : 'text-amber-400'}`}
              />
              <span className={restDone ? 'text-emerald-400' : 'text-amber-400'}>
                {restDone ? 'Rest Complete' : 'Resting'}
              </span>
            </div>

            <div className="py-1 w-full">
              <div
                className={`text-6xl sm:text-7xl font-mono-tabular font-bold tracking-tight leading-none ${
                  restDone ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {restDone ? '00:00' : formatStopwatch(restRemainingMs)}
              </div>
              <div className="mt-3 h-1.5 w-full max-w-xs mx-auto rounded-full bg-[var(--bg-canvas)] overflow-hidden">
                <div
                  className={`h-full transition-all duration-200 ${
                    restDone ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                  style={{ width: `${restProgressPct}%` }}
                />
              </div>
            </div>

            {/* Rest Adjust Pills */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onAdjustRestTimer(-15)}
                className="h-9 px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-xs font-mono-tabular font-medium text-[var(--text-primary)] cursor-pointer"
              >
                -15s
              </button>
              <button
                type="button"
                onClick={() => onAdjustRestTimer(15)}
                className="h-9 px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-xs font-mono-tabular font-medium text-[var(--text-primary)] cursor-pointer"
              >
                +15s
              </button>
              <button
                type="button"
                onClick={onDismissRestTimer}
                className="h-9 px-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Skip Rest
              </button>
            </div>

            {/* Up Next Inside Rest Card */}
            <div className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-left flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-blue-400 font-semibold">
                  Up Next · Set {currentItem.setIndex + 1}/{currentItem.totalSetsInExercise}
                  {currentSS ? ` · ${currentSS.label}` : ''}
                </div>
                <div className="text-sm font-semibold text-[var(--text-primary)] truncate mt-0.5">
                  {currentItem.exercise.title}
                </div>
                <div className="text-xs font-mono-tabular text-[var(--text-muted)]">
                  {formatSetBrief(
                    currentItem.exercise,
                    currentItem.set,
                    weightUnit,
                    distanceUnit,
                  )}
                </div>
              </div>
              {currentItem.exercise.thumbnailUrl && (
                <img
                  src={currentItem.exercise.thumbnailUrl}
                  alt=""
                  className="w-10 h-10 rounded-lg bg-white object-cover shrink-0 border border-[var(--border-subtle)]"
                />
              )}
            </div>
          </div>
        ) : currentItem ? (
          /* STATE A: READY FOR CURRENT SET */
          <div className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
            {/* Eyebrow & Badges */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-mono-tabular font-semibold uppercase tracking-wider text-blue-400">
                  Set {currentItem.setIndex + 1} of {currentItem.totalSetsInExercise}
                </span>
                {currentSS && (
                  <span
                    className={`text-[10px] font-mono-tabular font-semibold px-1.5 py-0.5 rounded border ${currentSS.badgeClass}`}
                  >
                    {currentSS.label}
                  </span>
                )}
                <span
                  className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${SET_TYPE_BADGE[currentItem.set.type].cls}`}
                >
                  {SET_TYPE_BADGE[currentItem.set.type].label}
                </span>
              </div>

              {currentItem.set.previous && (
                <button
                  type="button"
                  onClick={() => {
                    const p = currentItem.set.previous;
                    if (!p) return;
                    onUpdateSetField(currentItem.exerciseId, currentItem.setId, {
                      weight_kg: p.weight_kg,
                      reps: p.reps,
                      distance_meters: p.distance_meters,
                      duration_seconds: p.duration_seconds,
                    });
                  }}
                  title="Tap to fill previous session values"
                  className="text-[11px] font-mono-tabular text-[var(--text-muted)] hover:text-[var(--text-primary)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-md px-2 py-0.5 cursor-pointer shrink-0"
                >
                  Prev:{' '}
                  {currentItem.set.previous.weight_kg !== null &&
                  currentItem.set.previous.reps !== null
                    ? `${kgToDisplay(currentItem.set.previous.weight_kg, weightUnit)}×${currentItem.set.previous.reps}`
                    : currentItem.set.previous.duration_seconds !== null
                      ? `${currentItem.set.previous.duration_seconds}s`
                      : currentItem.set.previous.reps !== null
                        ? `${currentItem.set.previous.reps}r`
                        : '—'}
                </button>
              )}
            </div>

            {/* Exercise Title & Optional Thumbnail */}
            <div className="flex items-center gap-3">
              {currentItem.exercise.thumbnailUrl && (
                <img
                  src={currentItem.exercise.thumbnailUrl}
                  alt=""
                  className="w-12 h-12 rounded-xl bg-white object-cover shrink-0 border border-[var(--border-subtle)]"
                />
              )}
              <div className="min-w-0">
                <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text-primary)] leading-tight line-clamp-2">
                  {currentItem.exercise.title}
                </h2>
                {currentItem.exercise.routinePinnedNotes[0] && (
                  <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                    {currentItem.exercise.routinePinnedNotes[0]}
                  </p>
                )}
              </div>
            </div>

            {/* Compact Tactile Quick-Adjust Controls */}
            <div className="grid grid-cols-2 gap-2.5">
              {showWeight && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 space-y-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] text-center">
                    Weight ({weightUnit})
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => stepWeight(-weightStep)}
                      aria-label="Decrease weight"
                      className="w-9 h-9 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] flex items-center justify-center text-[var(--text-primary)] cursor-pointer shrink-0"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      value={kgToDisplay(currentItem.set.weight_kg, weightUnit) ?? ''}
                      placeholder="0"
                      onChange={(e) => {
                        const parsed = parseNullableNumber(e.target.value);
                        onUpdateSetField(currentItem.exerciseId, currentItem.setId, {
                          weight_kg: displayToKg(parsed, weightUnit),
                        });
                      }}
                      aria-label="Current set weight"
                      className="w-full min-w-0 bg-transparent text-center text-lg font-mono-tabular font-semibold text-[var(--text-primary)] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => stepWeight(weightStep)}
                      aria-label="Increase weight"
                      className="w-9 h-9 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] flex items-center justify-center text-[var(--text-primary)] cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {showReps && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 space-y-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] text-center">
                    Reps
                    {currentItem.set.rep_range &&
                    (currentItem.set.rep_range.start || currentItem.set.rep_range.end)
                      ? ` (${currentItem.set.rep_range.start ?? ''}–${currentItem.set.rep_range.end ?? ''})`
                      : ''}
                  </div>
                  <div className="flex items-center justify-between gap-1">
                    <button
                      type="button"
                      onClick={() => stepReps(-1)}
                      aria-label="Decrease reps"
                      className="w-9 h-9 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] flex items-center justify-center text-[var(--text-primary)] cursor-pointer shrink-0"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      inputMode="numeric"
                      value={currentItem.set.reps ?? ''}
                      placeholder={
                        currentItem.set.rep_range?.start
                          ? String(currentItem.set.rep_range.start)
                          : '0'
                      }
                      onChange={(e) => {
                        const parsed = parseNullableNumber(e.target.value);
                        onUpdateSetField(currentItem.exerciseId, currentItem.setId, {
                          reps: parsed !== null ? Math.round(parsed) : null,
                        });
                      }}
                      aria-label="Current set reps"
                      className="w-full min-w-0 bg-transparent text-center text-lg font-mono-tabular font-semibold text-[var(--text-primary)] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => stepReps(1)}
                      aria-label="Increase reps"
                      className="w-9 h-9 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] flex items-center justify-center text-[var(--text-primary)] cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {showDistance && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 space-y-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] text-center">
                    Distance ({distanceUnitShort(distanceUnit)})
                  </div>
                  <input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    value={
                      metersToDisplay(currentItem.set.distance_meters, distanceUnit) ?? ''
                    }
                    placeholder="0.0"
                    onChange={(e) => {
                      const parsed = parseNullableNumber(e.target.value);
                      onUpdateSetField(currentItem.exerciseId, currentItem.setId, {
                        distance_meters: displayToMeters(parsed, distanceUnit),
                      });
                    }}
                    aria-label="Current set distance"
                    className="w-full h-9 bg-transparent text-center text-lg font-mono-tabular font-semibold text-[var(--text-primary)] focus:outline-none"
                  />
                </div>
              )}

              {showDuration && (
                <div
                  className={`rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 space-y-1.5 ${
                    !showWeight && !showDistance ? 'col-span-2' : ''
                  }`}
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] text-center">
                    Target Duration (sec — auto-logged on Stop)
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => stepDuration(-5)}
                      aria-label="Decrease target seconds"
                      className="w-9 h-9 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] flex items-center justify-center text-[var(--text-primary)] cursor-pointer shrink-0"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      inputMode="numeric"
                      value={currentItem.set.duration_seconds ?? ''}
                      placeholder="60"
                      onChange={(e) => {
                        const parsed = parseNullableNumber(e.target.value);
                        onUpdateSetField(currentItem.exerciseId, currentItem.setId, {
                          duration_seconds:
                            parsed !== null ? Math.round(parsed) : null,
                        });
                      }}
                      aria-label="Current set target duration"
                      className="w-full min-w-0 bg-transparent text-center text-lg font-mono-tabular font-semibold text-[var(--text-primary)] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => stepDuration(5)}
                      aria-label="Increase target seconds"
                      className="w-9 h-9 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] flex items-center justify-center text-[var(--text-primary)] cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Optional Compact RPE Strip */}
            {prefs.showRpe && (
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="text-[11px] font-medium text-[var(--text-muted)] shrink-0">
                  RPE
                </span>
                <div className="flex items-center gap-1 overflow-x-auto">
                  {RPE_VALUES.map((r) => {
                    const selected = currentItem.set.rpe === r;
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() =>
                          onUpdateSetField(currentItem.exerciseId, currentItem.setId, {
                            rpe: selected ? null : (r as RpeValue),
                          })
                        }
                        className={`h-7 px-2 rounded-md text-[11px] font-mono-tabular transition cursor-pointer shrink-0 ${
                          selected
                            ? 'bg-[var(--accent-primary)] text-white font-semibold'
                            : 'bg-[var(--bg-canvas)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {r}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </section>

      {/* 3. Bottom Up-Next Strip + Context-Aware Action Deck */}
      <footer className="shrink-0 space-y-2.5 pt-2 pb-1">
        {/* Compact Up Next Preview + Step Controls (visible in Ready & Active states) */}
        {!isResting && !isWorkoutDone && !isEmptyWorkout && (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-mono-tabular uppercase tracking-wider text-[var(--text-muted)]">
                {nextItem
                  ? `Next · Set ${nextItem.setIndex + 1}/${nextItem.totalSetsInExercise}${
                      nextItem.set.type !== 'normal'
                        ? ` (${setTypeCode(nextItem.set.type)})`
                        : ''
                    }`
                  : 'Next'}
              </div>
              <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                {nextItem
                  ? `${nextItem.exercise.title} · ${formatSetBrief(
                      nextItem.exercise,
                      nextItem.set,
                      weightUnit,
                      distanceUnit,
                    )}`
                  : 'Final set — Finish Workout'}
              </div>
            </div>

            {!isRunning && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={prevIdx < 0}
                  onClick={handlePrevSet}
                  aria-label="Previous open set"
                  className="h-8 w-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] disabled:opacity-35 flex items-center justify-center text-[var(--text-secondary)] cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={nextIdx < 0}
                  onClick={handleNextSet}
                  aria-label="Next open set"
                  className="h-8 w-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] disabled:opacity-35 flex items-center justify-center text-[var(--text-secondary)] cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Primary Action Controls (Watch-style huge tactile buttons) */}
        {isWorkoutDone ? (
          <div className="space-y-2">
            <button
              type="button"
              onClick={onRequestFinish}
              className="w-full h-14 rounded-2xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] text-white text-base font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <CheckCircle2 className="w-5 h-5" />
              <span>REVIEW &amp; SYNC TO HEVY</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('plan')}
              className="w-full h-10 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-secondary)] cursor-pointer"
            >
              Open Full Plan to Add Sets or Edit
            </button>
          </div>
        ) : isRunning ? (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => {
                setPinnedKey(null);
                onStopActiveSet();
              }}
              className="w-full h-14 rounded-2xl bg-red-600 hover:bg-red-500 active:scale-[0.99] text-white text-base font-semibold inline-flex items-center justify-center gap-2.5 transition cursor-pointer"
            >
              <Square className="w-5 h-5 fill-current" />
              <span>STOP SET</span>
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onCancelActiveSet}
                className="h-10 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-secondary)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Timer</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeViewMode('plan')}
                className="h-10 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-secondary)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LayoutList className="w-3.5 h-3.5" />
                <span>View Full Plan</span>
              </button>
            </div>
          </div>
        ) : isResting && currentItem ? (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => onStartSet(currentItem.exerciseId, currentItem.setId)}
              className="w-full h-14 rounded-2xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] active:scale-[0.99] text-white text-base font-semibold inline-flex items-center justify-center gap-2.5 transition cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>START NEXT SET</span>
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onDismissRestTimer}
                className="h-10 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-secondary)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <FastForward className="w-3.5 h-3.5" />
                <span>End Rest</span>
              </button>
              <button
                type="button"
                disabled={nextIdx < 0}
                onClick={() => {
                  onDismissRestTimer();
                  handleSkipCurrent();
                }}
                className="h-10 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] disabled:opacity-40 text-xs font-medium text-[var(--text-secondary)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span>Skip Next Set</span>
              </button>
            </div>
          </div>
        ) : currentItem ? (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => onStartSet(currentItem.exerciseId, currentItem.setId)}
              className="w-full h-14 rounded-2xl bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] active:scale-[0.99] text-white text-base font-semibold inline-flex items-center justify-center gap-2.5 transition cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>START SET</span>
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={nextIdx < 0}
                onClick={handleSkipCurrent}
                className="h-10 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] disabled:opacity-40 text-xs font-medium text-[var(--text-secondary)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span>Skip Set</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setPinnedKey(null);
                  onQuickComplete(currentItem.exercise, currentItem.set);
                }}
                className="h-10 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-secondary)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span>Mark Done</span>
              </button>
            </div>
          </div>
        ) : null}
      </footer>
    </div>
  );
}
