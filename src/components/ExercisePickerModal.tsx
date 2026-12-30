import { useMemo, useState } from 'react';
import { Dumbbell, Search, X } from 'lucide-react';
import type { ExerciseTemplate } from '../types/hevy';

interface ExercisePickerModalProps {
  templates: ExerciseTemplate[];
  loading: boolean;
  title?: string;
  onSelect: (template: ExerciseTemplate) => void;
  onClose: () => void;
}

const MUSCLE_LABELS: Record<string, string> = {
  chest: 'Chest',
  upper_back: 'Upper Back',
  lats: 'Lats',
  shoulders: 'Shoulders',
  biceps: 'Biceps',
  triceps: 'Triceps',
  forearms: 'Forearms',
  quadriceps: 'Quads',
  hamstrings: 'Hamstrings',
  glutes: 'Glutes',
  calves: 'Calves',
  abdominals: 'Abs',
  lower_back: 'Lower Back',
  traps: 'Traps',
  cardio: 'Cardio',
  full_body: 'Full Body',
  other: 'Other',
};

export function ExercisePickerModal({
  templates,
  loading,
  title = 'Add Exercise',
  onSelect,
  onClose,
}: ExercisePickerModalProps) {
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<string>('all');

  const muscles = useMemo(() => {
    const set = new Set<string>();
    for (const t of templates) {
      if (t.primary_muscle_group) set.add(t.primary_muscle_group);
    }
    return Array.from(set).sort();
  }, [templates]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return templates
      .filter((t) => {
        if (muscle !== 'all' && t.primary_muscle_group !== muscle) return false;
        if (!q) return true;
        return (
          t.title.toLowerCase().includes(q) ||
          t.primary_muscle_group.toLowerCase().includes(q) ||
          (t.equipment ?? '').toLowerCase().includes(q)
        );
      })
      .slice(0, 80);
  }, [templates, query, muscle]);

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-lg max-h-[85dvh] rounded-t-2xl sm:rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search & Muscle Filter */}
        <div className="p-3.5 border-b border-[var(--border-subtle)] space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search exercise name, muscle, or equipment..."
              className="w-full h-10 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] pl-9 pr-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => setMuscle('all')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                muscle === 'all'
                  ? 'bg-[var(--accent-primary)] text-white'
                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
              }`}
            >
              All Muscles
            </button>
            {muscles.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMuscle(m)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                  muscle === m
                    ? 'bg-[var(--accent-primary)] text-white'
                    : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
                }`}
              >
                {MUSCLE_LABELS[m] ?? m.replace(/_/g, ' ')}
              </button>
            ))}
          </div>
        </div>

        {/* List */}
        <div className="overflow-y-auto flex-1 divide-y divide-[var(--border-subtle)]">
          {loading ? (
            <div className="p-8 text-center text-xs text-[var(--text-muted)]">
              Loading exercise templates from Hevy...
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-[var(--text-muted)]">
              No matching exercises found.
            </div>
          ) : (
            filtered.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => onSelect(tpl)}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--bg-hover)] text-left transition cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                    {tpl.title}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] capitalize flex items-center gap-2 mt-0.5">
                    <span>{MUSCLE_LABELS[tpl.primary_muscle_group] ?? tpl.primary_muscle_group}</span>
                    {tpl.equipment && tpl.equipment !== 'none' && (
                      <span>· {tpl.equipment.replace(/_/g, ' ')}</span>
                    )}
                    {tpl.is_custom && (
                      <span className="text-blue-400">· Custom</span>
                    )}
                  </div>
                </div>
                <Dumbbell className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
