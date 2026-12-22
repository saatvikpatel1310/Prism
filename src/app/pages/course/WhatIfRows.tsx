import { useState } from 'preact/hooks';
import { fixed, parseScoreInput, pctColor, signed } from '../../../lib/format';
import { breakdown, courseGrade } from '../../../lib/grades';
import type { Course } from '../../../lib/types';
import { IconPlus, IconTrash } from '../../components/icons';
import { $settings, $whatIfs } from '../../state';
import { addHypothetical, removeHypothetical, updateHypothetical, whatIfFor } from '../../whatif';
import { PossibleInput, ScoreInput } from './ScoreInputs';

/** A what-if-only assignment in the list, with its live effect on the grade. */
export function HypotheticalRow({ course, id }: { course: Course; id: string }) {
  void $whatIfs.value;
  const whatIf = whatIfFor(course.id);
  const item = whatIf.added.find((h) => h.id === id);
  if (!item) return null;

  const pct = item.earned !== null && item.possible ? (item.earned / item.possible) * 100 : undefined;
  const withIt = courseGrade(course, whatIf).pct;
  const withoutIt = courseGrade(course, { ...whatIf, added: whatIf.added.filter((h) => h.id !== id) }).pct;
  const impact = withIt !== undefined && withoutIt !== undefined && item.earned !== null ? withIt - withoutIt : undefined;

  return (
    <div class="arow hypo" style={{ '--gc': pct !== undefined ? pctColor(pct) : undefined }}>
      <span class="a-bar" />
      <div class="a-main">
        <div class="a-name">{item.name || 'Hypothetical assignment'}</div>
        <div class="a-sub">
          <span>{item.category}</span>
          <span class="chip whatif">What-if</span>
        </div>
      </div>
      <div class="a-score">
        <ScoreInput
          value={item.earned ?? undefined}
          possible={item.possible}
          label={`Score for ${item.name}`}
          onCommit={(earned, possible) =>
            updateHypothetical(course.id, id, { earned: earned ?? null, ...(possible !== undefined ? { possible } : {}) })
          }
        />
        <span class="of">/</span>
        <PossibleInput
          value={item.possible}
          label={`Points possible for ${item.name}`}
          onCommit={(possible) => updateHypothetical(course.id, id, { possible })}
        />
      </div>
      <div class="a-pct">{pct !== undefined ? `${fixed(pct, 1)}%` : '—'}</div>
      <div
        class="a-impact"
        style={{
          color:
            impact === undefined || Math.abs(impact) < 0.005 ? 'var(--text-3)' : impact > 0 ? 'var(--g-a)' : 'var(--g-f)',
        }}
      >
        {impact !== undefined ? signed(impact, $settings.value.decimals) : ''}
      </div>
      <div class="a-actions">
        <button
          class="icon-btn"
          title="Delete hypothetical"
          aria-label={`Delete ${item.name}`}
          onClick={() => removeHypothetical(course.id, id)}
        >
          <IconTrash />
        </button>
      </div>
    </div>
  );
}

/** The "add a what-if assignment" form at the top of the list in what-if mode. */
export function AddAssignmentForm({ course }: { course: Course }) {
  const categories = breakdown(course).categories.filter((c) => (course.weighted ? c.weight > 0 : true));
  const [name, setName] = useState('');
  const [category, setCategory] = useState(categories[0]?.name ?? 'Assignment');
  const [score, setScore] = useState('');
  const [outOf, setOutOf] = useState('100');

  return (
    <form
      class="add-row"
      onSubmit={(e) => {
        e.preventDefault();
        const possible = parseFloat(outOf);
        if (!(possible >= 0)) return;
        const parsed = parseScoreInput(score, possible);
        addHypothetical(course.id, {
          name: name.trim() || `What-if ${category}`,
          category,
          earned: parsed?.earned ?? null,
          possible,
        });
        setName('');
        setScore('');
        document.getElementById('prism-add-name')?.focus({ preventScroll: true });
      }}
    >
      <label class="field">
        <span>New assignment</span>
        <input
          id="prism-add-name"
          class="input"
          placeholder="e.g. Unit 5 Test"
          value={name}
          onInput={(e) => setName(e.currentTarget.value)}
        />
      </label>
      <label class="field">
        <span>Category</span>
        <select class="select" value={category} onChange={(e) => setCategory(e.currentTarget.value)}>
          {categories.map((c) => (
            <option key={c.name} value={c.name}>
              {c.name}
            </option>
          ))}
          {!categories.length && <option value="Assignment">Assignment</option>}
        </select>
      </label>
      <label class="field">
        <span>Score</span>
        <input
          class="input num"
          inputMode="decimal"
          placeholder="e.g. 45"
          value={score}
          onInput={(e) => setScore(e.currentTarget.value)}
        />
      </label>
      <label class="field">
        <span>Out of</span>
        <input class="input num" inputMode="decimal" value={outOf} onInput={(e) => setOutOf(e.currentTarget.value)} />
      </label>
      <button class="btn btn-primary" type="submit">
        <IconPlus /> Add
      </button>
    </form>
  );
}
