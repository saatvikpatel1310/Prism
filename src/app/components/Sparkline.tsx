import { useMemo } from 'preact/hooks';
import { smoothPath } from '../../lib/chart';
import type { HistoryPoint } from '../../lib/grades';

const W = 96;
const H = 38;

/** The small trend line on each class card. */
export function Sparkline({ points, color }: { points: HistoryPoint[]; color: string }) {
  const gradient = useMemo(() => `sp${Math.random().toString(36).slice(2, 8)}`, []);
  if (points.length < 2) return <svg class="cc-spark" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" />;

  const values = points.map((p) => p.pct);
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  // A flat line would otherwise exaggerate tiny wobbles to full height.
  if (hi - lo < 4) {
    const mid = (hi + lo) / 2;
    lo = mid - 2;
    hi = mid + 2;
  }
  const t0 = points[0]!.t;
  const t1 = points[points.length - 1]!.t || t0 + 1;
  const x = (t: number) => (t1 === t0 ? W / 2 : ((t - t0) / (t1 - t0)) * 92 + 2);
  const y = (pct: number) => 34 - ((pct - lo) / (hi - lo)) * 30;
  const line = smoothPath(points.map((p) => [x(p.t), y(p.pct)] as const));
  const last = points[points.length - 1]!;

  return (
    <svg class="cc-spark" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" style={{ color }}>
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="currentColor" stop-opacity="0.28" />
          <stop offset="1" stop-color="currentColor" stop-opacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${x(last.t)},${H} L${x(points[0]!.t)},${H} Z`} fill={`url(#${gradient})`} />
      <path d={line} fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" />
      <circle cx={x(last.t)} cy={y(last.pct)} r="2.6" fill="currentColor" />
    </svg>
  );
}
