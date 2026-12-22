import { compact, fixed, letterColor, relativeDayInline, withArticle } from '../../../lib/format';
import { focusItems } from '../../../lib/forecast';
import { currentPct, letterStanding } from '../../../lib/grades';
import type { Course } from '../../../lib/types';
import { IconAlert, IconCalendar, IconClock, IconFlag, IconSparkle, IconTarget, type Icon } from '../../components/icons';
import { $courses, $settings, navigate, scaleOf } from '../../state';
import type { Item } from './OverviewPage';

interface Insight {
  key: string;
  icon: Icon;
  color: string;
  title: string;
  text: string;
  course: Course;
}

const DAY = 864e5;

/** Up to six short, actionable observations: missing work, near-cutoff classes, what's due soon. */
export function Insights({ list, missing, upcoming }: { list: Course[]; missing: Item[]; upcoming: Item[] }) {
  const insights: Insight[] = [];

  const missingByCourse = new Map<string, { course: Course; n: number }>();
  for (const { course } of missing) {
    missingByCourse.set(course.id, { course, n: (missingByCourse.get(course.id)?.n ?? 0) + 1 });
  }
  for (const { course, n } of missingByCourse.values()) {
    insights.push({
      key: `m${course.id}`,
      icon: IconAlert,
      color: 'var(--g-f)',
      title: `${n} missing in ${course.name}`,
      text: 'Turning these in is the fastest way to raise your grade. Try it in What-if.',
      course,
    });
  }

  for (const course of list) {
    const standing = letterStanding(currentPct(course), scaleOf(course), course);
    if (standing.next && standing.next.gap > 0 && standing.next.gap <= 1.5) {
      insights.push({
        key: `n${course.id}`,
        icon: IconTarget,
        color: letterColor(standing.next.letter),
        title: `${fixed(standing.next.gap, 2)}% from ${withArticle(standing.next.letter)} in ${course.name}`,
        text: 'Close enough to reach. See exactly what you need.',
        course,
      });
    }
    if (standing.prev && standing.prev.cushion <= 1) {
      insights.push({
        key: `p${course.id}`,
        icon: IconFlag,
        color: 'var(--g-c)',
        title: `Only ${fixed(standing.prev.cushion, 2)}% above ${withArticle(standing.prev.letter)} in ${course.name}`,
        text: 'One low score could drop the letter. Check what you can afford.',
        course,
      });
    }
  }

  for (const { course, assignment: a } of upcoming.slice(0, 3)) {
    insights.push({
      key: `u${course.id}${a.id}`,
      icon: a.due && a.due - Date.now() < 3 * DAY ? IconClock : IconCalendar,
      color: 'var(--g-b)',
      title: a.name,
      text: `${course.name} · due ${relativeDayInline(a.due ?? a.date)}${a.possible ? ` · ${compact(a.possible)} pts` : ''}`,
      course,
    });
  }

  if (!insights.length) {
    return (
      <div class="empty">
        <IconSparkle />
        <b>Everything looks on track</b>
        <span>No missing work and no grades near a cutoff.</span>
      </div>
    );
  }

  return (
    <div>
      {insights.slice(0, 6).map((i) => (
        <button
          key={i.key}
          class="insight"
          style={{ '--gc': i.color }}
          onClick={() => navigate({ name: 'course', id: i.course.id })}
        >
          <span class="insight-icon">
            <i.icon />
          </span>
          <span>
            <div class="insight-title">{i.title}</div>
            <div class="insight-text">{i.text}</div>
          </span>
        </button>
      ))}
    </div>
  );
}

/** The single highest-value thing to do right now, in one tile. */
export function BestMove() {
  const { missing, upcoming, edge } = focusItems($courses.value, $settings.value.scale);
  const decimals = $settings.value.decimals;
  const topMissing = missing[0];
  const hardestKeep = upcoming
    .filter((o) => o.keep && !o.keep.safe && o.keep.feasible)
    .sort((a, b) => b.keep!.pct - a.keep!.pct)[0];

  let value = '✓';
  let color = 'var(--g-a)';
  let note = 'Nothing urgent. Nice.';
  if (topMissing) {
    value = `+${fixed(topMissing.full, decimals <= 1 ? decimals : 1)}%`;
    note = `Turn in ${topMissing.assignment.name} (${topMissing.course.name})`;
  } else if (hardestKeep?.keep) {
    value = `${fixed(hardestKeep.keep.pct, 0)}%`;
    color = letterColor(hardestKeep.keep.letter);
    note = `on ${hardestKeep.assignment.name} keeps your ${hardestKeep.keep.letter} in ${hardestKeep.course.name}`;
  } else if (edge[0]) {
    const e = edge[0];
    value = `${fixed(e.gap, 2)}%`;
    color = e.kind === 'next' ? letterColor(e.letter) : 'var(--g-c)';
    note = e.kind === 'next' ? `to ${withArticle(e.letter)} in ${e.course.name}` : `above ${withArticle(e.letter)} in ${e.course.name}`;
  }

  return (
    <button class="card stat best-move" onClick={() => navigate({ name: 'focus' })}>
      <span class="eyebrow">Best next move</span>
      <span class="stat-value stealth" style={{ color }}>
        {value}
      </span>
      <span class="stat-note best-note">{note}</span>
    </button>
  );
}
