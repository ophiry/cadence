import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CloudUpload,
  Lock,
  Unlock,
  X,
} from 'lucide-react';
import type { WeightUnit } from '../types/hevy';
import type {
  ActiveWorkoutSession,
  AuthMode,
  TimingSyncTarget,
} from '../types/workout';
import {
  buildPostWorkoutPayload,
  formatCompactDuration,
} from '../lib/timing';
import { formatVolume } from '../lib/units';
import { TimelineBar } from './TimelineBar';

interface WorkoutSummaryModalProps {
  session: ActiveWorkoutSession;
  weightUnit: WeightUnit;
  authMode: AuthMode;
  defaultTimingTarget: TimingSyncTarget;
  onConfirmSave: (opts: {
    title: string;
    description: string;
    isPrivate: boolean;
    endedAt: number;
    timingTarget: TimingSyncTarget;
  }) => Promise<void>;
  onClose: () => void;
}

const TIMING_TARGET_OPTIONS: {
  value: TimingSyncTarget;
  label: string;
  desc: string;
}[] = [
  {
    value: 'notes_and_description',
    label: 'Exercise Notes + Workout Description',
    desc: 'Per-set start/stop timestamps in each exercise note & totals in description',
  },
  {
    value: 'exercise_notes',
    label: 'Exercise Notes Only',
    desc: 'Write per-set start/stop timestamps into each exercise note field',
  },
  {
    value: 'workout_description',
    label: 'Workout Description Only',
    desc: 'Write full timing summary & set timestamps into the workout description',
  },
  {
    value: 'local_only',
    label: 'Local Telemetry Only',
    desc: 'Keep Hevy text fields untouched; store timestamps in Cadence only',
  },
];

