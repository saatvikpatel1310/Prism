import { fixed, letterColor, pctColor } from '../../../lib/format';
import { breakdown, currentPct, gradeHistory, letterStanding } from '../../../lib/grades';
import type { Course } from '../../../lib/types';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { Delta } from '../../components/Delta';
import { Sparkline } from '../../components/Sparkline';
import { $settings, letterOf, navigate, scaleOf } from '../../state';
import { changeSinceVisit, isNew } from '../../sync';

const meta = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(' · ');

/** A class on the overview: grade, trend, category mix, and anything that needs attention. */
export function CourseCard({ course, index }: { course: Course; index: number }) {
  const decimals = $settings.value.decimals;

  if (!course.loaded) {
    return (
      <div class="card course-card" style={{ '--i': index, '--gc': 'var(--g-none)' }} aria-busy="true">
        <div class="cc-top">
          <div class="cc-title">
            <div class="cc-name">{course.name}</div>
            <div class="cc-meta">{meta(course.period && `Period ${course.period}`, course.teacher)}</div>
          </div>
          <div class="skeleton" style={{ width: '38px', height: '38px', borderRadius: '11px' }} />
        </div>
        <div class="skeleton" style={{ width: '60%', height: '46px' }} />
        <div class="skeleton" style={{ width: '100%', height: '6px' }} />
      </div>
    );
  }

  const pct = currentPct(course);
  const letter = letterOf(course);
  const color = letterColor(letter, pct);
  const change = changeSinceVisit(course);
  const missing = course.assignments.filter((a) => a.status === 'missing').length;
  const fresh = course.assignments.filter((a) => isNew(course.id, a)).length;
  const { categories } = breakdown(course);
  const standing = letterStanding(pct, scaleOf(course), course);

  return (
    <button
      class="card course-card"
      style={{ '--i': index, '--gc': color }}
      onClick={() => navigate({ name: 'course', id: course.id })}
      aria-label={`${course.name}, ${letter ?? 'no grade'} ${pct !== undefined ? `${fixed(pct, 1)} percent` : ''}`}
    >
      <div class="cc-top">
        <div class="cc-title">
          <div class="cc-name">{course.name}</div>
          <div class="cc-meta">
            {meta(course.period && `Period ${course.period}`, course.teacher, course.room && `Rm ${course.room}`)}
          </div>
        </div>
        <span class="letter stealth">{letter ?? '–'}</span>
      </div>
      <div class="cc-mid">
        <div>
          <div class="cc-pct stealth">
            {pct === undefined ? (
              <span class="muted" style={{ fontSize: '28px' }}>
                No grade yet
              </span>
            ) : (
              <>
                <AnimatedNumber value={pct} decimals={decimals} id={`cc-${course.id}`} />
                <small>%</small>
              </>
            )}
          </div>
        </div>
        <Sparkline points={gradeHistory(course)} color={color} />
      </div>
      {categories.some((c) => c.share > 0) && (
        <div class="catbar" aria-hidden="true">
          {categories
            .filter((c) => c.share > 0)
            .map((c) => (
              <span
                key={c.name}
                style={{ width: `${c.share * 100}%`, '--gc': pctColor(c.pct) }}
                title={`${c.name}: ${fixed(c.pct, 1)}%`}
              >
                <i style={{ width: `${Math.min(100, c.pct ?? 0)}%` }} />
              </span>
            ))}
        </div>
      )}
      <div class="cc-foot">
        {change !== undefined && change !== 0 && <Delta value={change} decimals={decimals} title="Change since your last visit" />}
        {fresh > 0 && <span class="chip new">{fresh} new</span>}
        {missing > 0 && (
          <span class="chip tone" style={{ '--gc': 'var(--g-f)' }}>
            {missing} missing
          </span>
        )}
        {course.error && (
          <span class="chip tone" style={{ '--gc': 'var(--g-c)' }}>
            Partial data
          </span>
        )}
        {standing.next && standing.next.gap <= 1 && standing.next.gap > 0 && (
          <span class="chip tone" style={{ '--gc': letterColor(standing.next.letter) }}>
            {fixed(standing.next.gap, 2)}% to {standing.next.letter}
          </span>
        )}
      </div>
    </button>
  );
}
