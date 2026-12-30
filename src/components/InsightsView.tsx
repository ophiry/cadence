import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  CloudDownload,
  Cpu,
  GitCompareArrows,
  TrendingUp,
} from 'lucide-react';
import type { WeightUnit } from '../types/hevy';
import type {
  AnalyticWorkout,
  ExerciseAnalytics,
  ProgressionSignal,
} from '../lib/analytics';
import { computeAnalyticsReport } from '../lib/analytics';
import { formatCompactDuration } from '../lib/timing';
import { kgToDisplay } from '../lib/units';
import { SetPaceChart } from './SetPaceChart';
import { PositionCurveChart, type PositionMetric } from './PositionCurveChart';

interface InsightsViewProps {
  workouts: AnalyticWorkout[];
  weightUnit: WeightUnit;
  syncingCloud: boolean;
  cloudSyncedAt: number | null;
  onSyncCloudAnalytics: () => void;
}

const SIGNAL_META: Record<
  ProgressionSignal,
  { label: string; badge: string; icon: typeof TrendingUp }
> = {
  increase_weight: {
    label: 'Increase Weight',
    badge: 'bg-blue-500/15 text-blue-400 border-blue-500/35',
    icon: ArrowUpRight,
  },
  productive_fatigue: {
    label: 'Productive Failure Zone',
    badge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/35',
    icon: CheckCircle2,
  },
  high_fatigue: {
    label: 'High Fatigue / Grind',
    badge: 'bg-red-500/15 text-red-400 border-red-500/35',
    icon: AlertTriangle,
  },
  insufficient_data: {
    label: 'Needs Timed Sets',
    badge: 'bg-[var(--bg-subtle)] text-[var(--text-muted)] border-[var(--border-strong)]',
    icon: Activity,
  },
};

