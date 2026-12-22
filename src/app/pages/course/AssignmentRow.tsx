import { useState } from 'preact/hooks';
import { compact, cx, fixed, pctColor, shortDate, signed } from '../../../lib/format';
import { breakdown, courseGrade, effectiveScore } from '../../../lib/grades';
import type { Assignment, AssignmentEdit, AssignmentStatus, Course, WhatIf } from '../../../lib/types';
import { IconEyeOff, IconUndo } from '../../components/icons';
import { isNew } from '../../sync';
import { editAssignment } from '../../whatif';
import { statusChip } from './AssignmentsPanel';
import { PossibleInput, ScoreInput } from './ScoreInputs';

const impactColor = (n: number | undefined) =>
  n === undefined || Math.abs(n) < 0.005 ? 'var(--text-3)' : n > 0 ? 'var(--g-a)' : 'var(--g-f)';

export function AssignmentRow({
  course,
  assignment: a,
  whatIf,
  editing,
  impact,
  decimals,
}: {
  course: Course;
  assignment: Assignment;
  whatIf: WhatIf;
  editing: boolean;
  impact: number | undefined;
  decimals: number;
}) {
  const [open, setOpen] = useState(false);
  const edit = editing ? whatIf.edits[a.id] : undefined;
  const score = effectiveScore(a, edit);
  const changed = !!edit;
  const pct =
    (score.counts || score.earned !== undefined) && score.possible ? ((score.earned ?? 0) / score.possible) * 100 : undefined;
  const color = a.status === 'missing' && !changed ? 'var(--g-f)' : score.earned === undefined ? undefined : pctColor(pct);

  // In what-if mode, an edited row shows the effect of the edit rather than of the original score.
  let shownImpact = impact;
  if (editing && changed) {
    const otherEdits = { ...whatIf.edits };
    delete otherEdits[a.id];
    const withEdit = courseGrade(course, whatIf).pct;
    const withoutEdit = courseGrade(course, { ...whatIf, edits: otherEdits }).pct;
    shownImpact = withEdit !== undefined && withoutEdit !== undefined ? withEdit - withoutEdit : undefined;
  }

  const commit = (next: AssignmentEdit) => {
    // An edit that puts everything back the way it was is no edit at all.
    const unchanged =
      (next.earned === undefined || next.earned === a.earned) &&
      (next.possible === undefined || next.possible === a.possible) &&
      !next.category;
    editAssignment(course.id, a.id, unchanged && a.counts === effectiveScore(a, next).counts ? undefined : next);
  };

  return (
    <div class={cx('arow', changed && 'changed', edit?.excluded && 'excluded')} style={{ '--gc': color }}>
      <span class="a-bar" />
      <div class="a-main">
        <button class="a-name a-name-btn" title={a.name} aria-expanded={open} onClick={() => setOpen(!open)}>
          {a.name}
        </button>
        <div class="a-sub">
          {a.category && <span>{a.category}</span>}
          {(a.date ?? a.due) && <span>· {shortDate(a.date ?? a.due)}</span>}
          {statusChip(a)}
          {a.extraCredit && (
            <span class="chip tone" style={{ '--gc': 'var(--g-a)' }}>
              Extra credit
            </span>
          )}
          {isNew(course.id, a) && <span class="chip new">New</span>}
          {changed && <span class="chip whatif">{edit?.excluded ? 'Removed' : 'Edited'}</span>}
        </div>
        {a.notes && <div class="a-note">“{a.notes}”</div>}
      </div>
      <div class="a-score stealth">
        {editing ? (
          <>
            <ScoreInput
              value={edit?.excluded ? undefined : score.earned}
              possible={score.possible}
              label={`Score for ${a.name}`}
              onCommit={(earned, possible) => {
                const next: AssignmentEdit = { ...(edit ?? {}) };
                // Clearing a real score means "pretend it isn't graded"; clearing a blank one means nothing.
                if (earned === undefined) {
                  if (a.earned === undefined) delete next.earned;
                  else next.earned = null;
                } else {
                  next.earned = earned;
                }
                if (possible !== undefined) next.possible = possible;
                delete next.excluded;
                commit(next);
              }}
            />
            <span class="of">/</span>
            <PossibleInput
              value={score.possible}
              label={`Points possible for ${a.name}`}
              onCommit={(possible) => {
                const next = { ...(edit ?? {}), possible };
                editAssignment(
                  course.id,
                  a.id,
                  possible === a.possible && next.earned === undefined && !next.excluded ? undefined : next,
                );
              }}
            />
          </>
        ) : a.earned !== undefined ? (
          <span>
            {compact(a.earned)}
            <span class="of">{a.possible ? ` / ${compact(a.possible)}` : ''}</span>
          </span>
        ) : (
          <span class="muted">{a.scoreText || (a.possible ? `— / ${compact(a.possible)}` : '—')}</span>
        )}
      </div>
      <div class="a-pct stealth">
        {pct !== undefined && !edit?.excluded ? `${fixed(pct, 1)}%` : a.extraCredit ? `+${compact(a.earned ?? 0)}` : '—'}
      </div>
      <div
        class="a-impact stealth"
        title="How much this assignment moves your overall grade"
        style={{ color: impactColor(shownImpact) }}
      >
        {shownImpact !== undefined ? signed(shownImpact, decimals) : ''}
      </div>
      {editing && (
        <div class="a-actions">
          {!a.counts && !changed && <span class="icon-btn" aria-hidden="true" />}
          {a.counts && !edit?.excluded && (
            <button
              class="icon-btn"
              title="Remove from grade (what-if)"
              aria-label={`Remove ${a.name} from grade`}
              onClick={() => editAssignment(course.id, a.id, { ...(edit ?? {}), excluded: true })}
            >
              <IconEyeOff />
            </button>
          )}
          {changed && (
            <button
              class="icon-btn"
              title="Undo change"
              aria-label={`Undo changes to ${a.name}`}
              onClick={() => editAssignment(course.id, a.id, undefined)}
            >
              <IconUndo />
            </button>
          )}
        </div>
      )}
      {open && <AssignmentDetail course={course} assignment={a} impact={impact} decimals={decimals} />}
    </div>
  );
}

