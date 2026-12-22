import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { sameDay, smoothPath } from '../../lib/chart';
import { fixed, pctColor, shortDate } from '../../lib/format';
import type { HistoryPoint } from '../../lib/grades';
import type { Assignment, GradeScale } from '../../lib/types';
import { Delta } from './Delta';

const PAD = { l: 36, r: 16, t: 14, b: 26 };

/**
 * "Grade over time" on a class page: the rebuilt grade history, the letter
 * cutoffs it crosses, and a hover readout of what was graded that day.
 */
export function TrendChart({
  points,
  scale,
  assignments,
  decimals,
}: {
  points: HistoryPoint[];
  scale: GradeScale;
  assignments: Assignment[];
  decimals: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 640, h: 240 });
  const [hover, setHover] = useState<number | null>(null);
  const gradient = useMemo(() => `tc${Math.random().toString(36).slice(2, 8)}`, []);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) =>
      setSize({ w: Math.max(200, entry!.contentRect.width), h: Math.max(180, entry!.contentRect.height) }),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (points.length < 2) {
    return (
      <div class="chart" ref={box}>
        <div class="empty">
          <b>Not enough graded work yet</b>
          <span>Your grade's trend appears after a couple of graded assignments.</span>
        </div>
      </div>
    );
  }

  const { w, h } = size;
  const values = points.map((p) => p.pct);
  let lo = Math.floor(Math.min(...values) - 3);
  let hi = Math.ceil(Math.max(...values) + 3);
  if (hi - lo < 10) {
    const mid = (hi + lo) / 2;
    lo = Math.floor(mid - 5);
    hi = Math.ceil(mid + 5);
  }
  hi = Math.min(hi, Math.max(...values) > 100 ? Math.ceil(Math.max(...values) + 2) : 100.5);

  const t0 = points[0]!.t;
  const t1 = points[points.length - 1]!.t;
  const x = (t: number) => PAD.l + (t1 === t0 ? 0.5 : (t - t0) / (t1 - t0)) * (w - PAD.l - PAD.r);
  const y = (pct: number) => PAD.t + (1 - (pct - lo) / (hi - lo)) * (h - PAD.t - PAD.b);
  const xy = points.map((p) => [x(p.t), y(p.pct)] as const);
  const line = smoothPath(xy);
  const last = points[points.length - 1]!;
  const stroke = pctColor(last.pct);
  // Path length (with slack for the curves) drives the draw-in animation.
  const length = xy.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - xy[i - 1]![0], p[1] - xy[i - 1]![1]) : 0), 0) * 1.15;
  const cutoffs = scale.filter((c) => c.min > lo && c.min < hi);
  const step = hi - lo > 30 ? 10 : 5;
  const ticks: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks.push(v);

  const onMove = (e: PointerEvent) => {
    const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * w;
    let nearest = 0;
    let best = Infinity;
    xy.forEach((p, i) => {
      const d = Math.abs(p[0] - px);
      if (d < best) {
        best = d;
        nearest = i;
      }
    });
    setHover(nearest);
  };

  const hovered = hover !== null ? points[hover] : undefined;
  const gradedThatDay = hovered ? assignments.filter((a) => a.counts && sameDay(a.date ?? a.due, hovered.t)) : [];
  const before = hover !== null && hover > 0 ? points[hover - 1]!.pct : undefined;

  return (
    <div class="chart" ref={box}>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label={`Grade trend from ${fixed(points[0]!.pct, 1)}% to ${fixed(last.pct, 1)}%`}
      >
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color={stroke} stop-opacity="0.26" />
            <stop offset="1" stop-color={stroke} stop-opacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((v) => (
          <g key={v}>
            <line class="grid-line" x1={PAD.l} x2={w - PAD.r} y1={y(v)} y2={y(v)} />
            <text class="axis-text" x={PAD.l - 8} y={y(v) + 4} text-anchor="end">
              {v}
            </text>
          </g>
        ))}
        {cutoffs.map((c) => (
          <g key={c.letter}>
            <line class="bound-line" x1={PAD.l} x2={w - PAD.r} y1={y(c.min)} y2={y(c.min)} stroke={pctColor(c.min + 0.6)} />
            <text class="axis-text" x={PAD.l + 6} y={y(c.min) - 6} style={{ fill: pctColor(c.min + 0.6), fontWeight: 600 }}>
              {c.letter}
            </text>
          </g>
        ))}
        <path d={`${line} L${xy[xy.length - 1]![0]},${h - PAD.b} L${xy[0]![0]},${h - PAD.b} Z`} fill={`url(#${gradient})`} />
        <path class="line line-draw" d={line} stroke={stroke} style={{ '--len': length }} />
        {xy.map((p, i) => (
          <circle
            key={i}
            class="dot"
            cx={p[0]}
            cy={p[1]}
            r={hover === i ? 5.5 : i === xy.length - 1 ? 4.5 : 0}
            fill={pctColor(points[i]!.pct)}
          />
        ))}
        {hover !== null && (
          <line x1={xy[hover]![0]} x2={xy[hover]![0]} y1={PAD.t} y2={h - PAD.b} stroke="var(--line-2)" stroke-dasharray="2 3" />
        )}
        <text class="axis-text" x={PAD.l} y={h - 6}>
          {shortDate(t0)}
        </text>
        <text class="axis-text" x={w - PAD.r} y={h - 6} text-anchor="end">
          {shortDate(t1)}
        </text>
      </svg>
      {hovered && hover !== null && (
        <div class="chart-tip" style={{ left: `${(xy[hover]![0] / w) * 100}%`, top: `${(xy[hover]![1] / h) * 100}%` }}>
          <div class="muted">{shortDate(hovered.t, true)}</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
            <b class="stealth">{fixed(hovered.pct, decimals)}%</b>
            {before !== undefined && <Delta value={hovered.pct - before} decimals={decimals} />}
          </div>
          {gradedThatDay.length > 0 && (
            <ul style={{ marginTop: '4px' }}>
              {gradedThatDay.slice(0, 4).map((a) => (
                <li key={a.id}>{a.name}</li>
              ))}
              {gradedThatDay.length > 4 && <li>+{gradedThatDay.length - 4} more</li>}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
