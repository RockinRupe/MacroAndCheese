import type { WeighIn } from '../api.js';
import { displayWeight, type UnitSystem } from '@shared/index.js';

/**
 * Weight over time: raw weigh-ins as dots, the smoothed trend as the line.
 *
 * Inline SVG rather than a charting library — one chart, no interaction beyond looking at
 * it, and it inherits the theme's CSS variables for free. The trend is drawn as the solid
 * line and the raw points deliberately kept faint: the daily number is mostly water, and
 * the eye should land on the trend.
 */
export function TrendChart({
  points,
  units,
  height = 160,
}: {
  points: WeighIn[];
  units: UnitSystem;
  height?: number;
}) {
  if (points.length < 2) {
    return (
      <p className="entry-sub" style={{ margin: 0 }}>
        {points.length === 0
          ? 'No weigh-ins yet.'
          : 'One weigh-in so far — a trend needs a few days.'}
      </p>
    );
  }

  const W = 320;
  const H = height;
  const pad = { top: 10, right: 6, bottom: 18, left: 30 };

  const values = points.flatMap((p) => [
    displayWeight(p.weight_kg, units),
    displayWeight(p.trend_kg, units),
  ]);
  const min = Math.min(...values);
  const max = Math.max(...values);
  // A flat stretch would otherwise divide by zero and collapse the line onto one row.
  const span = max - min < 0.5 ? 0.5 : max - min;
  const lo = min - span * 0.12;
  const hi = max + span * 0.12;

  const x = (i: number) =>
    pad.left + (i / (points.length - 1)) * (W - pad.left - pad.right);
  const y = (v: number) =>
    pad.top + (1 - (v - lo) / (hi - lo)) * (H - pad.top - pad.bottom);

  const trendPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(displayWeight(p.trend_kg, units)).toFixed(1)}`)
    .join(' ');

  const first = points[0]!;
  const last = points[points.length - 1]!;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      height={H}
      role="img"
      aria-label={`Weight trend from ${first.logged_on} to ${last.logged_on}`}
      style={{ display: 'block', overflow: 'visible' }}
    >
      {[hi, (hi + lo) / 2, lo].map((v, i) => (
        <g key={i}>
          <line
            x1={pad.left}
            x2={W - pad.right}
            y1={y(v)}
            y2={y(v)}
            stroke="var(--border)"
            strokeWidth="1"
          />
          <text
            x={pad.left - 5}
            y={y(v) + 3}
            textAnchor="end"
            fontSize="9"
            fill="var(--muted)"
          >
            {v.toFixed(1)}
          </text>
        </g>
      ))}

      {points.map((p, i) => (
        <circle
          key={p.id}
          cx={x(i)}
          cy={y(displayWeight(p.weight_kg, units))}
          r="2"
          fill="var(--muted)"
          opacity="0.5"
        />
      ))}

      <path d={trendPath} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" />

      <circle
        cx={x(points.length - 1)}
        cy={y(displayWeight(last.trend_kg, units))}
        r="3.5"
        fill="var(--accent)"
      />

      <text x={pad.left} y={H - 5} fontSize="9" fill="var(--muted)">
        {first.logged_on.slice(5)}
      </text>
      <text x={W - pad.right} y={H - 5} textAnchor="end" fontSize="9" fill="var(--muted)">
        {last.logged_on.slice(5)}
      </text>
    </svg>
  );
}
