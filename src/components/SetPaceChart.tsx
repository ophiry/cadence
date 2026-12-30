import type { WeightUnit } from '../types/hevy';
import type { ExerciseSessionSummary, ProgressionSignal } from '../lib/analytics';
import { kgToDisplay } from '../lib/units';

interface SetPaceChartProps {
  latest: ExerciseSessionSummary | null;
  previous: ExerciseSessionSummary | null;
  signal: ProgressionSignal;
  weightUnit: WeightUnit;
}

const SIGNAL_STROKE: Record<ProgressionSignal, string> = {
  increase_weight: '#3b82f6',
  productive_fatigue: '#10b981',
  high_fatigue: '#ef4444',
  insufficient_data: '#9ba6b8',
};

export function SetPaceChart({
  latest,
  previous,
  signal,
  weightUnit,
}: SetPaceChartProps) {
  const latestPoints = (latest?.sets ?? []).filter(
    (s) => s.type !== 'warmup' && s.secPerRep !== null,
  );
  const prevPoints = (previous?.sets ?? []).filter(
    (s) => s.type !== 'warmup' && s.secPerRep !== null,
  );

  if (latestPoints.length === 0) {
    return (
      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-8 text-center text-xs text-[var(--text-muted)]">
        No timed working sets with reps recorded for this exercise yet.
      </div>
    );
  }

  const maxSets = Math.max(latestPoints.length, prevPoints.length, 2);
  const allPaces = [
    ...latestPoints.map((p) => p.secPerRep!),
    ...prevPoints.map((p) => p.secPerRep!),
  ];
  const rawMin = Math.min(...allPaces);
  const rawMax = Math.max(...allPaces);
  const pad = Math.max(0.4, (rawMax - rawMin) * 0.25);
  const yMin = Math.max(0, Math.floor((rawMin - pad) * 10) / 10);
  const yMax = Math.ceil((rawMax + pad) * 10) / 10;
  const ySpan = Math.max(0.5, yMax - yMin);

  const W = 440;
  const H = 190;
  const padL = 42;
  const padR = 24;
  const padT = 22;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const xFor = (idx: number) =>
    maxSets <= 1 ? padL + plotW / 2 : padL + (idx / (maxSets - 1)) * plotW;
  const yFor = (val: number) => padT + plotH - ((val - yMin) / ySpan) * plotH;

  const makePath = (pts: typeof latestPoints) =>
    pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yFor(p.secPerRep!).toFixed(1)}`)
      .join(' ');

  const strokeColor = SIGNAL_STROKE[signal];
  const firstPace = latestPoints[0].secPerRep!;
  const yTicks = [yMin, yMin + ySpan / 2, yMax];

  return (
    <div className="space-y-2">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto block select-none"
        role="img"
        aria-label="Set-by-set pace in seconds per rep"
      >
        {/* Horizontal Grid Lines & Y Labels */}
        {yTicks.map((tick, idx) => {
          const y = yFor(tick);
          return (
            <g key={idx}>
              <line
                x1={padL}
                y1={y}
                x2={W - padR}
                y2={y}
                stroke="var(--border-subtle)"
                strokeWidth="1"
              />
              <text
                x={padL - 8}
                y={y + 3.5}
                textAnchor="end"
                fill="var(--text-muted)"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                {tick.toFixed(1)}s
              </text>
            </g>
          );
        })}

        {/* Set 1 Baseline Reference Line (shows deviation/slowdown visually) */}
        <line
          x1={padL}
          y1={yFor(firstPace)}
          x2={W - padR}
          y2={yFor(firstPace)}
          stroke={strokeColor}
          strokeOpacity="0.28"
          strokeDasharray="4 4"
          strokeWidth="1"
        />

        {/* Previous Session Dashed Comparison Curve */}
        {prevPoints.length >= 2 && (
          <path
            d={makePath(prevPoints)}
            fill="none"
            stroke="var(--text-muted)"
            strokeOpacity="0.45"
            strokeWidth="1.75"
            strokeDasharray="5 4"
          />
        )}
        {prevPoints.map((p, idx) => (
          <circle
            key={`prev-${idx}`}
            cx={xFor(idx)}
            cy={yFor(p.secPerRep!)}
            r="3"
            fill="var(--bg-canvas)"
            stroke="var(--text-muted)"
            strokeOpacity="0.6"
            strokeWidth="1.5"
          />
        ))}

        {/* Latest Session Solid Curve */}
        {latestPoints.length >= 2 && (
          <path
            d={makePath(latestPoints)}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Data Points & Labels */}
        {latestPoints.map((p, idx) => {
          const cx = xFor(idx);
          const cy = yFor(p.secPerRep!);
          const loadText =
            p.weightKg !== null && p.reps !== null
              ? `${kgToDisplay(p.weightKg, weightUnit)}×${p.reps}`
              : p.reps !== null
                ? `${p.reps}r`
                : '';

          return (
            <g key={`cur-${idx}`}>
              <circle
                cx={cx}
                cy={cy}
                r="4.5"
                fill="var(--bg-surface)"
                stroke={strokeColor}
                strokeWidth="2.5"
              />
              <text
                x={cx}
                y={cy - 10}
                textAnchor="middle"
                fill="var(--text-primary)"
                fontSize="10.5"
                fontWeight="600"
                fontFamily="JetBrains Mono, monospace"
              >
                {p.secPerRep!.toFixed(2)}s
              </text>
              <text
                x={cx}
                y={H - 16}
                textAnchor="middle"
                fill="var(--text-secondary)"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                S{idx + 1}
              </text>
              {loadText && (
                <text
                  x={cx}
                  y={H - 4}
                  textAnchor="middle"
                  fill="var(--text-muted)"
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {loadText}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {/* Legend */}
      <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] px-1">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-3 h-0.5 rounded-full"
              style={{ backgroundColor: strokeColor }}
            />
            Latest ({latest ? new Date(latest.startedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '—'})
          </span>
          {prevPoints.length > 0 && previous && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 border-t border-dashed border-[var(--text-muted)]" />
              Previous ({new Date(previous.startedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })})
            </span>
          )}
        </div>
        <span className="font-mono-tabular text-[10px]">Lower = faster bar speed</span>
      </div>
    </div>
  );
}
