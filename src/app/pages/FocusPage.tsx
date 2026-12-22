import { compact, fixed, letterColor, relativeDayInline } from '../../lib/format';
import { focusItems, possibleRange, ungradedWithPoints, type UpcomingOutlook } from '../../lib/forecast';
import { courseGrade } from '../../lib/grades';
import { IconAlert, IconCalendar, IconFlag, IconSparkle, IconTarget, IconWand } from '../components/icons';
import { RangeBar } from '../components/RangeBar';
import { $courses, $gradebook, $settings, letterOf, navigate, scaleOf } from '../state';
import { tryScore } from '../whatif';

/** Focus: the moves that change the student's grades the most, ranked. */
export function FocusPage() {
  const gradebook = $gradebook.value!;
  const courses = $courses.value;
  const decimals = $settings.value.decimals;
  const { missing, upcoming, edge } = focusItems(courses, $settings.value.scale);
  const ranges = courses
    .filter((c) => c.loaded && ungradedWithPoints(c).length > 0)
    .map((course) => ({ course, range: possibleRange(course) }))
    .filter(({ range }) => range.min !== undefined && range.max !== undefined);
  const nothing = !missing.length && !upcoming.length && !edge.length;

  return (
    <div class="page">
      <header class="course-head">
        <div>
          <div class="eyebrow">{gradebook.periods[gradebook.periodIndex]?.name ?? 'This term'}</div>
          <h1>Focus</h1>
          <div class="course-meta">
            <span>The moves that change your grades the most, ranked.</span>
          </div>
        </div>
      </header>

      {nothing && (
        <div class="card panel">
          <div class="empty" style={{ minHeight: '320px' }}>
            <IconSparkle />
            <b>Nothing needs your attention</b>
            <span>No missing work, nothing posted ahead, and no grade sitting on a cutoff.</span>
          </div>
        </div>
      )}

      {missing.length > 0 && (
        <section class="focus-section" aria-labelledby="f-missing">
          <div class="focus-head">
            <span class="insight-icon" style={{ '--gc': 'var(--g-f)' }}>
              <IconAlert />
            </span>
            <div>
              <h2 id="f-missing">Turn these in</h2>
              <p>Missing work counts as a zero. Here’s what each one is worth if you turn it in.</p>
            </div>
          </div>
          <div class="card focus-list">
            {missing.map((m) => (
              <div key={m.course.id + m.assignment.id} class="focus-row" style={{ '--gc': 'var(--g-f)' }}>
                <span class="a-bar" />
                <div class="focus-main">
                  <div class="a-name">{m.assignment.name}</div>
                  <div class="a-sub">
                    <span>{m.course.name}</span>
                    {m.assignment.category && <span>· {m.assignment.category}</span>}
                    {(m.assignment.due ?? m.assignment.date) && (
                      <span>· was due {relativeDayInline(m.assignment.due ?? m.assignment.date)}</span>
                    )}
                    {m.assignment.possible ? <span>· {compact(m.assignment.possible)} pts</span> : null}
                  </div>
                </div>
                <div class="focus-gain stealth">
                  <b style={{ color: 'var(--g-a)' }}>+{fixed(m.full, decimals)}%</b>
                  <span>{m.to ? `${m.from} → ${m.to}` : `+${fixed(m.half, decimals)}% at half credit`}</span>
                </div>
                <button
                  class="btn btn-sm"
                  onClick={() => tryScore(m.course.id, m.assignment.id, m.assignment.possible ?? 0)}
                >
                  <IconWand /> Try it
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {upcoming.length > 0 && (
        <section class="focus-section" aria-labelledby="f-up">
          <div class="focus-head">
            <span class="insight-icon" style={{ '--gc': 'var(--g-b)' }}>
              <IconCalendar />
            </span>
            <div>
              <h2 id="f-up">Coming up</h2>
              <p>The score you need on each posted assignment to keep or raise your grade.</p>
            </div>
          </div>
          <div class="card focus-list">
            {upcoming.map((o) => (
              <UpcomingRow key={o.course.id + o.assignment.id} outlook={o} decimals={decimals} />
            ))}
          </div>
        </section>
      )}

      {edge.length > 0 && (
        <section class="focus-section" aria-labelledby="f-edge">
          <div class="focus-head">
            <span class="insight-icon" style={{ '--gc': 'var(--g-c)' }}>
              <IconFlag />
            </span>
            <div>
              <h2 id="f-edge">On the edge</h2>
              <p>Classes sitting right at a letter cutoff.</p>
            </div>
          </div>
          <div class="focus-edges">
            {edge.map((e) => (
              <button
                key={e.course.id}
                class="card focus-edge"
                style={{ '--gc': e.kind === 'next' ? letterColor(e.letter) : 'var(--g-c)' }}
                onClick={() => navigate({ name: 'course', id: e.course.id })}
              >
                <span class="eyebrow">{e.kind === 'next' ? 'Within reach' : 'At risk'}</span>
                <span class="focus-edge-name">{e.course.name}</span>
                <span class="focus-edge-big stealth">
                  {fixed(e.gap, 2)}%<small>{e.kind === 'next' ? ` to ${e.letter}` : ` above ${e.letter}`}</small>
                </span>
                <span class="muted stealth">
                  Now {fixed(e.pct, decimals)}% · {letterOf(e.course)}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {ranges.length > 0 && (
        <section class="focus-section" aria-labelledby="f-range">
          <div class="focus-head">
            <span class="insight-icon" style={{ '--gc': 'var(--accent)' }}>
              <IconTarget />
            </span>
            <div>
              <h2 id="f-range">Where each class could land</h2>
              <p>From a zero to a perfect score on everything already posted but not graded.</p>
            </div>
          </div>
          <div class="card focus-list">
            {ranges.map(({ course, range }) => (
              <button key={course.id} class="focus-range" onClick={() => navigate({ name: 'course', id: course.id })}>
                <div class="focus-main">
                  <div class="a-name">{course.name}</div>
                  <div class="a-sub">
                    {range.count} {range.count === 1 ? 'assignment' : 'assignments'} left · {compact(range.points)} pts
                  </div>
                </div>
                <RangeBar min={range.min} max={range.max} now={range.now} scale={scaleOf(course)} />
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function UpcomingRow({ outlook: o, decimals }: { outlook: UpcomingOutlook; decimals: number }) {
  const a = o.assignment;
  const color = letterColor(o.letter, courseGrade(o.course).pct);
  // "Try it" fills in the score that keeps the letter (or reaches the next), capped at 100%.
  const suggested = ((a.possible ?? 0) * Math.min(100, Math.max(o.keep?.pct ?? 90, o.reach?.pct ?? 0))) / 100;
  return (
    <div class="focus-row" style={{ '--gc': color }}>
      <span class="a-bar" />
      <div class="focus-main">
        <div class="a-name">{a.name}</div>
        <div class="a-sub">
          <span>{o.course.name}</span>
          {a.category && <span>· {a.category}</span>}
          {(a.due ?? a.date) && <span>· due {relativeDayInline(a.due ?? a.date)}</span>}
          <span>· {compact(a.possible)} pts</span>
          <span class="stealth">· a {fixed(o.swing, decimals)}% swing on your grade</span>
        </div>
      </div>
      <div class="focus-needs stealth">
        {o.keep && (
          <span class="need" style={{ '--gc': o.keep.safe ? 'var(--g-a)' : letterColor(o.keep.letter) }}>
            {o.keep.safe
              ? `${o.keep.letter} is safe`
              : o.keep.feasible
                ? `Keep ${o.keep.letter}: ${fixed(o.keep.pct, 0)}%+`
                : `${o.keep.letter} at risk`}
          </span>
        )}
        {o.reach && (
          <span class="need" style={{ '--gc': letterColor(o.reach.letter) }}>
            {o.reach.pct === 0 ? `${o.reach.letter} locked in` : `${o.reach.letter}: ${fixed(o.reach.pct, 0)}%+`}
          </span>
        )}
      </div>
      <button class="btn btn-sm btn-ghost" onClick={() => tryScore(o.course.id, a.id, suggested)}>
        <IconWand /> Try it
      </button>
    </div>
  );
}
