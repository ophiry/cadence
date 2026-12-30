import { useState } from 'react';
import type { PositionBucketPoint } from '../lib/analytics';
import { formatCompactDuration } from '../lib/timing';

export type PositionMetric = 'slowdown' | 'drift' | 'rest';

interface PositionCurveChartProps {
  points: PositionBucketPoint[];
  metric: PositionMetric;
}

export function PositionCurveChart({ points, metric }: PositionCurveChartProps) {
  const [selectedPos, setSelectedPos] = useState<number | null>(null);

  const validPoints = points
    .map((pt) => {
      const value =
        metric === 'slowdown'
          ? pt.avgSlowdownPct
          : metric === 'drift'
            ? pt.avgBaselineDriftPct
            : pt.avgRestSec;
      return { pt, value };
    })
    .filter((entry): entry is { pt: PositionBucketPoint; value: number } => entry.value !== null);

  if (validPoints.length === 0) {
    return (
      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-8 text-center text-xs text-[var(--text-muted)]">
        Log timed sets across multiple exercises to visualize fatigue vs. routine position.
      </div>
    );
  }

  const values = validPoints.map((v) => v.value);
  const rawMin = Math.min(0, ...values);
  const rawMax = Math.max(metric === 'rest' ? 60 : 25, ...values);
  const ySpan = Math.max(10, rawMax - rawMin);

  const W = 440;
  const H = 195;
  const padL = 44;
  const padR = 16;
  const padT = 22;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const yFor = (val: number) => padT + plotH - ((val - rawMin) / ySpan) * plotH;
  const zeroY = yFor(0);

  const barStep = plotW / Math.max(1, validPoints.length);
  const barWidth = Math.min(34, Math.max(14, barStep * 0.52));

  const activeEntry =
    selectedPos !== null
      ? validPoints.find((v) => v.pt.position === selectedPos) ?? null
      : null;

  const formatVal = (val: number) => {
    if (metric === 'rest') return formatCompactDuration(val * 1000);
    return `${val >= 0 ? '+' : ''}${val}%`;
  };

  const colorFor = (val: number) => {
    if (metric === 'rest') return '#f59e0b';
    if (val >= 25) return '#ef4444';
    if (val >= 8) return '#10b981';
    return '#3b82f6';
  };

  const yTicks = [rawMin, rawMin + ySpan / 2, rawMax];

  return (
    <div className="space-y-2.5">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full h-auto block select-none"
        role="img"
        aria-label="Routine position fatigue curve"
      >
        {/* Grid lines */}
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
                fontSize="9.5"
                fontFamily="JetBrains Mono, monospace"
              >
                {metric === 'rest' ? `${Math.round(tick)}s` : `${Math.round(tick)}%`}
              </text>
            </g>
          );
        })}

        {/* Baseline 0 line */}
        {metric !== 'rest' && (
          <line
            x1={padL}
            y1={zeroY}
            x2={W - padR}
            y2={zeroY}
            stroke="var(--border-strong)"
            strokeWidth="1"
          />
        )}

        {/* Bars & Trend Line */}
        {validPoints.map(({ pt, value }, idx) => {
          const centerX = padL + barStep * idx + barStep / 2;
          const barTop = Math.min(yFor(value), zeroY);
          const barHeight = Math.max(3, Math.abs(yFor(value) - zeroY));
          const fill = colorFor(value);
          const isSelected = selectedPos === pt.position;

          return (
            <g
              key={pt.position}
              onClick={() =>
                setSelectedPos(isSelected ? null : pt.position)
              }
              className="cursor-pointer"
            >
              <rect
                x={centerX - barWidth / 2}
                y={barTop}
                width={barWidth}
                height={barHeight}
                rx="4"
                fill={fill}
                fillOpacity={isSelected ? 0.95 : 0.72}
                stroke={isSelected ? '#ffffff' : 'none'}
                strokeWidth={isSelected ? 1.5 : 0}
              />
              <text
                x={centerX}
                y={barTop - 6}
                textAnchor="middle"
                fill="var(--text-primary)"
                fontSize="9.5"
                fontWeight="600"
                fontFamily="JetBrains Mono, monospace"
              >
                {formatVal(value)}
              </text>
              <text
                x={centerX}
                y={H - 10}
                textAnchor="middle"
                fill="var(--text-secondary)"
                fontSize="10"
                fontFamily="JetBrains Mono, monospace"
              >
                #{pt.position}
              </text>
            </g>
          );
        })}
      </svg>

      {/* Selected Slot Detail Drawer */}
      <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-[11px] flex items-center justify-between gap-2">
        {activeEntry ? (
          <div className="min-w-0">
            <span className="font-mono-tabular font-semibold text-[var(--text-primary)]">
              Slot #{activeEntry.pt.position}
            </span>
            <span className="text-[var(--text-muted)] mx-1.5">·</span>
            <span className="text-[var(--text-secondary)]">
              {activeEntry.pt.exercises.join(', ')}
            </span>
          </div>
        ) : (
          <span className="text-[var(--text-muted)]">
            Tap any routine position bar (#1, #2, …) to inspect exercises in that slot.
          </span>
        )}
        <span className="font-mono-tabular text-[10px] text-[var(--text-muted)] shrink-0">
          {activeEntry
            ? `${activeEntry.pt.sampleCount} ${activeEntry.pt.sampleCount === 1 ? 'session' : 'sessions'}`
            : 'Order in Routine'}
        </span>
      </div>
    </div>
  );
}