export function InsightsView({
  workouts,
  weightUnit,
  syncingCloud,
  cloudSyncedAt,
  onSyncCloudAnalytics,
}: InsightsViewProps) {
  const [routineFilter, setRoutineFilter] = useState<string>('all');
  const [daysFilter, setDaysFilter] = useState<number | 'all'>(90);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(null);
  const [positionMetric, setPositionMetric] = useState<PositionMetric>('slowdown');
  const [signalTab, setSignalTab] = useState<'all' | 'increase' | 'ordering'>('all');

  const report = useMemo(
    () =>
      computeAnalyticsReport(workouts, {
        routineTitle: routineFilter,
        daysBack: daysFilter,
      }),
    [workouts, routineFilter, daysFilter],
  );

  const timedExercises = useMemo(
    () => report.exercises.filter((e) => e.timedSessionCount > 0),
    [report.exercises],
  );

  const selectedExercise: ExerciseAnalytics | null = useMemo(() => {
    if (timedExercises.length === 0) return null;
    if (selectedTemplateId) {
      const found = timedExercises.find(
        (e) => e.exerciseTemplateId === selectedTemplateId,
      );
      if (found) return found;
    }
    return timedExercises[0];
  }, [timedExercises, selectedTemplateId]);

  const filteredSignalCards = useMemo(() => {
    if (signalTab === 'increase') {
      return timedExercises.filter((e) => e.signal === 'increase_weight');
    }
    if (signalTab === 'ordering') {
      return timedExercises.filter((e) => e.orderingSeverity !== 'none');
    }
    return timedExercises;
  }, [timedExercises, signalTab]);

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Performance Insights
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Set pace slowdown, proximity-to-failure load cues, and routine-order impact.
          </p>
        </div>

        <button
          type="button"
          onClick={onSyncCloudAnalytics}
          disabled={syncingCloud}
          className="h-9 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
        >
          <CloudDownload className={`w-3.5 h-3.5 ${syncingCloud ? 'animate-pulse text-blue-400' : ''}`} />
          <span>{syncingCloud ? 'Syncing...' : 'Sync Hevy'}</span>
        </button>
      </div>

      {/* Filters & Zero-Backend Indicator */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={routineFilter}
            onChange={(e) => setRoutineFilter(e.target.value)}
            aria-label="Filter by routine"
            className="h-8 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-xs text-[var(--text-primary)] cursor-pointer max-w-[200px]"
          >
            <option value="all">All Routines ({report.workoutCount})</option>
            {report.routinesAvailable.map((title) => (
              <option key={title} value={title}>
                {title}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
            {([30, 90, 'all'] as const).map((d) => (
              <button
                key={String(d)}
                type="button"
                onClick={() => setDaysFilter(d)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-mono-tabular cursor-pointer ${
                  daysFilter === d
                    ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {d === 'all' ? 'All' : `${d}d`}
              </button>
            ))}
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5 text-[10px] font-mono-tabular text-[var(--text-muted)]">
          <Cpu className="w-3 h-3 text-emerald-400" />
          <span>
            Local engine · {report.localCount} local + {report.cloudParsedCount} Hevy notes
            {cloudSyncedAt
              ? ` · ${new Date(cloudSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
              : ''}
          </span>
        </div>
      </div>

      {/* Empty State */}
      {timedExercises.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center space-y-3">
          <TrendingUp className="w-8 h-8 text-[var(--text-muted)] mx-auto" />
          <div className="text-sm font-semibold text-[var(--text-primary)]">
            No timed working sets analyzed yet
          </div>
          <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto leading-relaxed">
            Track a workout with the set start/stop timer (at least 2 working sets with reps per
            exercise). Cadence calculates <span className="font-mono-tabular text-[var(--text-secondary)]">sec/rep</span>{' '}
            slowdown locally in your browser — both from local sessions and from synced Hevy{' '}
            <span className="font-mono-tabular text-[var(--text-secondary)]">[Cadence Set Timing]</span> notes.
          </p>
        </div>
      ) : (
        <>
          {/* KPI Telemetry Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Timed Sessions
              </div>
              <div className="text-xl font-mono-tabular font-semibold text-[var(--text-primary)] mt-1">
                {report.timedWorkoutCount}
              </div>
              <div className="text-[11px] font-mono-tabular text-[var(--text-muted)]">
                {report.timedSetCount} timed sets
              </div>
            </div>

            <div className="rounded-xl border border-blue-500/30 bg-blue-500/[0.06] p-3">
              <div className="text-[10px] uppercase tracking-wider text-blue-300/80">
                Ready to Progress
              </div>
              <div className="text-xl font-mono-tabular font-semibold text-blue-400 mt-1">
                {report.increaseWeightCount}
              </div>
              <div className="text-[11px] text-blue-300/70">
                Flat tempo (&lt;8% drift)
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Avg Slowdown
              </div>
              <div className="text-xl font-mono-tabular font-semibold text-emerald-400 mt-1">
                {report.avgSlowdownPct !== null
                  ? `${report.avgSlowdownPct >= 0 ? '+' : ''}${report.avgSlowdownPct}%`
                  : '—'}
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">
                Set 1 → Last Set
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                Order Signals
              </div>
              <div className="text-xl font-mono-tabular font-semibold text-amber-400 mt-1">
                {report.reorderSuggestionCount}
              </div>
              <div className="text-[11px] font-mono-tabular text-[var(--text-muted)]">
                {report.avgWorkToRestRatio !== null
                  ? `Work/Rest 1:${report.avgWorkToRestRatio}`
                  : 'Slot sensitivity'}
              </div>
            </div>
          </div>

          {/* Section 1: Actionable Progression & Ordering Signals */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Load &amp; Fatigue Signals
              </h2>
              <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-[11px]">
                {(
                  [
                    { id: 'all', label: `All (${timedExercises.length})` },
                    { id: 'increase', label: `Progress (${report.increaseWeightCount})` },
                    { id: 'ordering', label: `Order (${report.reorderSuggestionCount})` },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSignalTab(t.id)}
                    className={`px-2 py-0.5 rounded-md cursor-pointer ${
                      signalTab === t.id
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-semibold'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredSignalCards.length === 0 ? (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-xs text-[var(--text-muted)] text-center">
                No exercises match this signal filter yet.
              </div>
            ) : (
              <div className="grid gap-2.5">
                {filteredSignalCards.map((ex) => {
                  const meta = SIGNAL_META[ex.signal];
                  const Icon = meta.icon;
                  const isSelected =
                    selectedExercise?.exerciseTemplateId === ex.exerciseTemplateId;
                  const incDisplay =
                    ex.suggestedIncrementKg !== null
                      ? kgToDisplay(ex.suggestedIncrementKg, weightUnit)
                      : null;

                  return (
                    <button
                      key={ex.exerciseTemplateId}
                      type="button"
                      onClick={() => setSelectedTemplateId(ex.exerciseTemplateId)}
                      className={`w-full text-left rounded-xl border p-3.5 transition cursor-pointer space-y-2 ${
                        isSelected
                          ? 'border-blue-500/60 bg-[var(--bg-surface)] ring-1 ring-blue-500/20'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                            {ex.title}
                          </div>
                          <div className="text-[11px] font-mono-tabular text-[var(--text-muted)] mt-0.5">
                            Slot #{Math.round(ex.avgPositionIndex + 1)}
                            {ex.latestSession?.maxWeightKg
                              ? ` · ${kgToDisplay(ex.latestSession.maxWeightKg, weightUnit)} ${weightUnit}`
                              : ''}
                            {ex.latestSession?.slowdownPct !== null &&
                            ex.latestSession?.slowdownPct !== undefined
                              ? ` · ${ex.latestSession.slowdownPct >= 0 ? '+' : ''}${ex.latestSession.slowdownPct}% pace drift`
                              : ''}
                          </div>
                        </div>

                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold shrink-0 ${meta.badge}`}
                        >
                          <Icon className="w-3 h-3" />
                          <span>
                            {ex.signal === 'increase_weight' && incDisplay
                              ? `+${incDisplay} ${weightUnit}`
                              : meta.label}
                          </span>
                        </span>
                      </div>

                      <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                        {ex.reason}
                      </p>

                      {ex.orderingNote && (
                        <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-300 flex items-start gap-1.5">
                          <GitCompareArrows className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{ex.orderingNote}</span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Section 2: Interactive Set-by-Set Pace Curve */}
          {selectedExercise && (
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    Set-by-Set Pace &amp; Failure Curve
                  </h2>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Seconds per rep across working sets — rising slope signals fatigue/failure.
                  </p>
                </div>

                <select
                  value={selectedExercise.exerciseTemplateId}
                  onChange={(e) => setSelectedTemplateId(e.target.value)}
                  aria-label="Select exercise for pace curve"
                  className="h-8 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)] cursor-pointer max-w-[220px]"
                >
                  {timedExercises.map((e) => (
                    <option key={e.exerciseTemplateId} value={e.exerciseTemplateId}>
                      {e.title}
                    </option>
                  ))}
                </select>
              </div>

              <SetPaceChart
                latest={selectedExercise.latestSession}
                previous={selectedExercise.previousSession}
                signal={selectedExercise.signal}
                weightUnit={weightUnit}
              />

              {/* Per-Set Breakdown Table */}
              {selectedExercise.latestSession && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] overflow-hidden">
                  <div className="px-3 py-1.5 border-b border-[var(--border-subtle)] grid grid-cols-5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    <span>Set</span>
                    <span>Load</span>
                    <span className="text-right">Set Time</span>
                    <span className="text-right">Sec/Rep</span>
                    <span className="text-right">vs S1</span>
                  </div>
                  <div className="divide-y divide-[var(--border-subtle)]/60">
                    {selectedExercise.latestSession.sets
                      .filter((s) => s.type !== 'warmup')
                      .map((s, idx, arr) => {
                        const basePace = arr.find((x) => x.secPerRep !== null)?.secPerRep ?? null;
                        const deltaPct =
                          idx > 0 &&
                          s.secPerRep !== null &&
                          basePace !== null &&
                          basePace > 0
                            ? Math.round(((s.secPerRep - basePace) / basePace) * 100)
                            : null;

                        return (
                          <div
                            key={idx}
                            className="px-3 py-2 grid grid-cols-5 items-center text-xs font-mono-tabular"
                          >
                            <span className="text-[var(--text-secondary)]">S{idx + 1}</span>
                            <span className="text-[var(--text-primary)] truncate">
                              {s.weightKg !== null
                                ? `${kgToDisplay(s.weightKg, weightUnit)}×${s.reps ?? '—'}`
                                : `${s.reps ?? '—'}r`}
                            </span>
                            <span className="text-right text-[var(--text-secondary)]">
                              {s.activeSeconds !== null
                                ? formatCompactDuration(s.activeSeconds * 1000)
                                : '—'}
                            </span>
                            <span className="text-right font-semibold text-[var(--text-primary)]">
                              {s.secPerRep !== null ? `${s.secPerRep.toFixed(2)}s` : '—'}
                            </span>
                            <span
                              className={`text-right font-semibold ${
                                deltaPct === null
                                  ? 'text-[var(--text-muted)]'
                                  : deltaPct >= 25
                                    ? 'text-red-400'
                                    : deltaPct >= 8
                                      ? 'text-emerald-400'
                                      : 'text-blue-400'
                              }`}
                            >
                              {deltaPct === null
                                ? 'base'
                                : `${deltaPct >= 0 ? '+' : ''}${deltaPct}%`}
                            </span>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Section 3: Routine Position vs Fatigue & Rest Creep */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Routine Position vs. Fatigue
                </h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  How fatigue, normalized rep speed, and rest duration evolve from Exercise #1 onward.
                </p>
              </div>

              <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5 text-[11px]">
                {(
                  [
                    { id: 'slowdown', label: 'Slowdown %' },
                    { id: 'drift', label: 'vs Baseline' },
                    { id: 'rest', label: 'Rest Creep' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPositionMetric(m.id)}
                    className={`px-2 py-1 rounded-md cursor-pointer ${
                      positionMetric === m.id
                        ? 'bg-[var(--accent-primary)] text-white font-semibold'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <PositionCurveChart
              points={report.positionCurve}
              metric={positionMetric}
            />

            {/* Ordering Sensitivity Table */}
            {report.orderingRows.length > 0 && (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] overflow-hidden">
                <div className="px-3 py-1.5 border-b border-[var(--border-subtle)] grid grid-cols-12 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  <span className="col-span-5">Exercise</span>
                  <span className="col-span-3 text-center">Slot Range</span>
                  <span className="col-span-2 text-right">Slowdown</span>
                  <span className="col-span-2 text-right">Order</span>
                </div>
                <div className="divide-y divide-[var(--border-subtle)]/60">
                  {report.orderingRows.map((row) => (
                    <button
                      key={row.exerciseTemplateId}
                      type="button"
                      onClick={() => setSelectedTemplateId(row.exerciseTemplateId)}
                      className="w-full px-3 py-2 grid grid-cols-12 items-center text-xs hover:bg-[var(--bg-hover)]/60 text-left cursor-pointer"
                    >
                      <span className="col-span-5 font-medium text-[var(--text-primary)] truncate pr-2">
                        {row.title}
                      </span>
                      <span className="col-span-3 text-center font-mono-tabular text-[11px] text-[var(--text-secondary)]">
                        {row.earliestPosition === row.latestPosition
                          ? `#${row.earliestPosition}`
                          : `#${row.earliestPosition}–#${row.latestPosition}`}
                      </span>
                      <span className="col-span-2 text-right font-mono-tabular text-[11px] text-[var(--text-primary)]">
                        {row.avgSlowdownPct !== null
                          ? `${row.avgSlowdownPct >= 0 ? '+' : ''}${row.avgSlowdownPct}%`
                          : '—'}
                      </span>
                      <span className="col-span-2 text-right">
                        <span
                          className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                            row.orderingSeverity === 'reorder'
                              ? 'bg-red-500/15 text-red-400'
                              : row.orderingSeverity === 'watch'
                                ? 'bg-amber-500/15 text-amber-400'
                                : 'bg-emerald-500/10 text-emerald-400'
                          }`}
                        >
                          {row.orderingSeverity === 'reorder'
                            ? 'Move ↑'
                            : row.orderingSeverity === 'watch'
                              ? 'Watch'
                              : 'OK'}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
