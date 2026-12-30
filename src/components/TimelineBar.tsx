import type { TimelineSegment } from '../types/workout';
import { formatClockTime, formatCompactDuration } from '../lib/timing';

interface TimelineBarProps {
  timeline: TimelineSegment[];
}

export function TimelineBar({ timeline }: TimelineBarProps) {
  if (timeline.length === 0) {
    return (
      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2.5 text-xs text-[var(--text-muted)] text-center">
        No timed sets recorded in this session.
      </div>
    );
  }

  const firstStart = timeline[0].startMs;
  const lastEnd = timeline[timeline.length - 1].endMs;
  const span = Math.max(1, lastEnd - firstStart);

  return (
    <div className="space-y-2">
      <div className="h-5 w-full rounded-md overflow-hidden bg-[var(--bg-canvas)] border border-[var(--border-subtle)] flex">
        {timeline.map((seg, idx) => {
          const widthPct = Math.max(1.2, (seg.durationMs / span) * 100);
          const title =
            seg.kind === 'set'
              ? `${seg.label ?? 'Set'}: ${formatClockTime(seg.startMs)}–${formatClockTime(seg.endMs)} (${formatCompactDuration(seg.durationMs)})`
              : `Rest: ${formatCompactDuration(seg.durationMs)}`;
          return (
            <div
              key={idx}
              title={title}
              style={{ width: `${widthPct}%` }}
              className={`h-full transition-opacity hover:opacity-80 ${
                seg.kind === 'set'
                  ? 'bg-emerald-500 border-r border-black/25'
                  : 'bg-amber-500/25 border-r border-black/15'
              }`}
            />
          );
        })}
      </div>

      <div className="flex items-center justify-between text-[10px] font-mono-tabular text-[var(--text-muted)]">
        <span>{formatClockTime(firstStart)}</span>
        <div className="flex items-center gap-3 font-sans">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-xs bg-emerald-500" />
            Active Set
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-xs bg-amber-500/35 border border-amber-500/50" />
            Rest Interval
          </span>
        </div>
        <span>{formatClockTime(lastEnd)}</span>
      </div>
    </div>
  );
}
