import { useEffect, useRef, useState } from 'preact/hooks';
import { compact, cx, fixed, letterColor } from '../../../lib/format';
import { letterRank, possibleRange } from '../../../lib/forecast';
import { letterStanding } from '../../../lib/grades';
import type { Course, WhatIf } from '../../../lib/types';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { GradeRing } from '../../components/GradeRing';
import { RangeBar } from '../../components/RangeBar';
import { $settings, scaleOf } from '../../state';

/** The ring, the distance to the next letter, the cushion above the last, and the possible range. */
export function GradePanel({
  course,
  pct,
  letter,
  color,
  officialPct,
  precise,
  active,
  whatIf,
}: {
  course: Course;
  pct: number | undefined;
  letter: string | undefined;
  color: string;
  officialPct: number | undefined;
  precise: boolean;
  active: boolean;
  whatIf: WhatIf | undefined;
}) {
  const decimals = $settings.value.decimals;
  const standing = letterStanding(pct, scaleOf(course), course);
  const range = possibleRange(course, whatIf);
  const [celebrate, setCelebrate] = useState(false);
  const previousLetter = useRef(letter);

  // A what-if that raises the letter gets a moment of light through the prism.
  useEffect(() => {
    const before = previousLetter.current;
    previousLetter.current = letter;
    if (!active || !before || !letter || before === letter) return;
    const setting = $settings.value.scale;
    if (letterRank(letter, course, setting) < letterRank(before, course, setting)) {
      setCelebrate(true);
      const timer = setTimeout(() => setCelebrate(false), 1300);
      return () => clearTimeout(timer);
    }
  }, [letter, active]);

  return (
    <section class={cx('card grade-panel', celebrate && 'celebrate')} aria-label="Current grade">
      <GradeRing pct={pct} color={color}>
        <div class="ring-pct stealth">
          {pct === undefined ? '—' : <AnimatedNumber value={pct} decimals={decimals} id={`ring-${course.id}`} />}
          {pct !== undefined && <small>%</small>}
        </div>
        <div class="ring-letter stealth">{letter ? `${letter}${active ? ' · what-if' : ''}` : 'No grade yet'}</div>
      </GradeRing>
      <div class="boundary">
        {standing.next && (
          <div class="boundary-row">
            <span class="dim">To reach {standing.next.letter}</span>
            <b class="stealth" style={{ color: letterColor(standing.next.letter) }}>
              +{fixed(standing.next.gap, decimals)}%
            </b>
          </div>
        )}
        {standing.prev && (
          <div class="boundary-row">
            <span class="dim">Cushion above {standing.prev.letter}</span>
            <b class="stealth" style={{ color: standing.prev.cushion < 1 ? 'var(--g-c)' : undefined }}>
              {fixed(standing.prev.cushion, decimals)}%
            </b>
          </div>
        )}
        {!active && officialPct !== undefined && (
          <div class="boundary-row">
            <span class="dim">StudentVUE shows</span>
            <b class="stealth">
              {course.mark ? `${course.mark} · ` : ''}
              {compact(officialPct, 3)}%
            </b>
          </div>
        )}
      </div>
      {range.count > 0 && (
        <div class="panel-range">
          <div class="panel-range-head">
            <span class="dim">Possible range</span>
            <span class="muted">
              {range.count} ungraded · {compact(range.points)} pts
            </span>
          </div>
          <RangeBar min={range.min} max={range.max} now={range.now} scale={scaleOf(course)} decimals={1} />
        </div>
      )}
      {!active && precise && officialPct !== undefined && Math.abs((pct ?? 0) - officialPct) > 1e-6 && (
        <p class="muted" style={{ fontSize: 'var(--fs-12)' }}>
          That’s your exact grade. StudentVUE rounds it to {compact(officialPct, 3)}%.
        </p>
      )}
    </section>
  );
}