export function WorkoutSummaryModal({
  session,
  weightUnit,
  authMode,
  defaultTimingTarget,
  onConfirmSave,
  onClose,
}: WorkoutSummaryModalProps) {
  const [endedAt] = useState(() => Date.now());
  const [title, setTitle] = useState(session.title);
  const [description, setDescription] = useState(session.description);
  const [isPrivate, setIsPrivate] = useState(session.isPrivate);
  const [timingTarget, setTimingTarget] =
    useState<TimingSyncTarget>(defaultTimingTarget);
  const [showPreview, setShowPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Build preview session (auto-closing any currently running set at endedAt)
  const finalizedSession = useMemo<ActiveWorkoutSession>(() => {
    if (!session.activeSetRef) {
      return { ...session, title, description, isPrivate };
    }
    return {
      ...session,
      title,
      description,
      isPrivate,
      activeSetRef: null,
      exercises: session.exercises.map((ex) => {
        if (ex.id !== session.activeSetRef?.exerciseId) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s) =>
            s.id === session.activeSetRef?.setId
              ? { ...s, endedAt, completed: true }
              : s,
          ),
        };
      }),
    };
  }, [session, title, description, isPrivate, endedAt]);

  const { payload, stats } = useMemo(
    () => buildPostWorkoutPayload(finalizedSession, endedAt, timingTarget),
    [finalizedSession, endedAt, timingTarget],
  );

  const hasCompletedSets = stats.completedSetCount > 0;

  const handleSave = async () => {
    if (!hasCompletedSets) {
      setError('Complete at least one set before saving the workout.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onConfirmSave({
        title: title.trim() || 'Workout',
        description,
        isPrivate,
        endedAt,
        timingTarget,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to save workout.',
      );
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-lg max-h-[90dvh] rounded-t-2xl sm:rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Review &amp; Sync Workout
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto flex-1 p-4 space-y-4">
          {session.activeSetRef && (
            <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
              Your currently running set timer will be stopped automatically when saving.
            </div>
          )}

          {/* Telemetry Metrics Grid */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Duration
              </div>
              <div className="text-sm font-mono-tabular font-semibold text-[var(--text-primary)] mt-0.5">
                {formatCompactDuration(stats.totalWorkoutMs)}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Active Sets
              </div>
              <div className="text-sm font-mono-tabular font-semibold text-emerald-400 mt-0.5">
                {formatCompactDuration(stats.totalActiveMs)}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Measured Rest
              </div>
              <div className="text-sm font-mono-tabular font-semibold text-amber-400 mt-0.5">
                {formatCompactDuration(stats.totalRestMs)}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Completed
              </div>
              <div className="text-sm font-mono-tabular font-semibold text-[var(--text-primary)] mt-0.5">
                {stats.completedSetCount}/{stats.totalSetCount} sets
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Avg Set / Ratio
              </div>
              <div className="text-sm font-mono-tabular font-semibold text-[var(--text-primary)] mt-0.5">
                {stats.avgSetMs ? formatCompactDuration(stats.avgSetMs) : '—'}
                {stats.workToRestRatio ? ` · 1:${stats.workToRestRatio}` : ''}
              </div>
            </div>
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Volume
              </div>
              <div className="text-sm font-mono-tabular font-semibold text-[var(--text-primary)] mt-0.5">
                {formatVolume(stats.totalVolumeKg, weightUnit)}
              </div>
            </div>
          </div>

          {/* Visual Timeline */}
          <TimelineBar timeline={stats.timeline} />

          {/* Title & Description */}
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Workout Title
              </span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full h-10 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)] focus:outline-none focus:border-blue-500"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                Workout Description (optional)
              </span>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="How did the session feel?"
                className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-blue-500 resize-none"
              />
            </label>

            {/* Privacy Toggle */}
            <button
              type="button"
              onClick={() => setIsPrivate((v) => !v)}
              className="w-full px-3 py-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] flex items-center justify-between text-xs cursor-pointer"
            >
              <span className="inline-flex items-center gap-2 text-[var(--text-primary)]">
                {isPrivate ? (
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                ) : (
                  <Unlock className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                )}
                <span>Private Workout in Hevy</span>
              </span>
              <span className="font-mono-tabular text-[11px] text-[var(--text-muted)]">
                {isPrivate ? 'Private' : 'Public'}
              </span>
            </button>
          </div>

          {/* Hevy Text Field Timing Sync Selector */}
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              Save Set Start/Stop Timestamps to Hevy Text Fields
            </div>
            <div className="space-y-1.5">
              {TIMING_TARGET_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setTimingTarget(opt.value)}
                  className={`w-full text-left px-3 py-2 rounded-lg border transition cursor-pointer ${
                    timingTarget === opt.value
                      ? 'border-blue-500/60 bg-blue-500/10'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="text-xs font-medium text-[var(--text-primary)]">
                    {opt.label}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                    {opt.desc}
                  </div>
                </button>
              ))}
            </div>

            {/* Expandable Hevy Text Preview */}
            {timingTarget !== 'local_only' && stats.timedSetCount > 0 && (
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowPreview((p) => !p)}
                  className="w-full px-3 py-2 flex items-center justify-between text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <span>Preview text written to Hevy</span>
                  {showPreview ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
                {showPreview && (
                  <div className="px-3 pb-3 border-t border-[var(--border-subtle)] pt-2 space-y-2 text-[11px] font-mono-tabular text-[var(--text-secondary)] whitespace-pre-wrap">
                    {payload.workout.description && (
                      <div>
                        <div className="text-[10px] uppercase text-[var(--text-muted)] mb-0.5">
                          workout.description
                        </div>
                        {payload.workout.description}
                      </div>
                    )}
                    {payload.workout.exercises.some((e) => e.pinned_notes?.length) && (
                      <div>
                        <div className="text-[10px] uppercase text-[var(--text-muted)] mb-0.5">
                          exercise.pinned_notes
                        </div>
                        {payload.workout.exercises.map((ex, idx) =>
                          ex.pinned_notes?.length ? (
                            <div key={idx} className="mb-1.5">
                              {ex.pinned_notes.map((n) => n.content).join('\n')}
                            </div>
                          ) : null,
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {error}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-3 border-t border-[var(--border-subtle)] flex items-center justify-end gap-2 bg-[var(--bg-surface)]">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="h-10 px-4 rounded-lg border border-[var(--border-strong)] text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            Back
          </button>
          <button
            type="button"
            disabled={saving || !hasCompletedSets}
            onClick={handleSave}
            className="h-10 px-4 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <CloudUpload className="w-4 h-4" />
            <span>
              {saving
                ? 'Saving...'
                : authMode === 'demo'
                  ? 'Save Demo Workout'
                  : 'Save & Sync to Hevy'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
