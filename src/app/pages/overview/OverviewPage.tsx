import { assignmentPct, compact, fixed, greeting, pctColor, relativeDay } from '../../../lib/format';
import { currentPct } from '../../../lib/grades';
import { computeGpa } from '../../../lib/gpa';
import type { Assignment, Course } from '../../../lib/types';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { IconCheck, IconSparkle } from '../../components/icons';
import { $courses, $gradebook, $settings, $status, gpaEntry, navigate } from '../../state';
import { isNew, markAllSeen } from '../../sync';
import { CourseCard } from './CourseCard';
import { Digest } from './Digest';
import { BestMove, Insights } from './Insights';
import { Spectrum } from './Spectrum';
import { Welcome } from './Welcome';

export interface Item {
  course: Course;
  assignment: Assignment;
}

const when = (a: Assignment) => a.date ?? a.due;

/** The home page: GPA, every class at a glance, what's new, and what to do next. */
export function OverviewPage() {
  const gradebook = $gradebook.value!;
  const all = $courses.value;
  const loaded = all.filter((c) => c.loaded && !c.error);
  const graded = loaded.filter((c) => currentPct(c) !== undefined);
  const gpa = computeGpa(graded.map(gpaEntry), $settings.value.gpa);
  const average = graded.length ? graded.reduce((sum, c) => sum + (currentPct(c) ?? 0), 0) / graded.length : undefined;

  const recent: Item[] = loaded
    .flatMap((course) =>
      course.assignments
        .filter((a) => a.status !== 'ungraded' && a.status !== 'excused' && when(a))
        .map((assignment) => ({ course, assignment })),
    )
    .sort((x, y) => (when(y.assignment) ?? 0) - (when(x.assignment) ?? 0));
  const newCount = recent.filter(({ course, assignment }) => isNew(course.id, assignment)).length;

  const missing: Item[] = loaded.flatMap((course) =>
    course.assignments.filter((a) => a.status === 'missing').map((assignment) => ({ course, assignment })),
  );
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const upcoming: Item[] = loaded
    .flatMap((course) =>
      course.assignments
        .filter((a) => a.status === 'ungraded' && (a.due ?? a.date ?? 0) >= today.getTime())
        .map((assignment) => ({ course, assignment })),
    )
    .sort((x, y) => (x.assignment.due ?? x.assignment.date ?? 0) - (y.assignment.due ?? y.assignment.date ?? 0));

  const period = gradebook.periods[gradebook.periodIndex];
  const missingClasses = new Set(missing.map((m) => m.course.id)).size;

  return (
    <div class="page">
      <header class="hello">
        <div>
          <h1>
            {greeting()}, <em>{gradebook.student.firstName || 'there'}</em>.
          </h1>
          <p class="hello-sub">
            {period ? period.name : 'Your grades'} · {all.length} {all.length === 1 ? 'class' : 'classes'}
            {newCount > 0 ? ` · ${newCount} new ${newCount === 1 ? 'grade' : 'grades'} since your last visit` : ''}
          </p>
        </div>
      </header>

      {!$settings.value.welcomed && <Welcome />}
      <Digest list={loaded} />

      <section class="hero" aria-label="Summary">
        <div class="card gpa-card">
          <div class="eyebrow">Weighted GPA · {period?.name ?? 'This term'}</div>
          <div class="gpa-row">
            <div>
              <div class="gpa-big stealth">
                <AnimatedNumber value={gpa.weighted} decimals={2} id="gpa-w" />
              </div>
            </div>
            <div>
              <div class="gpa-mid stealth">
                <AnimatedNumber value={gpa.unweighted} decimals={2} id="gpa-u" />
              </div>
              <div class="gpa-label">Unweighted</div>
            </div>
            <div>
              <div class="gpa-mid stealth">
                <AnimatedNumber value={average} decimals={1} id="avg" />
              </div>
              <div class="gpa-label">Average %</div>
            </div>
          </div>
          <Spectrum list={all} />
        </div>
        <div class="stats">
          <button
            class="card stat"
            onClick={() => newCount && markAllSeen()}
            title={newCount ? 'Mark all as seen' : undefined}
            disabled={!newCount}
            style={{ cursor: newCount ? 'pointer' : 'default' }}
          >
            <span class="eyebrow">New grades</span>
            <span class="stat-value" style={{ color: newCount ? 'var(--accent)' : undefined }}>
              {newCount}
            </span>
            <span class="stat-note">{newCount ? 'Click to mark all as seen' : 'You’re all caught up'}</span>
          </button>
          <button class="card stat" onClick={() => navigate({ name: 'focus' })}>
            <span class="eyebrow">Missing</span>
            <span class="stat-value" style={{ color: missing.length ? 'var(--g-f)' : undefined }}>
              {missing.length}
            </span>
            <span class="stat-note">
              {missing.length ? `Across ${missingClasses} ${missingClasses === 1 ? 'class' : 'classes'}` : 'Nothing missing'}
            </span>
          </button>
          <button class="card stat" onClick={() => navigate({ name: 'focus' })}>
            <span class="eyebrow">Upcoming</span>
            <span class="stat-value">{upcoming.length}</span>
            <span class="stat-note">
              {upcoming[0]
                ? `Next: ${relativeDay(upcoming[0].assignment.due ?? upcoming[0].assignment.date)}`
                : 'No assignments posted ahead'}
            </span>
          </button>
          <BestMove />
        </div>
      </section>

      <div class="section-head">
        <h2>Classes</h2>
        {$status.value === 'ready' && loaded.length < all.length && (
          <span class="muted">Loading {all.length - loaded.length} more…</span>
        )}
      </div>
      <div class="courses">
        {all.map((course, index) => (
          <CourseCard key={course.id} course={course} index={index} />
        ))}
      </div>

      <div class="split">
        <section class="card panel" aria-labelledby="recent-h">
          <div class="panel-head">
            <h3 class="panel-title" id="recent-h">
              Recent grades
            </h3>
            {newCount > 0 && (
              <button class="btn btn-ghost btn-sm" style={{ marginLeft: 'auto' }} onClick={markAllSeen}>
                <IconCheck /> Mark all seen
              </button>
            )}
          </div>
          {recent.length === 0 ? (
            <div class="empty">
              <IconSparkle />
              <b>No graded work yet</b>
              <span>Grades show up here as soon as teachers post them.</span>
            </div>
          ) : (
            <ul class="feed">
              {recent.slice(0, 8).map(({ course, assignment }) => (
                <FeedRow key={course.id + assignment.id} course={course} assignment={assignment} />
              ))}
            </ul>
          )}
        </section>
        <section class="card panel" aria-labelledby="insights-h">
          <div class="panel-head">
            <h3 class="panel-title" id="insights-h">
              Insights
            </h3>
            <button class="btn btn-ghost btn-sm" style={{ marginLeft: 'auto' }} onClick={() => navigate({ name: 'focus' })}>
              Open Focus →
            </button>
          </div>
          <Insights list={loaded} missing={missing} upcoming={upcoming} />
        </section>
      </div>
    </div>
  );
}

function FeedRow({ course, assignment: a }: Item) {
  const pct = assignmentPct(a);
  const color = a.status === 'missing' ? 'var(--g-f)' : pctColor(pct);
  return (
    <li>
      <button class="feed-row" style={{ '--gc': color }} onClick={() => navigate({ name: 'course', id: course.id })}>
        <span class="feed-bar" />
        <span style={{ minWidth: 0 }}>
          <span class="feed-name" style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.name}</span>
            {isNew(course.id, a) && <span class="chip new">New</span>}
          </span>
          <span class="feed-sub" style={{ display: 'block' }}>
            {course.name} · {relativeDay(a.date ?? a.due)}
          </span>
        </span>
        <span class="feed-score stealth">
          <b>
            {a.status === 'missing'
              ? 'Missing'
              : pct !== undefined
                ? `${fixed(pct, 1)}%`
                : a.extraCredit
                  ? 'Extra'
                  : a.scoreText || '—'}
          </b>
          <span>
            {a.earned !== undefined ? `${compact(a.earned)}${a.possible ? ` / ${compact(a.possible)}` : ''}` : a.scoreText}
          </span>
        </span>
      </button>
    </li>
  );
}
