import { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  CloudOff,
  Download,
  FileJson,
  FileSpreadsheet,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { WeightUnit, Workout } from '../types/hevy';
import type { CompletedWorkoutLog } from '../types/workout';
import {
  exportWorkoutAsCsv,
  exportWorkoutAsJson,
  formatClockTime,
  formatCompactDuration,
  setTypeCode,
} from '../lib/timing';
import { formatVolume, kgToDisplay } from '../lib/units';
import { TimelineBar } from './TimelineBar';

interface HistoryViewProps {
  localLogs: CompletedWorkoutLog[];
  hevyWorkouts: Workout[];
  weightUnit: WeightUnit;
  loadingRemote: boolean;
  onRefreshRemote: () => void;
  onRetrySync: (log: CompletedWorkoutLog) => Promise<void>;
  onDeleteLocalLog: (id: string) => void;
}

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function HistoryView({
  localLogs,
  hevyWorkouts,
  weightUnit,
  loadingRemote,
  onRefreshRemote,
  onRetrySync,
  onDeleteLocalLog,
}: HistoryViewProps) {
  const [expandedId, setExpandedId] = useState<string | null>(
    localLogs[0]?.id ?? null,
  );
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const syncedHevyIds = new Set(
    localLogs.map((l) => l.hevyWorkoutId).filter(Boolean),
  );
  const remoteOnlyWorkouts = hevyWorkouts.filter((w) => !syncedHevyIds.has(w.id));

  const handleRetry = async (log: CompletedWorkoutLog) => {
    setRetryingId(log.id);
    try {
      await onRetrySync(log);
    } finally {
      setRetryingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Workout History
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Per-set start/stop timing telemetry and recent Hevy sessions.
          </p>
        </div>
        <button
          type="button"
          onClick={onRefreshRemote}
          disabled={loadingRemote}
          aria-label="Refresh Hevy history"
          className="h-9 w-9 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] flex items-center justify-center text-[var(--text-secondary)] cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-4 h-4 ${loadingRemote ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Locally Tracked Telemetry Sessions */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Tracked in Cadence ({localLogs.length})
          </h2>
        </div>

        {localLogs.length === 0 ? (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center space-y-1.5">
            <Clock className="w-6 h-6 text-[var(--text-muted)] mx-auto" />
            <div className="text-sm font-medium text-[var(--text-primary)]">
              No timed sessions yet
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Start any routine and use the set start/stop chronometer to record detailed timing
              telemetry.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {localLogs.map((log) => {
              const isOpen = expandedId === log.id;
              const dateLabel = new Date(log.startedAt).toLocaleDateString(undefined, {
                weekday: 'short',
                month: 'short',
                day: 'numeric',
              });

              return (
                <article
                  key={log.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : log.id)}
                    className="w-full p-4 text-left hover:bg-[var(--bg-elevated)]/60 transition cursor-pointer space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-[var(--text-primary)] truncate">
                          {log.title}
                        </h3>
                        <div className="text-[11px] font-mono-tabular text-[var(--text-muted)] mt-0.5">
                          {dateLabel} · {formatClockTime(log.startedAt)}–
                          {formatClockTime(log.endedAt)}
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium border shrink-0 ${
                          log.syncStatus === 'synced'
                            ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-400'
                            : log.syncStatus === 'pending_sync'
                              ? 'border-amber-500/35 bg-amber-500/10 text-amber-400'
                              : 'border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                        }`}
                      >
                        {log.syncStatus === 'synced' ? (
                          <>
                            <CheckCircle2 className="w-3 h-3" />
                            Synced
                          </>
                        ) : log.syncStatus === 'pending_sync' ? (
                          <>
                            <CloudOff className="w-3 h-3" />
                            Pending Sync
                          </>
                        ) : log.syncStatus === 'demo' ? (
                          'Demo'
                        ) : (
                          'Local'
                        )}
                      </span>
                    </div>

                    <div className="grid grid-cols-4 gap-2 text-xs font-mono-tabular">
                      <div className="rounded-md bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-2 py-1.5">
                        <div className="text-[9px] uppercase text-[var(--text-muted)] font-sans">
                          Total
                        </div>
                        <div className="font-semibold text-[var(--text-primary)]">
                          {formatCompactDuration(log.stats.totalWorkoutMs)}
                        </div>
                      </div>
                      <div className="rounded-md bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-2 py-1.5">
                        <div className="text-[9px] uppercase text-[var(--text-muted)] font-sans">
                          Active
                        </div>
                        <div className="font-semibold text-emerald-400">
                          {formatCompactDuration(log.stats.totalActiveMs)}
                        </div>
                      </div>
                      <div className="rounded-md bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-2 py-1.5">
                        <div className="text-[9px] uppercase text-[var(--text-muted)] font-sans">
                          Rest
                        </div>
                        <div className="font-semibold text-amber-400">
                          {formatCompactDuration(log.stats.totalRestMs)}
                        </div>
                      </div>
                      <div className="rounded-md bg-[var(--bg-canvas)] border border-[var(--border-subtle)] px-2 py-1.5">
                        <div className="text-[9px] uppercase text-[var(--text-muted)] font-sans">
                          Volume
                        </div>
                        <div className="font-semibold text-[var(--text-primary)] truncate">
                          {formatVolume(log.stats.totalVolumeKg, weightUnit)}
                        </div>
                      </div>
                    </div>
                  </button>

                  {isOpen && (
                    <div className="px-4 pb-4 pt-3 border-t border-[var(--border-subtle)] space-y-4">
                      {log.syncError && (
                        <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-300 flex items-center justify-between gap-2">
                          <span>Sync failed: {log.syncError}</span>
                          <button
                            type="button"
                            disabled={retryingId === log.id}
                            onClick={() => handleRetry(log)}
                            className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-medium cursor-pointer shrink-0"
                          >
                            {retryingId === log.id ? 'Syncing...' : 'Retry Sync'}
                          </button>
                        </div>
                      )}

                      <TimelineBar timeline={log.stats.timeline} />

                      {/* Detailed Per-Set Table */}
                      <div className="space-y-3">
                        {log.exercises.map((ex) => {
                          const completed = ex.sets.filter((s) => s.completed);
                          if (completed.length === 0) return null;
                          return (
                            <div
                              key={ex.id}
                              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] overflow-hidden"
                            >
                              <div className="px-3 py-2 border-b border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-primary)] flex items-center justify-between">
                                <span>{ex.title}</span>
                                <span className="text-[11px] font-mono-tabular text-[var(--text-muted)]">
                                  {completed.length} sets
                                </span>
                              </div>
                              <div className="divide-y divide-[var(--border-subtle)]/60">
                                {completed.map((s, idx) => (
                                  <div
                                    key={s.id}
                                    className="px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] font-mono-tabular"
                                  >
                                    <div className="flex items-center gap-2 text-[var(--text-secondary)]">
                                      <span className="w-5 text-[var(--text-muted)]">
                                        {s.type === 'normal' ? `#${idx + 1}` : setTypeCode(s.type)}
                                      </span>
                                      <span className="text-[var(--text-primary)]">
                                        {s.weight_kg !== null
                                          ? `${kgToDisplay(s.weight_kg, weightUnit)} ${weightUnit}`
                                          : 'BW'}
                                        {s.reps !== null ? ` × ${s.reps}` : ''}
                                        {s.duration_seconds !== null
                                          ? ` · ${s.duration_seconds}s`
                                          : ''}
                                      </span>
                                      {s.rpe !== null && (
                                        <span className="text-[var(--text-muted)]">
                                          RPE {s.rpe}
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-right">
                                      {s.startedAt !== null && s.endedAt !== null ? (
                                        <span className="text-emerald-400">
                                          {formatClockTime(s.startedAt)}–
                                          {formatClockTime(s.endedAt)} (
                                          {formatCompactDuration(s.endedAt - s.startedAt)})
                                        </span>
                                      ) : (
                                        <span className="text-[var(--text-muted)]">untimed</span>
                                      )}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Export & Delete Controls */}
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              triggerDownload(
                                `cadence-${log.id}.csv`,
                                exportWorkoutAsCsv(log),
                                'text/csv;charset=utf-8',
                              )
                            }
                            className="h-8 px-2.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5" />
                            <span>CSV</span>
                            <Download className="w-3 h-3 opacity-60" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              triggerDownload(
                                `cadence-${log.id}.json`,
                                exportWorkoutAsJson(log),
                                'application/json',
                              )
                            }
                            className="h-8 px-2.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] hover:bg-[var(--bg-hover)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <FileJson className="w-3.5 h-3.5" />
                            <span>JSON</span>
                            <Download className="w-3 h-3 opacity-60" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => onDeleteLocalLog(log.id)}
                          aria-label="Delete local log"
                          className="h-8 px-2.5 rounded-md text-[11px] text-[var(--text-muted)] hover:text-red-400 hover:bg-red-500/10 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove Local</span>
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent Remote Hevy Workouts */}
      {remoteOnlyWorkouts.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Recent on Hevy ({remoteOnlyWorkouts.length})
          </h2>
          <div className="space-y-2.5">
            {remoteOnlyWorkouts.map((w) => {
              const startMs = new Date(w.start_time).getTime();
              const endMs = new Date(w.end_time).getTime();
              const dur = Math.max(0, endMs - startMs);
              const totalSets = w.exercises.reduce((s, e) => s + e.sets.length, 0);
              return (
                <article
                  key={w.id}
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        {w.title}
                      </h3>
                      <div className="text-[11px] font-mono-tabular text-[var(--text-muted)] mt-0.5">
                        {new Date(startMs).toLocaleDateString(undefined, {
                          weekday: 'short',
                          month: 'short',
                          day: 'numeric',
                        })}{' '}
                        · {formatCompactDuration(dur)} · {w.exercises.length} exercises ·{' '}
                        {totalSets} sets
                      </div>
                    </div>
                  </div>
                  {w.description && (
                    <p className="text-[11px] font-mono-tabular text-[var(--text-secondary)] bg-[var(--bg-canvas)] border border-[var(--border-subtle)] rounded-md px-2.5 py-1.5 whitespace-pre-wrap">
                      {w.description}
                    </p>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
