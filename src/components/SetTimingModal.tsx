import { useState } from 'react';
import { Clock, Trash2, X } from 'lucide-react';
import type { TrackedSet } from '../types/workout';
import { formatClockTime, formatCompactDuration } from '../lib/timing';

interface SetTimingModalProps {
  exerciseTitle: string;
  setNumber: number;
  set: TrackedSet;
  onSave: (startedAt: number | null, endedAt: number | null) => void;
  onClose: () => void;
}

function toTimeInput(epochMs: number): string {
  const d = new Date(epochMs);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function applyTimeInput(baseEpochMs: number, timeStr: string): number | null {
  const parts = timeStr.split(':').map(Number);
  if (parts.length < 2 || parts.some((n) => !Number.isFinite(n))) return null;
  const [hh, mm, ss = 0] = parts;
  const d = new Date(baseEpochMs);
  d.setHours(hh, mm, ss, 0);
  return d.getTime();
}

export function SetTimingModal({
  exerciseTitle,
  setNumber,
  set,
  onSave,
  onClose,
}: SetTimingModalProps) {
  const baseDate = set.startedAt ?? set.endedAt ?? Date.now();
  const [startStr, setStartStr] = useState(
    set.startedAt !== null ? toTimeInput(set.startedAt) : toTimeInput(baseDate - 35_000),
  );
  const [endStr, setEndStr] = useState(
    set.endedAt !== null ? toTimeInput(set.endedAt) : toTimeInput(baseDate),
  );
  const [error, setError] = useState<string | null>(null);

  const previewStart = applyTimeInput(baseDate, startStr);
  const previewEnd = applyTimeInput(baseDate, endStr);
  const previewDuration =
    previewStart !== null && previewEnd !== null && previewEnd >= previewStart
      ? previewEnd - previewStart
      : null;

  const handleSave = () => {
    if (previewStart === null || previewEnd === null) {
      setError('Enter valid HH:MM:SS timestamps.');
      return;
    }
    if (previewEnd < previewStart) {
      setError('Stop time must be after start time.');
      return;
    }
    onSave(previewStart, previewEnd);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] overflow-hidden shadow-2xl">
        <div className="px-4 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <div className="flex items-center gap-2 min-w-0">
            <Clock className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[var(--text-primary)] truncate">
                Set {setNumber} Timing
              </h2>
              <p className="text-[11px] text-[var(--text-muted)] truncate">{exerciseTitle}</p>
            </div>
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

        <div className="p-4 space-y-4">
          {set.startedAt !== null && set.endedAt !== null && (
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2">
                <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  Recorded Set Duration
                </div>
                <div className="text-base font-mono-tabular font-semibold text-emerald-400 mt-0.5">
                  {formatCompactDuration(set.endedAt - set.startedAt)}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2">
                <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  Rest Before Set
                </div>
                <div className="text-base font-mono-tabular font-semibold text-amber-400 mt-0.5">
                  {set.restBeforeMs !== null ? formatCompactDuration(set.restBeforeMs) : '—'}
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)] block">
                Start Time
              </span>
              <input
                type="time"
                step={1}
                value={startStr}
                onChange={(e) => {
                  setStartStr(e.target.value);
                  setError(null);
                }}
                className="w-full h-10 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm font-mono-tabular text-[var(--text-primary)] focus:outline-none focus:border-blue-500"
              />
            </label>

            <label className="space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)] block">
                Stop Time
              </span>
              <input
                type="time"
                step={1}
                value={endStr}
                onChange={(e) => {
                  setEndStr(e.target.value);
                  setError(null);
                }}
                className="w-full h-10 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-3 text-sm font-mono-tabular text-[var(--text-primary)] focus:outline-none focus:border-blue-500"
              />
            </label>
          </div>

          {previewDuration !== null && previewStart !== null && previewEnd !== null && (
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-secondary)] flex items-center justify-between font-mono-tabular">
              <span>
                {formatClockTime(previewStart)} → {formatClockTime(previewEnd)}
              </span>
              <span className="text-emerald-400 font-semibold">
                {formatCompactDuration(previewDuration)}
              </span>
            </div>
          )}

          {error && (
            <div className="text-xs text-red-400">{error}</div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                onSave(null, null);
                onClose();
              }}
              className="h-10 px-3 rounded-lg border border-[var(--border-strong)] text-xs font-medium text-red-400 hover:bg-red-500/10 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear Timing
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="h-10 px-3.5 rounded-lg border border-[var(--border-strong)] text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="h-10 px-4 rounded-lg bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-white text-xs font-semibold cursor-pointer"
              >
                Save Times
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
