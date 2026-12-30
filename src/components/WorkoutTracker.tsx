import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronLeft,
  Clock,
  Focus,
  Layers,
  LayoutList,
  Link2,
  MoreHorizontal,
  Play,
  Plus,
  RefreshCw,
  Square,
  StickyNote,
  Timer,
  Trash2,
  Unlink,
  X,
} from 'lucide-react';
import type {
  DistanceUnit,
  ExerciseTemplate,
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
} from '../types/workout';
import {
  computeWorkoutTimingStats,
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
import {
  buildSupersetMap,
  createNextSet,
  findNextSupersetTarget,
  getNextSupersetId,
} from '../lib/workoutFactory';
import { cueRestComplete, cueSetStart, cueSetStop } from '../lib/audio';
import { FocusWorkoutView } from './FocusWorkoutView';
import { SetTimingModal } from './SetTimingModal';

interface WorkoutTrackerProps {
  session: ActiveWorkoutSession;
  viewMode: TrackerViewMode;
  weightUnit: WeightUnit;
  distanceUnit: DistanceUnit;
  prefs: AppPreferences;
  onChangeViewMode: (mode: TrackerViewMode) => void;
  onBackToRoutines: () => void;
  onUpdateSession: (updater: (prev: ActiveWorkoutSession) => ActiveWorkoutSession) => void;
  onRequestAddExercise: () => void;
  onRequestReplaceExercise: (exerciseId: string) => void;
  onRequestFinish: () => void;
  onRequestDiscard: () => void;
  templates: ExerciseTemplate[];
}

const REST_PRESETS: { label: string; seconds: number | null }[] = [
  { label: 'Off', seconds: null },
  { label: '30s', seconds: 30 },
  { label: '45s', seconds: 45 },
  { label: '60s', seconds: 60 },
  { label: '90s', seconds: 90 },
  { label: '2m', seconds: 120 },
  { label: '3m', seconds: 180 },
  { label: '4m', seconds: 240 },
  { label: '5m', seconds: 300 },
];

const SET_TYPE_STYLES: Record<SetType, { label: string; badge: string }> = {
  normal: {
    label: 'Normal',
    badge: 'bg-[var(--bg-subtle)] text-[var(--text-primary)] border-[var(--border-strong)]',
  },
  warmup: {
    label: 'Warmup',
    badge: 'bg-amber-500/15 text-amber-400 border-amber-500/35',
  },
  dropset: {
    label: 'Dropset',
    badge: 'bg-violet-500/15 text-violet-400 border-violet-500/35',
  },
  failure: {
    label: 'Failure',
    badge: 'bg-red-500/15 text-red-400 border-red-500/35',
  },
};

function getColumnsForType(type: TrackedExercise['exerciseType']) {
  return {
    showWeight:
      type === 'weight_reps' ||
      type === 'bodyweight_reps' ||
      type === 'bodyweight_assisted_reps' ||
      type === 'weight_duration' ||
      type === 'short_distance_weight',
    weightPlaceholder:
      type === 'bodyweight_assisted_reps'
        ? '-kg'
        : type === 'bodyweight_reps'
          ? '+0'
          : '0',
    showReps:
      type === 'weight_reps' ||
      type === 'reps_only' ||
      type === 'bodyweight_reps' ||
      type === 'bodyweight_assisted_reps',
    showDuration:
      type === 'duration' ||
      type === 'weight_duration' ||
      type === 'distance_duration',
    showDistance:
      type === 'distance_duration' || type === 'short_distance_weight',
  };
}

export function WorkoutTracker({
  session,
  viewMode,
  weightUnit,
  distanceUnit,
  prefs,
  onChangeViewMode,
  onBackToRoutines,
  onUpdateSession,
  onRequestAddExercise,
  onRequestReplaceExercise,
  onRequestFinish,
  onRequestDiscard,
}: WorkoutTrackerProps) {
  const [now, setNow] = useState(() => Date.now());
  const [openMenuExId, setOpenMenuExId] = useState<string | null>(null);
  const [openRestExId, setOpenRestExId] = useState<string | null>(null);
  const [openSetTypeKey, setOpenSetTypeKey] = useState<string | null>(null);
  const [editingTiming, setEditingTiming] = useState<{
    exerciseId: string;
    exerciseTitle: string;
    setId: string;
    setNumber: number;
  } | null>(null);
  const [supersetPrompt, setSupersetPrompt] = useState<{
    supersetLabel: string;
    exerciseId: string;
    exerciseTitle: string;
    setId: string;
    setIndex: number;
  } | null>(null);
  const [expandedNotes, setExpandedNotes] = useState<Record<string, boolean>>({});
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const restAlertedRef = useRef<number | null>(null);

  // Smooth tick: 100ms when a set is actively running (for 0.1s precision), 1000ms otherwise
  useEffect(() => {
    const intervalMs = session.activeSetRef ? 100 : 1000;
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [session.activeSetRef]);

  // Fire audio/haptic cue when rest timer hits zero
  useEffect(() => {
    if (!session.restTimer) {
      restAlertedRef.current = null;
      return;
    }
    const remaining = session.restTimer.targetEndAt - now;
    if (remaining <= 0 && restAlertedRef.current !== session.restTimer.startedAt) {
      restAlertedRef.current = session.restTimer.startedAt;
      cueRestComplete(prefs.soundEnabled, prefs.hapticsEnabled);
    }
  }, [now, session.restTimer, prefs.soundEnabled, prefs.hapticsEnabled]);

  const supersetMap = useMemo(
    () => buildSupersetMap(session.exercises),
    [session.exercises],
  );

  // Compute live stats including any currently running set
  const liveStats = useMemo(() => {
    const base = computeWorkoutTimingStats(session.exercises, session.startedAt, now);
    if (session.activeSetRef) {
      const ex = session.exercises.find((e) => e.id === session.activeSetRef?.exerciseId);
      const st = ex?.sets.find((s) => s.id === session.activeSetRef?.setId);
      if (st?.startedAt !== null && st?.startedAt !== undefined && st.endedAt === null) {
        const runningMs = Math.max(0, now - st.startedAt);
        return {
          ...base,
          totalActiveMs: base.totalActiveMs + runningMs,
        };
      }
    }
    return base;
  }, [session.exercises, session.startedAt, session.activeSetRef, now]);

  // Active running set details for the bottom focus bar
  const activeSetContext = useMemo(() => {
    if (!session.activeSetRef) return null;
    const ex = session.exercises.find((e) => e.id === session.activeSetRef?.exerciseId);
    if (!ex) return null;
    const setIndex = ex.sets.findIndex((s) => s.id === session.activeSetRef?.setId);
    if (setIndex === -1) return null;
    return { exercise: ex, set: ex.sets[setIndex], setIndex };
  }, [session.activeSetRef, session.exercises]);

  const startSetTimer = (exerciseId: string, setId: string) => {
    const ts = Date.now();
    cueSetStart(prefs.soundEnabled, prefs.hapticsEnabled);
    setSupersetPrompt(null);

    onUpdateSession((prev) => {
      // If another set is currently running, finalize it cleanly first
      let lastEnd = prev.lastSetEndedAt;
      const exercisesAfterStop = prev.exercises.map((ex) => {
        if (prev.activeSetRef && ex.id === prev.activeSetRef.exerciseId) {
          return {
            ...ex,
            sets: ex.sets.map((s) => {
              if (s.id === prev.activeSetRef?.setId && s.startedAt !== null && s.endedAt === null) {
                lastEnd = ts;
                const isDur =
                  ex.exerciseType === 'duration' ||
                  ex.exerciseType === 'weight_duration' ||
                  ex.exerciseType === 'distance_duration';
                return {
                  ...s,
                  endedAt: ts,
                  completed: true,
                  duration_seconds:
                    isDur ? Math.max(1, Math.round((ts - s.startedAt) / 1000)) : s.duration_seconds,
                };
              }
              return s;
            }),
          };
        }
        return ex;
      });

      const restBeforeMs = lastEnd !== null && ts > lastEnd ? ts - lastEnd : null;

      const nextExercises = exercisesAfterStop.map((ex) => {
        if (ex.id !== exerciseId) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s) => {
            if (s.id !== setId) return s;
            return {
              ...s,
              completed: false,
              startedAt: ts,
              endedAt: null,
              restBeforeMs,
            };
          }),
        };
      });

      return {
        ...prev,
        exercises: nextExercises,
        activeSetRef: { exerciseId, setId },
        lastSetEndedAt: lastEnd,
        restTimer: null, // Starting a set automatically ends the rest countdown
      };
    });
  };

  const stopActiveSet = () => {
    if (!session.activeSetRef) return;
    const { exerciseId, setId } = session.activeSetRef;
    const ts = Date.now();
    cueSetStop(prefs.soundEnabled, prefs.hapticsEnabled);

    const targetExercise = session.exercises.find((e) => e.id === exerciseId);
    const completedSetIndex = targetExercise?.sets.findIndex((s) => s.id === setId) ?? -1;

    // Check if there is a next paired superset exercise waiting for this round
    const nextSuperset =
      targetExercise && completedSetIndex !== -1
        ? findNextSupersetTarget(session.exercises, exerciseId, completedSetIndex)
        : null;

    if (nextSuperset && targetExercise?.superset_id !== null && targetExercise) {
      const ssVis = supersetMap.get(targetExercise.superset_id);
      setSupersetPrompt({
        supersetLabel: ssVis?.label ?? 'SS',
        exerciseId: nextSuperset.exercise.id,
        exerciseTitle: nextSuperset.exercise.title,
        setId: nextSuperset.set.id,
        setIndex: nextSuperset.setIndex,
      });
    } else {
      setSupersetPrompt(null);
    }

    onUpdateSession((prev) => {
      let restSeconds: number | null = null;
      let exTitle = '';

      const nextExercises = prev.exercises.map((ex) => {
        if (ex.id !== exerciseId) return ex;
        restSeconds = ex.rest_seconds;
        exTitle = ex.title;
        const isDur =
          ex.exerciseType === 'duration' ||
          ex.exerciseType === 'weight_duration' ||
          ex.exerciseType === 'distance_duration';
        return {
          ...ex,
          sets: ex.sets.map((s) => {
            if (s.id !== setId) return s;
            const start = s.startedAt ?? ts;
            const elapsedSec = Math.max(1, Math.round((ts - start) / 1000));
            return {
              ...s,
              startedAt: start,
              endedAt: ts,
              completed: true,
              duration_seconds: isDur ? elapsedSec : s.duration_seconds,
            };
          }),
        };
      });

      const shouldStartRest =
        prefs.autoStartRestOnStop && restSeconds !== null && restSeconds > 0;

      return {
        ...prev,
        exercises: nextExercises,
        activeSetRef: null,
        lastSetEndedAt: ts,
        restTimer: shouldStartRest
          ? {
              startedAt: ts,
              targetEndAt: ts + restSeconds! * 1000,
              durationSeconds: restSeconds!,
              exerciseId,
              exerciseTitle: exTitle,
            }
          : prev.restTimer,
      };
    });
  };

  const cancelActiveSet = () => {
    if (!session.activeSetRef) return;
    const { exerciseId, setId } = session.activeSetRef;
    onUpdateSession((prev) => ({
      ...prev,
      activeSetRef: null,
      exercises: prev.exercises.map((ex) => {
        if (ex.id !== exerciseId) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s) =>
            s.id === setId
              ? { ...s, startedAt: null, endedAt: null, restBeforeMs: null, completed: false }
              : s,
          ),
        };
      }),
    }));
  };

  const toggleQuickComplete = (exercise: TrackedExercise, set: TrackedSet) => {
    const isRunning =
      session.activeSetRef?.exerciseId === exercise.id &&
      session.activeSetRef?.setId === set.id;
    if (isRunning) {
      stopActiveSet();
      return;
    }

    const nextCompleted = !set.completed;
    const ts = Date.now();
    if (nextCompleted) {
      cueSetStop(prefs.soundEnabled, prefs.hapticsEnabled);
    }

    onUpdateSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex) => {
        if (ex.id !== exercise.id) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s) =>
            s.id === set.id ? { ...s, completed: nextCompleted } : s,
          ),
        };
      }),
      restTimer:
        nextCompleted &&
        prefs.autoStartRestOnStop &&
        exercise.rest_seconds !== null &&
        exercise.rest_seconds > 0
          ? {
              startedAt: ts,
              targetEndAt: ts + exercise.rest_seconds * 1000,
              durationSeconds: exercise.rest_seconds,
              exerciseId: exercise.id,
              exerciseTitle: exercise.title,
            }
          : prev.restTimer,
    }));
  };

  const updateSetField = (
    exerciseId: string,
    setId: string,
    patch: Partial<TrackedSet>,
  ) => {
    onUpdateSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex) => {
        if (ex.id !== exerciseId) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)),
        };
      }),
    }));
  };

  const addSet = (exerciseId: string) => {
    onUpdateSession((prev) => ({
      ...prev,
      exercises: prev.exercises.map((ex) => {
        if (ex.id !== exerciseId) return ex;
        const last = ex.sets[ex.sets.length - 1];
        return {
          ...ex,
          sets: [...ex.sets, createNextSet(last)],
        };
      }),
    }));
  };

  const removeSet = (exerciseId: string, setId: string) => {
    onUpdateSession((prev) => {
      const clearActive =
        prev.activeSetRef?.exerciseId === exerciseId &&
        prev.activeSetRef?.setId === setId;
      return {
        ...prev,
        activeSetRef: clearActive ? null : prev.activeSetRef,
        exercises: prev.exercises.map((ex) => {
          if (ex.id !== exerciseId) return ex;
          return {
            ...ex,
            sets: ex.sets.filter((s) => s.id !== setId),
          };
        }),
      };
    });
  };

  const moveExercise = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= session.exercises.length) return;
    onUpdateSession((prev) => {
      const next = [...prev.exercises];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return { ...prev, exercises: next };
    });
    setOpenMenuExId(null);
  };

  const removeExercise = (exerciseId: string) => {
    onUpdateSession((prev) => ({
      ...prev,
      activeSetRef:
        prev.activeSetRef?.exerciseId === exerciseId ? null : prev.activeSetRef,
      exercises: prev.exercises.filter((e) => e.id !== exerciseId),
    }));
    setOpenMenuExId(null);
  };

  const toggleSupersetWithNext = (index: number) => {
    onUpdateSession((prev) => {
      const current = prev.exercises[index];
      if (!current) return prev;

      if (current.superset_id !== null) {
        // Unlink from superset
        const oldId = current.superset_id;
        const nextEx = prev.exercises.map((e, i) =>
          i === index ? { ...e, superset_id: null } : e,
        );
        // If only 1 exercise remains in oldId, clear it too
        const remaining = nextEx.filter((e) => e.superset_id === oldId);
        if (remaining.length === 1) {
          return {
            ...prev,
            exercises: nextEx.map((e) =>
              e.superset_id === oldId ? { ...e, superset_id: null } : e,
            ),
          };
        }
        return { ...prev, exercises: nextEx };
      }

      // Link with next exercise (or previous if last)
      const neighborIndex = index + 1 < prev.exercises.length ? index + 1 : index - 1;
      if (neighborIndex < 0) return prev;
      const neighbor = prev.exercises[neighborIndex];
      const groupId = neighbor.superset_id ?? getNextSupersetId(prev.exercises);

      return {
        ...prev,
        exercises: prev.exercises.map((e, i) =>
          i === index || i === neighborIndex ? { ...e, superset_id: groupId } : e,
        ),
      };
    });
    setOpenMenuExId(null);
  };

  const adjustRestTimer = (deltaSeconds: number) => {
    onUpdateSession((prev) => {
      if (!prev.restTimer) return prev;
      const nextTarget = Math.max(Date.now(), prev.restTimer.targetEndAt + deltaSeconds * 1000);
      return {
        ...prev,
        restTimer: {
          ...prev.restTimer,
          targetEndAt: nextTarget,
          durationSeconds: Math.max(5, prev.restTimer.durationSeconds + deltaSeconds),
        },
      };
    });
  };

  const dismissRestTimer = () => {
    onUpdateSession((prev) => ({ ...prev, restTimer: null }));
  };

  const restRemainingMs = session.restTimer
    ? session.restTimer.targetEndAt - now
    : null;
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

  const discardModal = confirmDiscard ? (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 space-y-4 shadow-2xl">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            Discard this workout?
          </h2>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            All logged sets and recorded start/stop timestamps for this session will be
            permanently cleared.
          </p>
        </div>
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={() => setConfirmDiscard(false)}
            className="h-9 px-3.5 rounded-lg border border-[var(--border-strong)] text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            Keep Tracking
          </button>
          <button
            type="button"
            onClick={() => {
              setConfirmDiscard(false);
              onRequestDiscard();
            }}
            className="h-9 px-4 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold cursor-pointer"
          >
            Discard Workout
          </button>
        </div>
      </div>
    </div>
  ) : null;

  if (viewMode === 'focus') {
    return (
      <>
        <FocusWorkoutView
          session={session}
          now={now}
          liveStats={liveStats}
          weightUnit={weightUnit}
          distanceUnit={distanceUnit}
          prefs={prefs}
          onChangeViewMode={onChangeViewMode}
          onBackToRoutines={onBackToRoutines}
          onStartSet={startSetTimer}
          onStopActiveSet={stopActiveSet}
          onCancelActiveSet={cancelActiveSet}
          onQuickComplete={toggleQuickComplete}
          onUpdateSetField={updateSetField}
          onAdjustRestTimer={adjustRestTimer}
          onDismissRestTimer={dismissRestTimer}
          onRequestFinish={onRequestFinish}
          onRequestDiscard={() => setConfirmDiscard(true)}
          onRequestAddExercise={onRequestAddExercise}
        />
        {discardModal}
      </>
    );
  }

  return (
    <div className={activeSetContext ? 'pb-44' : 'pb-24'}>
      {/* Sticky Telemetry Header */}
      <div className="sticky top-0 z-30 -mx-4 px-4 pt-safe pb-3 bg-[var(--bg-canvas)]/95 backdrop-blur-md border-b border-[var(--border-subtle)] space-y-2.5">
        <div className="flex items-center justify-between gap-2 pt-2">
          <div className="flex items-center gap-1.5">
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
                aria-selected={false}
                onClick={() => onChangeViewMode('focus')}
                className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <Focus className="w-3.5 h-3.5" />
                <span>Focus</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={true}
                onClick={() => onChangeViewMode('plan')}
                className="h-7 px-2.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 bg-[var(--accent-primary)] text-white cursor-pointer"
              >
                <LayoutList className="w-3.5 h-3.5" />
                <span>Plan</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setConfirmDiscard(true)}
              aria-label="Discard workout"
              className="h-8 w-8 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-red-500/10 hover:border-red-500/40 text-[var(--text-muted)] hover:text-red-400 flex items-center justify-center transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onRequestFinish}
              className="h-8 px-3 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs font-semibold transition cursor-pointer"
            >
              Finish
            </button>
          </div>
        </div>

        <div className="min-w-0">
          <input
            type="text"
            value={session.title}
            onChange={(e) =>
              onUpdateSession((prev) => ({ ...prev, title: e.target.value }))
            }
            aria-label="Workout title"
            className="w-full bg-transparent text-base font-semibold tracking-tight text-[var(--text-primary)] focus:outline-none focus:bg-[var(--bg-surface)] rounded px-1 -ml-1 truncate"
          />
          <div className="flex items-center gap-2 text-xs font-mono-tabular text-[var(--text-muted)] mt-0.5">
            <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
              <Clock className="w-3 h-3" />
              {formatStopwatch(Math.max(0, now - session.startedAt))}
            </span>
            <span>·</span>
            <span>
              {liveStats.completedSetCount}/{liveStats.totalSetCount} sets
            </span>
            {liveStats.totalVolumeKg > 0 && (
              <>
                <span>·</span>
                <span>{formatVolume(liveStats.totalVolumeKg, weightUnit)}</span>
              </>
            )}
          </div>
        </div>

        {/* Live Work / Rest Split Telemetry Bar */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Active
            </span>
            <span className="text-xs font-mono-tabular font-semibold text-emerald-400">
              {formatStopwatch(liveStats.totalActiveMs)}
            </span>
          </div>
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Rest
            </span>
            <span className="text-xs font-mono-tabular font-semibold text-amber-400">
              {formatStopwatch(liveStats.totalRestMs)}
            </span>
          </div>
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
              Timed
            </span>
            <span className="text-xs font-mono-tabular font-semibold text-[var(--text-primary)]">
              {liveStats.timedSetCount}
              <span className="text-[var(--text-muted)] font-normal">
                /{liveStats.completedSetCount}
              </span>
            </span>
          </div>
        </div>

        {/* Rest Countdown Strip */}
        {session.restTimer && restRemainingMs !== null && (
          <div
            className={`rounded-lg border overflow-hidden ${
              restRemainingMs <= 0
                ? 'border-emerald-500/45 bg-emerald-500/10'
                : 'border-amber-500/35 bg-amber-500/10'
            }`}
          >
            <div className="px-3 py-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Timer
                  className={`w-4 h-4 shrink-0 ${
                    restRemainingMs <= 0 ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-sm font-mono-tabular font-bold ${
                        restRemainingMs <= 0 ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      {restRemainingMs <= 0
                        ? 'REST DONE'
                        : formatStopwatch(restRemainingMs)}
                    </span>
                    <span className="text-[11px] text-[var(--text-secondary)] truncate">
                      {session.restTimer.exerciseTitle}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => adjustRestTimer(-15)}
                  className="px-2 py-1 rounded bg-[var(--bg-surface)]/80 border border-[var(--border-strong)] text-[11px] font-mono-tabular text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  -15s
                </button>
                <button
                  type="button"
                  onClick={() => adjustRestTimer(15)}
                  className="px-2 py-1 rounded bg-[var(--bg-surface)]/80 border border-[var(--border-strong)] text-[11px] font-mono-tabular text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  +15s
                </button>
                <button
                  type="button"
                  onClick={dismissRestTimer}
                  className="px-2 py-1 rounded bg-[var(--bg-surface)]/80 border border-[var(--border-strong)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Skip
                </button>
              </div>
            </div>
            <div className="h-1 bg-black/25">
              <div
                className={`h-full transition-all duration-200 ${
                  restRemainingMs <= 0 ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
                style={{ width: `${restProgressPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Superset Next-Up Smart Prompt */}
        {supersetPrompt && !session.activeSetRef && (
          <div className="rounded-lg border border-blue-500/35 bg-blue-500/10 px-3 py-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Layers className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <div className="text-xs text-blue-200 truncate">
                <span className="font-mono-tabular font-semibold">{supersetPrompt.supersetLabel}</span>
                <span className="mx-1.5 opacity-60">→</span>
                <span>{supersetPrompt.exerciseTitle}</span>
                <span className="opacity-70 ml-1 font-mono-tabular">
                  (Set {supersetPrompt.setIndex + 1})
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() =>
                  startSetTimer(supersetPrompt.exerciseId, supersetPrompt.setId)
                }
                className="px-2.5 py-1 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Play className="w-3 h-3 fill-current" />
                Start
              </button>
              <button
                type="button"
                onClick={() => setSupersetPrompt(null)}
                aria-label="Dismiss"
                className="p-1 text-blue-300/70 hover:text-blue-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Exercise Cards */}
      <div className="pt-4 space-y-3.5">
        {session.exercises.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] p-8 text-center space-y-3">
            <div className="text-sm font-medium text-[var(--text-primary)]">
              No exercises in this workout yet
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Add an exercise from your Hevy library to start tracking sets and timestamps.
            </p>
            <button
              type="button"
              onClick={onRequestAddExercise}
              className="h-10 px-4 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Exercise
            </button>
          </div>
        ) : (
          session.exercises.map((exercise, exIndex) => {
            const ss =
              exercise.superset_id !== null
                ? supersetMap.get(exercise.superset_id)
                : null;
            const prevSameSS =
              exIndex > 0 &&
              exercise.superset_id !== null &&
              session.exercises[exIndex - 1].superset_id === exercise.superset_id;
            const nextSameSS =
              exIndex < session.exercises.length - 1 &&
              exercise.superset_id !== null &&
              session.exercises[exIndex + 1].superset_id === exercise.superset_id;
            const cols = getColumnsForType(exercise.exerciseType);
            const showNotes =
              Boolean(expandedNotes[exercise.id]) ||
              exercise.notes.length > 0 ||
              exercise.routinePinnedNotes.length > 0;

            let workingCounter = 0;

            return (
              <section
                key={exercise.id}
                style={ss ? { borderLeftColor: ss.borderColor, borderLeftWidth: '3px' } : undefined}
                className={`rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] transition ${
                  prevSameSS ? '-mt-2 rounded-t-md' : ''
                } ${nextSameSS ? 'rounded-b-md' : ''}`}
              >
                {/* Exercise Card Header */}
                <div className="px-3.5 pt-3.5 pb-2.5 flex items-start justify-between gap-2.5">
                  {exercise.thumbnailUrl && (
                    <img
                      src={exercise.thumbnailUrl}
                      alt=""
                      loading="lazy"
                      className="w-10 h-10 rounded-lg border border-[var(--border-subtle)] bg-white object-cover shrink-0 mt-0.5"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      {ss && (
                        <span
                          className={`text-[10px] font-mono-tabular font-semibold px-1.5 py-0.5 rounded border ${ss.badgeClass}`}
                        >
                          {ss.label}
                        </span>
                      )}
                      <h3 className="text-sm font-semibold text-[var(--text-primary)] leading-snug">
                        {exercise.title}
                      </h3>
                    </div>

                    <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                      {/* Rest Timer Picker Pill */}
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenRestExId(openRestExId === exercise.id ? null : exercise.id)
                          }
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] text-[11px] font-mono-tabular text-[var(--text-secondary)] cursor-pointer"
                        >
                          <Timer className="w-3 h-3 text-amber-400" />
                          <span>
                            Rest:{' '}
                            {exercise.rest_seconds
                              ? formatCompactDuration(exercise.rest_seconds * 1000)
                              : 'Off'}
                          </span>
                        </button>

                        {openRestExId === exercise.id && (
                          <div className="absolute left-0 top-full mt-1 z-30 w-44 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-1.5 shadow-xl grid grid-cols-3 gap-1">
                            {REST_PRESETS.map((preset) => (
                              <button
                                key={preset.label}
                                type="button"
                                onClick={() => {
                                  onUpdateSession((prev) => ({
                                    ...prev,
                                    exercises: prev.exercises.map((e) =>
                                      e.id === exercise.id
                                        ? { ...e, rest_seconds: preset.seconds }
                                        : e,
                                    ),
                                  }));
                                  setOpenRestExId(null);
                                }}
                                className={`py-1.5 rounded text-[11px] font-mono-tabular cursor-pointer ${
                                  exercise.rest_seconds === preset.seconds
                                    ? 'bg-[var(--accent-primary)] text-white font-semibold'
                                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                                }`}
                              >
                                {preset.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedNotes((prev) => ({
                            ...prev,
                            [exercise.id]: !prev[exercise.id],
                          }))
                        }
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] text-[11px] text-[var(--text-muted)] hover:text-[var(--text-secondary)] cursor-pointer"
                      >
                        <StickyNote className="w-3 h-3" />
                        <span>Note</span>
                      </button>
                    </div>
                  </div>

                  {/* Overflow Menu */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenMenuExId(openMenuExId === exercise.id ? null : exercise.id)
                      }
                      aria-label="Exercise options"
                      className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>

                    {openMenuExId === exercise.id && (
                      <div className="absolute right-0 top-full mt-1 z-30 w-48 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] py-1 shadow-xl text-xs">
                        <button
                          type="button"
                          onClick={() => toggleSupersetWithNext(exIndex)}
                          className="w-full px-3 py-2 text-left flex items-center gap-2 text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          {exercise.superset_id !== null ? (
                            <>
                              <Unlink className="w-3.5 h-3.5 text-amber-400" />
                              <span>Remove from Superset</span>
                            </>
                          ) : (
                            <>
                              <Link2 className="w-3.5 h-3.5 text-blue-400" />
                              <span>Link Superset</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={exIndex === 0}
                          onClick={() => moveExercise(exIndex, -1)}
                          className="w-full px-3 py-2 text-left flex items-center gap-2 text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                          <span>Move Up</span>
                        </button>
                        <button
                          type="button"
                          disabled={exIndex === session.exercises.length - 1}
                          onClick={() => moveExercise(exIndex, 1)}
                          className="w-full px-3 py-2 text-left flex items-center gap-2 text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-40 cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                          <span>Move Down</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuExId(null);
                            onRequestReplaceExercise(exercise.id);
                          }}
                          className="w-full px-3 py-2 text-left flex items-center gap-2 text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Replace Exercise</span>
                        </button>
                        <div className="my-1 border-t border-[var(--border-subtle)]" />
                        <button
                          type="button"
                          onClick={() => removeExercise(exercise.id)}
                          className="w-full px-3 py-2 text-left flex items-center gap-2 text-red-400 hover:bg-red-500/10 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove Exercise</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Routine Pinned Notes & Editable Session Note */}
                {showNotes && (
                  <div className="px-3.5 pb-2.5 space-y-1.5">
                    {exercise.routinePinnedNotes.map((pn, idx) => (
                      <div
                        key={idx}
                        className="text-[11px] text-[var(--text-secondary)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-md px-2.5 py-1.5 leading-relaxed"
                      >
                        {pn}
                      </div>
                    ))}
                    {(expandedNotes[exercise.id] || exercise.notes.length > 0) && (
                      <input
                        type="text"
                        value={exercise.notes}
                        onChange={(e) =>
                          onUpdateSession((prev) => ({
                            ...prev,
                            exercises: prev.exercises.map((ex) =>
                              ex.id === exercise.id
                                ? { ...ex, notes: e.target.value }
                                : ex,
                            ),
                          }))
                        }
                        placeholder="Add session note..."
                        className="w-full h-8 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-blue-500"
                      />
                    )}
                  </div>
                )}

                {/* Column Headers */}
                <div className="px-3.5 py-1.5 border-y border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <div className="w-8 text-center shrink-0">Set</div>
                  <div className="w-16 text-center shrink-0 hidden sm:block">Prev</div>
                  {cols.showWeight && (
                    <div className="flex-1 min-w-[56px] text-center">
                      {weightUnit.toUpperCase()}
                    </div>
                  )}
                  {cols.showDistance && (
                    <div className="flex-1 min-w-[56px] text-center">
                      {distanceUnitShort(distanceUnit).toUpperCase()}
                    </div>
                  )}
                  {cols.showReps && (
                    <div className="flex-1 min-w-[52px] text-center">Reps</div>
                  )}
                  {cols.showDuration && (
                    <div className="flex-1 min-w-[56px] text-center">Sec</div>
                  )}
                  {prefs.showRpe && (
                    <div className="w-12 text-center shrink-0">RPE</div>
                  )}
                  <div className="w-[82px] text-right shrink-0">Track</div>
                </div>

                {/* Set Rows */}
                <div className="divide-y divide-[var(--border-subtle)]/70">
                  {exercise.sets.map((set, setIdx) => {
                    if (set.type === 'normal') workingCounter += 1;
                    const badgeLabel =
                      set.type === 'normal'
                        ? String(workingCounter)
                        : setTypeCode(set.type);
                    const isRunning =
                      session.activeSetRef?.exerciseId === exercise.id &&
                      session.activeSetRef?.setId === set.id;
                    const runningElapsed =
                      isRunning && set.startedAt !== null
                        ? Math.max(0, now - set.startedAt)
                        : null;
                    const recordedDuration =
                      set.startedAt !== null && set.endedAt !== null
                        ? Math.max(0, set.endedAt - set.startedAt)
                        : null;

                    const setTypeKey = `${exercise.id}:${set.id}`;
                    const displayWeight = kgToDisplay(set.weight_kg, weightUnit);
                    const displayDist = metersToDisplay(set.distance_meters, distanceUnit);

                    const repPlaceholder =
                      set.rep_range && (set.rep_range.start || set.rep_range.end)
                        ? `${set.rep_range.start ?? ''}–${set.rep_range.end ?? ''}`
                        : '0';

                    const prevSummary = (() => {
                      if (!set.previous) return '—';
                      const p = set.previous;
                      if (cols.showWeight && cols.showReps && p.weight_kg !== null && p.reps !== null) {
                        return `${kgToDisplay(p.weight_kg, weightUnit)}×${p.reps}`;
                      }
                      if (cols.showDistance && cols.showDuration) {
                        const dist = metersToDisplay(p.distance_meters, distanceUnit);
                        const parts: string[] = [];
                        if (dist !== null && dist > 0) parts.push(`${dist}${distanceUnitShort(distanceUnit)}`);
                        if (p.duration_seconds !== null && p.duration_seconds > 0) {
                          parts.push(formatCompactDuration(p.duration_seconds * 1000));
                        }
                        return parts.length > 0 ? parts.join('·') : '—';
                      }
                      if (cols.showReps && p.reps !== null) return `${p.reps} reps`;
                      if (cols.showDuration && p.duration_seconds !== null) {
                        return `${p.duration_seconds}s`;
                      }
                      return '—';
                    })();

                    return (
                      <div
                        key={set.id}
                        className={`px-3.5 py-2 transition ${
                          isRunning
                            ? 'bg-emerald-500/12 ring-1 ring-inset ring-emerald-500/40'
                            : set.completed
                              ? 'bg-emerald-500/[0.04]'
                              : ''
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          {/* Set Type Badge */}
                          <div className="relative w-8 shrink-0 flex justify-center">
                            <button
                              type="button"
                              onClick={() =>
                                setOpenSetTypeKey(
                                  openSetTypeKey === setTypeKey ? null : setTypeKey,
                                )
                              }
                              aria-label={`Set ${setIdx + 1} type`}
                              className={`w-7 h-7 rounded-md border text-xs font-mono-tabular font-semibold flex items-center justify-center cursor-pointer transition ${SET_TYPE_STYLES[set.type].badge}`}
                            >
                              {badgeLabel}
                            </button>

                            {openSetTypeKey === setTypeKey && (
                              <div className="absolute left-0 top-full mt-1 z-30 w-36 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-elevated)] py-1 shadow-xl text-xs">
                                {(['normal', 'warmup', 'dropset', 'failure'] as SetType[]).map(
                                  (t) => (
                                    <button
                                      key={t}
                                      type="button"
                                      onClick={() => {
                                        updateSetField(exercise.id, set.id, { type: t });
                                        setOpenSetTypeKey(null);
                                      }}
                                      className={`w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-[var(--bg-hover)] cursor-pointer ${
                                        set.type === t
                                          ? 'text-blue-400 font-semibold'
                                          : 'text-[var(--text-primary)]'
                                      }`}
                                    >
                                      <span>{SET_TYPE_STYLES[t].label}</span>
                                      <span className="font-mono-tabular text-[11px] opacity-70">
                                        {setTypeCode(t)}
                                      </span>
                                    </button>
                                  ),
                                )}
                                <div className="my-1 border-t border-[var(--border-subtle)]" />
                                <button
                                  type="button"
                                  onClick={() => {
                                    removeSet(exercise.id, set.id);
                                    setOpenSetTypeKey(null);
                                  }}
                                  className="w-full px-3 py-1.5 text-left text-red-400 hover:bg-red-500/10 flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  Delete Set
                                </button>
                              </div>
                            )}
                          </div>

                          {/* Previous Reference (desktop/tablet inline) */}
                          <button
                            type="button"
                            disabled={!set.previous}
                            onClick={() => {
                              if (!set.previous) return;
                              updateSetField(exercise.id, set.id, {
                                weight_kg: set.previous.weight_kg,
                                reps: set.previous.reps,
                                distance_meters: set.previous.distance_meters,
                                duration_seconds: set.previous.duration_seconds,
                              });
                            }}
                            title={set.previous ? 'Tap to copy previous set values' : undefined}
                            className="w-16 shrink-0 hidden sm:block text-center text-[11px] font-mono-tabular text-[var(--text-muted)] hover:text-[var(--text-primary)] truncate cursor-pointer disabled:cursor-default"
                          >
                            {prevSummary}
                          </button>

                          {/* Weight Input */}
                          {cols.showWeight && (
                            <input
                              type="number"
                              inputMode="decimal"
                              step="any"
                              value={displayWeight ?? ''}
                              placeholder={cols.weightPlaceholder}
                              onChange={(e) => {
                                const parsed = parseNullableNumber(e.target.value);
                                updateSetField(exercise.id, set.id, {
                                  weight_kg: displayToKg(parsed, weightUnit),
                                });
                              }}
                              aria-label={`Set ${setIdx + 1} weight`}
                              className="flex-1 min-w-[56px] h-9 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-center text-sm font-mono-tabular text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:outline-none focus:border-blue-500"
                            />
                          )}

                          {/* Distance Input */}
                          {cols.showDistance && (
                            <input
                              type="number"
                              inputMode="decimal"
                              step="any"
                              value={displayDist ?? ''}
                              placeholder="0.0"
                              onChange={(e) => {
                                const parsed = parseNullableNumber(e.target.value);
                                updateSetField(exercise.id, set.id, {
                                  distance_meters: displayToMeters(parsed, distanceUnit),
                                });
                              }}
                              aria-label={`Set ${setIdx + 1} distance`}
                              className="flex-1 min-w-[56px] h-9 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-center text-sm font-mono-tabular text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:outline-none focus:border-blue-500"
                            />
                          )}

                          {/* Reps Input */}
                          {cols.showReps && (
                            <input
                              type="number"
                              inputMode="numeric"
                              value={set.reps ?? ''}
                              placeholder={repPlaceholder}
                              onChange={(e) => {
                                const parsed = parseNullableNumber(e.target.value);
                                updateSetField(exercise.id, set.id, {
                                  reps: parsed !== null ? Math.round(parsed) : null,
                                });
                              }}
                              aria-label={`Set ${setIdx + 1} reps`}
                              className="flex-1 min-w-[52px] h-9 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-center text-sm font-mono-tabular text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:outline-none focus:border-blue-500"
                            />
                          )}

                          {/* Duration Input (seconds) */}
                          {cols.showDuration && (
                            <input
                              type="number"
                              inputMode="numeric"
                              value={set.duration_seconds ?? ''}
                              placeholder="sec"
                              onChange={(e) => {
                                const parsed = parseNullableNumber(e.target.value);
                                updateSetField(exercise.id, set.id, {
                                  duration_seconds:
                                    parsed !== null ? Math.round(parsed) : null,
                                });
                              }}
                              aria-label={`Set ${setIdx + 1} duration seconds`}
                              className="flex-1 min-w-[56px] h-9 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-center text-sm font-mono-tabular text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:outline-none focus:border-blue-500"
                            />
                          )}

                          {/* RPE Dropdown */}
                          {prefs.showRpe && (
                            <select
                              value={set.rpe ?? ''}
                              onChange={(e) => {
                                const val = e.target.value
                                  ? (Number(e.target.value) as RpeValue)
                                  : null;
                                updateSetField(exercise.id, set.id, { rpe: val });
                              }}
                              aria-label={`Set ${setIdx + 1} RPE`}
                              className="w-12 shrink-0 h-9 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-center text-xs font-mono-tabular text-[var(--text-secondary)] focus:outline-none focus:border-blue-500 cursor-pointer"
                            >
                              <option value="">—</option>
                              {RPE_VALUES.map((r) => (
                                <option key={r} value={r}>
                                  {r}
                                </option>
                              ))}
                            </select>
                          )}

                          {/* Start / Stop / Complete Actions */}
                          <div className="w-[82px] shrink-0 flex items-center justify-end gap-1">
                            {isRunning ? (
                              <button
                                type="button"
                                onClick={stopActiveSet}
                                className="h-9 px-2.5 rounded-md bg-red-600 hover:bg-red-500 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition"
                              >
                                <Square className="w-3 h-3 fill-current" />
                                <span>Stop</span>
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => startSetTimer(exercise.id, set.id)}
                                  title={
                                    set.completed
                                      ? 'Re-time this set'
                                      : 'Start set timer'
                                  }
                                  aria-label={`Start set ${setIdx + 1} timer`}
                                  className={`h-9 w-10 rounded-md border flex items-center justify-center transition cursor-pointer ${
                                    set.completed
                                      ? 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-emerald-400 hover:border-emerald-500/40'
                                      : 'border-blue-500/40 bg-blue-500/15 text-blue-400 hover:bg-blue-500/25'
                                  }`}
                                >
                                  <Play className="w-3.5 h-3.5 fill-current" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleQuickComplete(exercise, set)}
                                  title={
                                    set.completed
                                      ? 'Mark incomplete'
                                      : 'Complete without timing'
                                  }
                                  aria-label={`Toggle set ${setIdx + 1} complete`}
                                  className={`h-9 w-9 rounded-md border flex items-center justify-center transition cursor-pointer ${
                                    set.completed
                                      ? 'border-emerald-500/50 bg-emerald-600 text-white'
                                      : 'border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                                  }`}
                                >
                                  <Check className="w-4 h-4" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Sub-row: Live Stopwatch OR Recorded Start/Stop Timestamp OR Mobile Previous Hint */}
                        {(isRunning || recordedDuration !== null || (set.previous && !set.completed)) && (
                          <div className="mt-1.5 pl-9 flex items-center justify-between gap-2 text-[11px] font-mono-tabular">
                            {isRunning && runningElapsed !== null ? (
                              <div className="inline-flex items-center gap-1.5 text-emerald-400 font-semibold">
                                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-live-dot" />
                                <span>SET LIVE</span>
                                <span>{formatStopwatch(runningElapsed, true)}</span>
                                {set.startedAt && (
                                  <span className="text-[var(--text-muted)] font-normal">
                                    started {formatClockTime(set.startedAt)}
                                  </span>
                                )}
                              </div>
                            ) : recordedDuration !== null && set.startedAt && set.endedAt ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingTiming({
                                    exerciseId: exercise.id,
                                    exerciseTitle: exercise.title,
                                    setId: set.id,
                                    setNumber: setIdx + 1,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] rounded px-2 py-0.5 transition cursor-pointer"
                              >
                                <Clock className="w-3 h-3 text-emerald-400" />
                                <span>
                                  {formatClockTime(set.startedAt)} → {formatClockTime(set.endedAt)}
                                </span>
                                <span className="text-emerald-400 font-semibold">
                                  {formatCompactDuration(recordedDuration)}
                                </span>
                                {set.restBeforeMs !== null && set.restBeforeMs >= 1000 && (
                                  <span className="text-amber-400/90">
                                    · rest {formatCompactDuration(set.restBeforeMs)}
                                  </span>
                                )}
                              </button>
                            ) : (
                              <div className="sm:hidden text-[var(--text-muted)]">
                                Prev: {prevSummary}
                              </div>
                            )}

                            {set.completed && recordedDuration === null && (
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingTiming({
                                    exerciseId: exercise.id,
                                    exerciseTitle: exercise.title,
                                    setId: set.id,
                                    setNumber: setIdx + 1,
                                  })
                                }
                                className="text-[10px] text-[var(--text-muted)] hover:text-blue-400 cursor-pointer"
                              >
                                + Add start/stop time
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Add Set Footer */}
                <div className="px-3.5 py-2 border-t border-[var(--border-subtle)]/70">
                  <button
                    type="button"
                    onClick={() => addSet(exercise.id)}
                    className="w-full h-8 rounded-lg hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Set</span>
                  </button>
                </div>
              </section>
            );
          })
        )}

        {/* Add Exercise Button */}
        <button
          type="button"
          onClick={onRequestAddExercise}
          className="w-full h-11 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)]/70 hover:bg-[var(--bg-surface)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center justify-center gap-2 transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Exercise to Workout</span>
        </button>
      </div>

      {/* Thumb-Friendly Docked Active Set Focus Bar */}
      {activeSetContext && (
        <div
          className="fixed bottom-0 inset-x-0 z-40 px-3 pt-2 pb-safe bg-gradient-to-t from-[var(--bg-canvas)] via-[var(--bg-canvas)]/95 to-transparent"
        >
          <div
            style={{ boxShadow: 'var(--shadow-floating)' }}
            className="max-w-2xl mx-auto rounded-2xl border border-emerald-500/45 bg-[var(--bg-surface)] p-3.5 space-y-3"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-live-dot shrink-0" />
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-emerald-400">
                    Recording Set {activeSetContext.setIndex + 1}
                  </span>
                </div>
                <div className="text-sm font-semibold text-[var(--text-primary)] truncate mt-0.5">
                  {activeSetContext.exercise.title}
                </div>
                <div className="text-xs font-mono-tabular text-[var(--text-muted)]">
                  {activeSetContext.set.weight_kg !== null
                    ? `${kgToDisplay(activeSetContext.set.weight_kg, weightUnit)} ${weightUnit}`
                    : 'Bodyweight'}
                  {activeSetContext.set.reps !== null
                    ? ` × ${activeSetContext.set.reps} reps`
                    : ''}
                  {activeSetContext.set.startedAt
                    ? ` · Started ${formatClockTime(activeSetContext.set.startedAt)}`
                    : ''}
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="text-3xl font-mono-tabular font-bold tracking-tight text-emerald-400">
                  {formatStopwatch(
                    activeSetContext.set.startedAt !== null
                      ? Math.max(0, now - activeSetContext.set.startedAt)
                      : 0,
                    true,
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={cancelActiveSet}
                className="h-12 px-3.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-secondary)] cursor-pointer shrink-0"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={stopActiveSet}
                className="flex-1 h-12 rounded-xl bg-red-600 hover:bg-red-500 active:scale-[0.99] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Square className="w-4 h-4 fill-current" />
                <span>STOP SET &amp; COMPLETE</span>
                <ArrowRight className="w-4 h-4 opacity-75" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Set Timing Inspector / Editor Modal */}
      {editingTiming && (() => {
        const ex = session.exercises.find((e) => e.id === editingTiming.exerciseId);
        const st = ex?.sets.find((s) => s.id === editingTiming.setId);
        if (!ex || !st) return null;
        return (
          <SetTimingModal
            exerciseTitle={editingTiming.exerciseTitle}
            setNumber={editingTiming.setNumber}
            set={st}
            onSave={(startedAt, endedAt) => {
              updateSetField(ex.id, st.id, { startedAt, endedAt });
            }}
            onClose={() => setEditingTiming(null)}
          />
        );
      })()}

      {/* Discard Confirmation Modal */}
      {discardModal}
    </div>
  );
}
