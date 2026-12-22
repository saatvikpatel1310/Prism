export type Point = readonly [x: number, y: number];

/**
 * An SVG path through every point using Catmull-Rom-style cubic curves.
 * Control points are clamped to each segment's vertical range, so the curve
 * never overshoots: a grade line must not dip below a score it never had.
 */
export function smoothPath(points: readonly Point[]): string {
  if (points.length === 0) return '';
  const f = (n: number) => n.toFixed(1);
  if (points.length < 3) return points.map((p, i) => `${i ? 'L' : 'M'}${f(p[0])},${f(p[1])}`).join(' ');

  const tension = 0.18;
  let d = `M${f(points[0]![0])},${f(points[0]![1])}`;
  for (let i = 0; i < points.length - 1; i++) {
    const prev = points[i - 1] ?? points[i]!;
    const from = points[i]!;
    const to = points[i + 1]!;
    const next = points[i + 2] ?? to;
    const lo = Math.min(from[1], to[1]);
    const hi = Math.max(from[1], to[1]);
    const c1x = from[0] + (to[0] - prev[0]) * tension;
    const c1y = Math.max(lo, Math.min(hi, from[1] + (to[1] - prev[1]) * tension));
    const c2x = to[0] - (next[0] - from[0]) * tension;
    const c2y = Math.max(lo, Math.min(hi, to[1] - (next[1] - from[1]) * tension));
    d += ` C${f(c1x)},${f(c1y)} ${f(c2x)},${f(c2y)} ${f(to[0])},${f(to[1])}`;
  }
  return d;
}

export function sameDay(a: number | undefined, b: number): boolean {
  if (a === undefined) return false;
  const x = new Date(a);
  const y = new Date(b);
  return x.getFullYear() === y.getFullYear() && x.getMonth() === y.getMonth() && x.getDate() === y.getDate();
}
