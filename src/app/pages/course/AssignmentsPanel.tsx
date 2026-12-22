import { useMemo, useState } from 'preact/hooks';
import { assignmentPct, cx } from '../../../lib/format';
import { assignmentImpacts } from '../../../lib/grades';
import type { Assignment, AssignmentStatus, Course, WhatIf } from '../../../lib/types';
import { IconSearch } from '../../components/icons';
import { $settings } from '../../state';
import { AssignmentRow } from './AssignmentRow';
import { AddAssignmentForm, HypotheticalRow } from './WhatIfRows';

type Filter = 'all' | 'graded' | 'missing' | 'upcoming' | 'other';
type Sort = 'new' | 'old' | 'low' | 'impact';

const OTHER: AssignmentStatus[] = ['excused', 'nfg', 'dropped'];

const FILTERS: [Filter, string][] = [
  ['all', 'All'],
  ['graded', 'Graded'],
  ['missing', 'Missing'],
  ['upcoming', 'Not graded'],
  ['other', 'Excused & other'],
];

function matches(a: Assignment, filter: Filter): boolean {
  switch (filter) {
    case 'graded':
      return a.status === 'graded';
    case 'missing':
      return a.status === 'missing';
    case 'upcoming':
      return a.status === 'ungraded';
    case 'other':
      return OTHER.includes(a.status);
    default:
      return true;
  }
}

export function statusChip(a: Assignment) {
  switch (a.status) {
    case 'missing':
      return (
        <span class="chip tone" style={{ '--gc': 'var(--g-f)' }}>
          Missing
        </span>
      );
    case 'excused':
      return <span class="chip">Excused</span>;
    case 'nfg':
      return <span class="chip">Not for grading</span>;
    case 'dropped':
      return <span class="chip">Dropped</span>;
    case 'ungraded':
      return <span class="chip">Not graded</span>;
    default:
      return null;
  }
}

/** Every assignment, searchable, filterable and sortable, with each one's impact on the grade. */
export function AssignmentsPanel({ course, whatIf, editing }: { course: Course; whatIf: WhatIf; editing: boolean }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('new');
  const decimals = $settings.value.decimals;
  const impacts = useMemo(() => assignmentImpacts(course), [course]);

  const counts: Record<Filter, number> = {
    all: course.assignments.length,
    graded: course.assignments.filter((a) => matches(a, 'graded')).length,
    missing: course.assignments.filter((a) => matches(a, 'missing')).length,
    upcoming: course.assignments.filter((a) => matches(a, 'upcoming')).length,
    other: course.assignments.filter((a) => matches(a, 'other')).length,
  };

  const q = query.toLowerCase();
  let list = course.assignments.filter(
    (a) => matches(a, filter) && (!q || `${a.name} ${a.category} ${a.notes ?? ''}`.toLowerCase().includes(q)),
  );
  const when = (a: Assignment) => a.date ?? a.due ?? 0;
  if (sort === 'new') list = [...list].sort((a, b) => when(b) - when(a));
  if (sort === 'old') list = [...list].sort((a, b) => when(a) - when(b));
  if (sort === 'low') list = [...list].sort((a, b) => (assignmentPct(a) ?? 999) - (assignmentPct(b) ?? 999));
  if (sort === 'impact') {
    list = [...list].sort((a, b) => Math.abs(impacts.get(b.id) ?? 0) - Math.abs(impacts.get(a.id) ?? 0));
  }

  return (
    <section class="card panel" style={{ marginTop: 'var(--s-4)' }} aria-labelledby="asg-h">
      <div class="panel-head">
        <h2 class="panel-title" id="asg-h">
          Assignments
        </h2>
        <span class="panel-sub">{course.assignments.length} total</span>
      </div>
      {editing && <AddAssignmentForm course={course} />}
      <div class="toolbar">
        <div class="searchbox">
          <IconSearch />
          <input
            class="input"
            placeholder="Search assignments"
            aria-label="Search assignments"
            value={query}
            onInput={(e) => setQuery(e.currentTarget.value)}
          />
        </div>
        <div class="seg" role="group" aria-label="Filter">
          {FILTERS.filter(([key]) => key === 'all' || counts[key] > 0).map(([key, label]) => (
            <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
              {label} <span class="muted">{counts[key]}</span>
            </button>
          ))}
        </div>
        <select
          class="select"
          style={{ marginLeft: 'auto' }}
          aria-label="Sort"
          value={sort}
          onChange={(e) => setSort(e.currentTarget.value as Sort)}
        >
          <option value="new">Newest first</option>
          <option value="old">Oldest first</option>
          <option value="low">Lowest score</option>
          <option value="impact">Biggest impact</option>
        </select>
      </div>
      <div class={cx('alist', editing && 'editing')}>
        {editing && whatIf.added.map((h) => <HypotheticalRow key={h.id} course={course} id={h.id} />)}
        {list.map((a) => (
          <AssignmentRow
            key={a.id}
            course={course}
            assignment={a}
            whatIf={whatIf}
            editing={editing}
            impact={impacts.get(a.id)}
            decimals={decimals}
          />
        ))}
        {list.length === 0 && !(editing && whatIf.added.length) && (
          <div class="empty">
            <b>No assignments match</b>
            <span>Try a different filter or search.</span>
          </div>
        )}
      </div>
    </section>
  );
}
