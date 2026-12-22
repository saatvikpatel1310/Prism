import { useEffect } from 'preact/hooks';
import { fixed, letterColor } from '../../../lib/format';
import { courseGrade, gradeHistory, hasWhatIf, letterFor } from '../../../lib/grades';
import type { Course } from '../../../lib/types';
import { Delta } from '../../components/Delta';
import { IconExternal, IconMail, IconPin, IconPlus, IconUndo, IconUser, IconWand } from '../../components/icons';
import { TrendChart } from '../../components/TrendChart';
import { $editing, $settings, $whatIfs, letterOf, scaleOf, toast } from '../../state';
import { openClassic } from '../../sync';
import { resetWhatIf, setEditing, whatIfFor } from '../../whatif';
import { isTyping } from '../../shell/shortcuts';
import { AssignmentsPanel } from './AssignmentsPanel';
import { CategoryPanel } from './CategoryPanel';
import { GradePanel } from './GradePanel';
import { SolverPanel } from './SolverPanel';

/** Scrolls to and focuses the "add a what-if assignment" form. */
function focusAddForm() {
  const name = document.getElementById('prism-add-name');
  if (!name) return;
  name.closest('.add-row')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  name.focus({ preventScroll: true });
}

export function CoursePage({ course }: { course: Course }) {
  const editing = !!$editing.value[course.id];
  void $whatIfs.value; // subscribe: what-if edits re-render the page
  const whatIf = whatIfFor(course.id);
  const active = editing && hasWhatIf(whatIf);
  const decimals = $settings.value.decimals;
  const scale = scaleOf(course);
  const real = courseGrade(course);
  const pct = (active ? courseGrade(course, whatIf) : real).pct;
  const letter = active ? letterFor(pct, scale, course) : letterOf(course);
  const color = letterColor(letter, pct);
  const change = active && pct !== undefined && real.pct !== undefined ? pct - real.pct : undefined;

  const toggle = () => {
    setEditing(course.id, !editing);
    if (!editing) toast('What-if mode on. Nothing here changes StudentVUE.');
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        toggle();
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [editing, course.id]);

  if (!course.loaded) {
    return (
      <div class="page">
        <div class="course-head">
          <div>
            <h1>{course.name}</h1>
            <div class="course-meta">Loading assignments…</div>
          </div>
        </div>
        <div class="grid-2">
          <div class="card skeleton" style={{ height: '360px', borderRadius: 'var(--r-4)' }} />
          <div class="card skeleton" style={{ height: '360px', borderRadius: 'var(--r-4)' }} />
        </div>
      </div>
    );
  }

  const officialLetter = letterOf(course);
  return (
    <div key={course.id} class="page">
      <header class="course-head">
        <div style={{ minWidth: 0 }}>
          <div class="eyebrow">{course.period ? `Period ${course.period}` : 'Class'}</div>
          <h1>{course.name}</h1>
          <div class="course-meta">
            {course.teacher && (
              <span>
                <IconUser /> {course.teacher}
              </span>
            )}
            {course.room && (
              <span>
                <IconPin /> Room {course.room}
              </span>
            )}
            {course.email && (
              <a href={`mailto:${course.email}`}>
                <IconMail /> Email teacher
              </a>
            )}
            <span>{course.weighted ? 'Weighted categories' : 'Total points'}</span>
          </div>
        </div>
        <div class="course-actions">
          <button class="whatif-toggle" aria-pressed={editing} onClick={toggle} title="Toggle What-if mode (W)">
            <span class="track" />
            What-if
          </button>
          <button class="icon-btn" title="Open this class in classic StudentVUE" onClick={() => openClassic()}>
            <IconExternal />
          </button>
        </div>
      </header>

      {editing && (
        <div class="whatif-banner" style={{ '--gc': color }} role="status">
          <IconWand style={{ width: '18px', height: '18px', color: 'var(--accent)' }} />
          <span class="wb-label">What-if mode</span>
          {active ? (
            <span class="wb-flow">
              <span class="muted stealth">{fixed(real.pct, decimals)}%</span>
              <span class="muted">→</span>
              <span class="wb-to stealth">{fixed(pct, decimals)}%</span>
              <Delta value={change} decimals={decimals} />
              {letter !== officialLetter && (
                <span class="chip tone" style={{ '--gc': color }}>
                  {officialLetter ?? '–'} → {letter ?? '–'}
                </span>
              )}
            </span>
          ) : (
            <span class="muted">
              Edit any score, add assignments, or change category weights. StudentVUE never sees any of it.
            </span>
          )}
          <span style={{ flex: 1 }} />
          <button class="btn btn-sm btn-primary" onClick={focusAddForm} title="Add a what-if assignment">
            <IconPlus /> Add assignment
          </button>
          {active && (
            <button class="btn btn-sm" onClick={() => resetWhatIf(course.id)}>
              <IconUndo /> Reset
            </button>
          )}
          <button class="btn btn-sm btn-ghost" onClick={toggle}>
            Done
          </button>
        </div>
      )}

      {course.error && (
        <div class="banner" style={{ '--gc': 'var(--g-c)' }}>
          <span class="grow">
            StudentVUE didn’t return everything for this class ({course.error}). What you see may be incomplete.
          </span>
          <button class="btn btn-sm" onClick={() => openClassic()}>
            Open in StudentVUE
          </button>
        </div>
      )}

      <div class="grid-2">
        <GradePanel
          course={course}
          pct={pct}
          letter={letter}
          color={color}
          officialPct={course.pct}
          precise={real.precise}
          active={active}
          whatIf={editing ? whatIf : undefined}
        />
        <section class="card chart-panel" aria-labelledby="trend-h">
          <div class="panel-head">
            <h2 class="panel-title" id="trend-h">
              Grade over time
            </h2>
            <span class="panel-sub">Rebuilt from your graded work, day by day</span>
          </div>
          <TrendChart points={gradeHistory(course)} scale={scale} assignments={course.assignments} decimals={decimals} />
        </section>
      </div>
      <div class="grid-2b">
        <CategoryPanel course={course} whatIf={editing ? whatIf : undefined} editing={editing} />
        <SolverPanel course={course} whatIf={editing ? whatIf : undefined} currentPct={pct} />
      </div>
      <AssignmentsPanel course={course} whatIf={whatIf} editing={editing} />
    </div>
  );
}