const STATUS_NOTES: Partial<Record<AssignmentStatus, string>> = {
  missing: 'Counts as a zero until it’s turned in and graded.',
  excused: 'Excused: it doesn’t count either way.',
  nfg: 'Marked not for grading, so it doesn’t affect your grade.',
  dropped: 'Dropped by your teacher, so it doesn’t count.',
  ungraded: 'Not graded yet. Use What-if to try a score.',
};

/** The expanded view of an assignment: dates, what StudentVUE shows, and its effect on the category and grade. */
function AssignmentDetail({
  course,
  assignment: a,
  impact,
  decimals,
}: {
  course: Course;
  assignment: Assignment;
  impact: number | undefined;
  decimals: number;
}) {
  const findCategory = (w?: WhatIf) =>
    breakdown(course, w).categories.find((c) => c.name.toLowerCase() === a.category.toLowerCase());
  const category = findCategory();
  const categoryWithout = a.counts ? findCategory({ edits: { [a.id]: { excluded: true } }, added: [] }) : undefined;
  const note = STATUS_NOTES[a.status];

  return (
    <div class="a-detail">
      {note && <p>{note}</p>}
      <dl>
        {a.date && (
          <div>
            <dt>Date</dt>
            <dd>{shortDate(a.date, true)}</dd>
          </div>
        )}
        {a.due && a.due !== a.date && (
          <div>
            <dt>Due</dt>
            <dd>{shortDate(a.due, true)}</dd>
          </div>
        )}
        {a.scoreText && (
          <div>
            <dt>StudentVUE shows</dt>
            <dd>{a.scoreText}</dd>
          </div>
        )}
        {category && categoryWithout && category.pct !== undefined && (
          <div>
            <dt>{a.category} category</dt>
            <dd class="stealth">
              {categoryWithout.pct === undefined ? 'empty' : `${fixed(categoryWithout.pct, 1)}%`} → {fixed(category.pct, 1)}%
            </dd>
          </div>
        )}
        {impact !== undefined && (
          <div>
            <dt>Your grade</dt>
            <dd class="stealth" style={{ color: Math.abs(impact) < 0.005 ? undefined : impact > 0 ? 'var(--g-a)' : 'var(--g-f)' }}>
              {Math.abs(impact) < 0.005
                ? 'No change'
                : `${impact > 0 ? 'Raised' : 'Lowered'} it by ${fixed(Math.abs(impact), decimals)}%`}
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}
