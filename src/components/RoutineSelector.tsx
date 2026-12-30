import { useMemo, useState } from 'react';
import {
  Clock,
  Folder,
  Layers,
  Play,
  Plus,
  RefreshCw,
  Search,
  Timer,
} from 'lucide-react';
import type { Routine, RoutineFolder } from '../types/hevy';
import { buildSupersetMap } from '../lib/workoutFactory';
import { formatCompactDuration } from '../lib/timing';

interface RoutineSelectorProps {
  routines: Routine[];
  folders: RoutineFolder[];
  loading: boolean;
  error: string | null;
  lastSyncedAt: number | null;
  hasActiveWorkout: boolean;
  onRefresh: () => void;
  onStartRoutine: (routine: Routine) => void;
  onStartEmpty: () => void;
  onResumeActive: () => void;
}

export function RoutineSelector({
  routines,
  folders,
  loading,
  error,
  lastSyncedAt,
  hasActiveWorkout,
  onRefresh,
  onStartRoutine,
  onStartEmpty,
  onResumeActive,
}: RoutineSelectorProps) {
  const [search, setSearch] = useState('');
  const [selectedFolder, setSelectedFolder] = useState<number | 'all' | 'none'>('all');

  const folderById = useMemo(() => {
    const map = new Map<number, RoutineFolder>();
    for (const f of folders) map.set(f.id, f);
    return map;
  }, [folders]);

  const hasUncategorized = useMemo(
    () => routines.some((r) => r.folder_id === null),
    [routines],
  );

  const filteredRoutines = useMemo(() => {
    const q = search.trim().toLowerCase();
    return routines.filter((r) => {
      if (selectedFolder === 'none' && r.folder_id !== null) return false;
      if (typeof selectedFolder === 'number' && r.folder_id !== selectedFolder) return false;
      if (!q) return true;
      if (r.title.toLowerCase().includes(q)) return true;
      return r.exercises.some((ex) => ex.title.toLowerCase().includes(q));
    });
  }, [routines, search, selectedFolder]);

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            Routines
          </h1>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            Select a routine from Hevy to start tracking with per-set timing.
            {lastSyncedAt && (
              <span className="ml-1.5 font-mono-tabular">
                · Synced {new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Sync routines from Hevy"
            className="h-9 w-9 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onStartEmpty}
            className="h-9 px-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Empty</span>
          </button>
        </div>
      </div>

      {/* Resume Banner */}
      {hasActiveWorkout && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-live-dot shrink-0" />
            <div>
              <div className="text-xs font-semibold text-emerald-300">Workout in progress</div>
              <div className="text-[11px] text-emerald-200/75">
                Return to your active session to continue timing sets.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onResumeActive}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium transition cursor-pointer shrink-0"
          >
            Resume
          </button>
        </div>
      )}

      {/* Search & Folder Filter */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search routines or exercises..."
            className="w-full h-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-10 pr-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-blue-500 transition"
          />
        </div>

        {(folders.length > 0 || hasUncategorized) && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedFolder('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                selectedFolder === 'all'
                  ? 'bg-[var(--accent-primary)] text-white'
                  : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              All ({routines.length})
            </button>
            {folders.map((folder) => {
              const count = routines.filter((r) => r.folder_id === folder.id).length;
              return (
                <button
                  key={folder.id}
                  type="button"
                  onClick={() => setSelectedFolder(folder.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap inline-flex items-center gap-1.5 transition cursor-pointer ${
                    selectedFolder === folder.id
                      ? 'bg-[var(--accent-primary)] text-white'
                      : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Folder className="w-3 h-3 opacity-75" />
                  <span>{folder.title}</span>
                  <span className="opacity-65 font-mono-tabular">{count}</span>
                </button>
              );
            })}
            {hasUncategorized && folders.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedFolder('none')}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition cursor-pointer ${
                  selectedFolder === 'none'
                    ? 'bg-[var(--accent-primary)] text-white'
                    : 'bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Other
              </button>
            )}
          </div>
        )}
      </div>

      {/* Error State */}
      {error && (
        <div className="rounded-xl border border-red-500/35 bg-red-500/10 p-4 text-xs text-red-300 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={onRefresh}
            className="px-2.5 py-1 rounded-md border border-red-400/40 text-red-200 hover:bg-red-500/20 cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && routines.length === 0 ? (
        <div className="grid gap-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 animate-pulse space-y-3"
            >
              <div className="h-5 w-48 bg-[var(--bg-subtle)] rounded" />
              <div className="space-y-2">
                <div className="h-3.5 w-full bg-[var(--bg-subtle)] rounded" />
                <div className="h-3.5 w-3/4 bg-[var(--bg-subtle)] rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredRoutines.length === 0 ? (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-8 text-center space-y-3">
          <Timer className="w-8 h-8 text-[var(--text-muted)] mx-auto" />
          <div className="text-sm font-medium text-[var(--text-primary)]">
            {routines.length === 0 ? 'No routines found in Hevy' : 'No routines match your filter'}
          </div>
          <p className="text-xs text-[var(--text-muted)] max-w-xs mx-auto">
            {routines.length === 0
              ? 'Create routines in the Hevy app, then refresh here — or start an empty workout.'
              : 'Try clearing your search or switching folders.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-3">
          {filteredRoutines.map((routine) => {
            const sortedExercises = [...routine.exercises].sort((a, b) => a.index - b.index);
            const totalSets = sortedExercises.reduce((sum, ex) => sum + ex.sets.length, 0);
            const supersetMap = buildSupersetMap(sortedExercises);
            const folder =
              routine.folder_id !== null ? folderById.get(routine.folder_id) : null;

            return (
              <article
                key={routine.id}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] transition p-4 space-y-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    {folder && (
                      <div className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)] mb-1">
                        <Folder className="w-3 h-3" />
                        <span>{folder.title}</span>
                      </div>
                    )}
                    <h2 className="text-base font-semibold text-[var(--text-primary)] truncate">
                      {routine.title}
                    </h2>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-[var(--text-muted)]">
                      <span className="font-mono-tabular">
                        {sortedExercises.length} exercises
                      </span>
                      <span className="font-mono-tabular">{totalSets} sets</span>
                      {supersetMap.size > 0 && (
                        <span className="inline-flex items-center gap-1 text-blue-400">
                          <Layers className="w-3 h-3" />
                          {supersetMap.size} {supersetMap.size === 1 ? 'superset' : 'supersets'}
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onStartRoutine(routine)}
                    className="h-10 px-4 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Start</span>
                  </button>
                </div>

                {/* Exercise Preview List */}
                <div className="border-t border-[var(--border-subtle)] pt-3 space-y-1.5">
                  {sortedExercises.slice(0, 6).map((ex) => {
                    const ss =
                      ex.superset_id !== null ? supersetMap.get(ex.superset_id) : null;
                    return (
                      <div
                        key={`${routine.id}-${ex.index}`}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {ss ? (
                            <span
                              className={`text-[10px] font-mono-tabular font-semibold px-1.5 py-0.5 rounded border shrink-0 ${ss.badgeClass}`}
                            >
                              {ss.label}
                            </span>
                          ) : (
                            <span className="w-1.5 h-1.5 rounded-full bg-[var(--border-strong)] shrink-0 ml-1" />
                          )}
                          <span className="text-[var(--text-secondary)] truncate">
                            {ex.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[11px] font-mono-tabular text-[var(--text-muted)] shrink-0">
                          <span>{ex.sets.length}×</span>
                          {ex.rest_seconds ? (
                            <span className="inline-flex items-center gap-0.5">
                              <Clock className="w-2.5 h-2.5" />
                              {formatCompactDuration(ex.rest_seconds * 1000)}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                  {sortedExercises.length > 6 && (
                    <div className="text-[11px] text-[var(--text-muted)] pl-3">
                      +{sortedExercises.length - 6} more exercises
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
