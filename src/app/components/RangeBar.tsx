import { fixed, pctColor } from '../../lib/format';
import type { GradeScale } from '../../lib/types';

/** Where a grade could finish: a band from worst to best case, today's grade, and the letter cutoffs. */
export function RangeBar({
  min,
  max,
  now,
  scale,
  decimals = 1,
  label,
}: {
  min: number | undefined;
  max: number | undefined;
  now: number | undefined;
  scale: GradeScale;
  decimals?: number;
  label?: string;
}) {
  if (min === undefined || max === undefined || now === undefined) return null;
  const lo = Math.max(0, Math.floor(Math.min(min, now) - 3));
  const hi = Math.ceil(Math.max(max, now, lo + 8) + 3);
  const at = (pct: number) => `${((Math.min(hi, Math.max(lo, pct)) - lo) / (hi - lo)) * 100}%`;
  // Plus/minus scales put a cutoff every ~3 points; keep labels at least 7% of the bar apart.
  const cutoffs: GradeScale = [];
  for (const c of scale.filter((c) => c.min > lo && c.min < hi)) {
    const last = cutoffs[cutoffs.length - 1];
    if (!last || ((last.min - c.min) / (hi - lo)) * 100 >= 7) cutoffs.push(c);
  }
  const fixedGrade = Math.abs(max - min) < 0.005;

  return (
    <div
      class="range"
      role="img"
      aria-label={label ?? `Could finish between ${fixed(min, decimals)}% and ${fixed(max, decimals)}%, now ${fixed(now, decimals)}%`}
    >
      <div class="range-track">
        {cutoffs.map((c) => (
          <span key={c.letter} class="range-cut" style={{ left: at(c.min), '--gc': pctColor(c.min + 0.6) }}>
            <em>{c.letter}</em>
          </span>
        ))}
        {!fixedGrade && (
          <span
            class="range-band"
            style={{ left: at(min), width: `calc(${at(max)} - ${at(min)})`, '--lo': pctColor(min), '--hi': pctColor(max) }}
          />
        )}
        <span class="range-now" style={{ left: at(now), '--gc': pctColor(now) }} />
      </div>
      {!fixedGrade && (
        <div class="range-ends stealth">
          <span style={{ left: at(min), color: pctColor(min) }}>{fixed(min, decimals)}</span>
          <span style={{ left: at(max), color: pctColor(max) }}>{fixed(max, decimals)}</span>
        </div>
      )}
    </div>
  );
}
