import { compact, fixed, letterColor, uid } from '../../lib/format';
import { currentPct } from '../../lib/grades';
import { computeGpa, gradePoints, LEVEL_LABELS, LEVELS, weightedPoints, type CourseLevel } from '../../lib/gpa';
import { AnimatedNumber } from '../components/AnimatedNumber';
import { NumberField, Switch } from '../components/controls';
import { IconPlus, IconTrash, IconUndo, IconWand } from '../components/icons';
import {
  $courses,
  $coursesWithWhatIf,
  $gpaData,
  $gradebook,
  $settings,
  gpaEntry,
  navigate,
  scaleOf,
  updateGpaCourse,
  updateGpaData,
  updateGpaSettings,
  updateSettings,
  updateTerm,
} from '../state';

const ALL_LETTERS = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'D-', 'F'];
const BOOSTED = ['honors', 'ap', 'ib', 'de'] as const;

/** GPA for this term, per-class letter/level/credit overrides, past terms, and the scale rules. */
export function GpaPage() {
  const gradebook = $gradebook.value!;
  const settings = $settings.value.gpa;
  const data = $gpaData.value;
  const courses = $courses.value.filter((c) => c.loaded);
  const rows = courses.map((course) => ({ course, ...gpaEntry(course) }));
  const term = computeGpa(rows, settings);
  const letters = [...new Set([...scaleOf(courses[0]).map((c) => c.letter), ...ALL_LETTERS])].filter(
    (l) => gradePoints(l, settings) !== undefined,
  );

  // Cumulative: credit-weighted blend of past terms and this one.
  const pastTerms = data.terms.filter((t) => (t.credits ?? 0) > 0 && (t.unweighted !== null || t.weighted !== null));
  let cumulativeUnweighted: number | undefined;
  let cumulativeWeighted: number | undefined;
  if (pastTerms.length && term.credits > 0) {
    const credits = pastTerms.reduce((sum, t) => sum + (t.credits ?? 0), 0) + term.credits;
    cumulativeUnweighted =
      (pastTerms.reduce((sum, t) => sum + (t.unweighted ?? t.weighted ?? 0) * (t.credits ?? 0), 0) +
        (term.unweighted ?? 0) * term.credits) /
      credits;
    cumulativeWeighted =
      (pastTerms.reduce((sum, t) => sum + (t.weighted ?? t.unweighted ?? 0) * (t.credits ?? 0), 0) +
        (term.weighted ?? 0) * term.credits) /
      credits;
  }
  const anyOverridden = rows.some((r) => r.overridden);

  return (
    <div class="page">
      <header class="course-head">
        <div>
          <div class="eyebrow">{gradebook.periods[gradebook.periodIndex]?.name ?? 'This term'}</div>
          <h1>GPA</h1>
          <div class="course-meta">
            <span>Based on your current grades. Set a different letter for any class to see what your GPA would be.</span>
          </div>
        </div>
      </header>

      <div class="gpa-hero">
        <div class="card gpa-tile">
          <div class="eyebrow">Weighted</div>
          <div class="gpa-big stealth">
            <AnimatedNumber value={term.weighted} id="gpa-w" />
          </div>
          <div class="gpa-label">
            Honors +{compact(settings.boost.honors)}, AP/IB/DE +{compact(settings.boost.ap)}
          </div>
        </div>
        <div class="card gpa-tile">
          <div class="eyebrow">Unweighted</div>
          <div class="gpa-big stealth">
            <AnimatedNumber value={term.unweighted} id="gpa-u" />
          </div>
          <div class="gpa-label">
            {settings.plusMinus ? `4.0 scale with +/−${settings.aPlus43 ? ', A+ = 4.3' : ''}` : 'Straight 4.0 scale'}
          </div>
        </div>
        <div class="card gpa-tile">
          <div class="eyebrow">Cumulative (estimate)</div>
          <div class="gpa-big stealth">
            {cumulativeWeighted !== undefined ? (
              <AnimatedNumber value={cumulativeWeighted} id="gpa-cum" />
            ) : (
              <span class="muted">—</span>
            )}
          </div>
          <div class="gpa-label">
            {cumulativeUnweighted !== undefined
              ? `${compact(cumulativeUnweighted, 2)} unweighted · ${pastTerms.length} past ${pastTerms.length === 1 ? 'term' : 'terms'}`
              : 'Add past terms below to estimate it'}
          </div>
        </div>
      </div>

      {$coursesWithWhatIf.value.length > 0 && (
        <div class="banner" style={{ '--gc': 'var(--accent)' }}>
          <IconWand />
          <span class="grow">
            You have what-if changes in {$coursesWithWhatIf.value.map((c) => c.name).join(', ')}. Count them to see your
            projected GPA.
          </span>
          <label class="switch">
            <span>Use what-if grades</span>
            <input
              type="checkbox"
              checked={$settings.value.gpaWhatIf}
              onChange={(e) => updateSettings({ gpaWhatIf: e.currentTarget.checked })}
            />
            <span class="track" />
          </label>
        </div>
      )}

      <section class="card panel" aria-labelledby="gpa-classes">
        <div class="panel-head">
          <h2 class="panel-title" id="gpa-classes">
            Classes this term
          </h2>
          <span class="panel-sub">Course levels are detected from class names. Change any that are wrong.</span>
          {anyOverridden && (
            <button
              class="btn btn-sm btn-ghost"
              style={{ marginLeft: 'auto' }}
              onClick={() => rows.forEach((r) => r.overridden && updateGpaCourse(r.course.name, { letter: undefined }))}
            >
              <IconUndo /> Reset letters
            </button>
          )}
        </div>
        <div class="table-scroll">
          <table class="table">
            <thead>
              <tr>
                <th>Class</th>
                <th>Grade</th>
                <th>Letter</th>
                <th>Level</th>
                <th class="r">Credits</th>
                <th class="r">Unweighted</th>
                <th class="r">Weighted</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ course, level, credits, letter, official, overridden, whatIf }) => {
                const unweighted = level === 'exclude' ? undefined : gradePoints(letter, settings);
                const weighted = level === 'exclude' ? undefined : weightedPoints(letter, level, settings);
                const pct = currentPct(course);
                return (
                  <tr key={course.id}>
                    <td style={{ minWidth: '180px' }}>
                      <button
                        class="dim"
                        style={{ fontWeight: 600, color: 'var(--text)' }}
                        onClick={() => navigate({ name: 'course', id: course.id })}
                      >
                        {course.name}
                      </button>
                    </td>
                    <td class="num stealth" style={{ color: letterColor(official, pct) }}>
                      {pct !== undefined ? `${fixed(pct, 1)}%` : '—'}
                    </td>
                    <td>
                      <select
                        class="select"
                        aria-label={`Letter for ${course.name}`}
                        style={{
                          color: letterColor(letter),
                          fontWeight: 600,
                          borderStyle: overridden || whatIf ? 'dashed' : undefined,
                          borderColor: overridden || whatIf ? 'var(--accent)' : undefined,
                        }}
                        title={whatIf ? 'From your what-if changes' : undefined}
                        value={letter ?? ''}
                        onChange={(e) => {
                          const value = e.currentTarget.value;
                          updateGpaCourse(course.name, { letter: value && value !== official ? value : undefined });
                        }}
                      >
                        {!letter && <option value="">—</option>}
                        {letters.map((l) => (
                          <option key={l} value={l}>
                            {l}
                            {l === official ? ' (current)' : ''}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <select
                        class="select"
                        aria-label={`Level for ${course.name}`}
                        value={level}
                        onChange={(e) => updateGpaCourse(course.name, { level: e.currentTarget.value as CourseLevel })}
                      >
                        {LEVELS.map((l) => (
                          <option key={l} value={l}>
                            {LEVEL_LABELS[l]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td class="r">
                      <input
                        class="input num"
                        type="number"
                        min="0"
                        step="0.25"
                        aria-label={`Credits for ${course.name}`}
                        value={credits}
                        onInput={(e) => {
                          const n = parseFloat(e.currentTarget.value);
                          if (Number.isFinite(n) && n >= 0) updateGpaCourse(course.name, { credits: n });
                        }}
                      />
                    </td>
                    <td class="r num stealth">{unweighted !== undefined ? compact(unweighted, 2) : '—'}</td>
                    <td class="r num stealth">{weighted !== undefined ? compact(weighted, 2) : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <div class="grid-2b" style={{ alignItems: 'start' }}>
        <section class="card panel" aria-labelledby="past-h">
          <div class="panel-head">
            <h2 class="panel-title" id="past-h">
              Past terms
            </h2>
            <span class="panel-sub">From your report cards or transcript</span>
          </div>
          <div class="terms">
            {data.terms.length > 0 && (
              <div class="term-row eyebrow" aria-hidden="true">
                <span>Term</span>
                <span>Unweighted</span>
                <span>Weighted</span>
                <span>Credits</span>
                <span />
              </div>
            )}
            {data.terms.map((t) => (
              <div key={t.id} class="term-row">
                <input
                  class="input"
                  aria-label="Term name"
                  value={t.name}
                  onInput={(e) => updateTerm(t.id, { name: e.currentTarget.value })}
                />
                <NumberField value={t.unweighted} label="Unweighted GPA" onChange={(unweighted) => updateTerm(t.id, { unweighted })} />
                <NumberField value={t.weighted} label="Weighted GPA" onChange={(weighted) => updateTerm(t.id, { weighted })} />
                <NumberField value={t.credits} label="Credits" onChange={(credits) => updateTerm(t.id, { credits })} />
                <button
                  class="icon-btn"
                  aria-label={`Delete ${t.name}`}
                  onClick={() => updateGpaData({ terms: data.terms.filter((x) => x.id !== t.id) })}
                >
                  <IconTrash />
                </button>
              </div>
            ))}
            <div>
              <button
                class="btn btn-sm"
                onClick={() =>
                  updateGpaData({
                    terms: [
                      ...data.terms,
                      { id: uid(), name: `Term ${data.terms.length + 1}`, unweighted: null, weighted: null, credits: 3 },
                    ],
                  })
                }
              >
                <IconPlus /> Add a past term
              </button>
            </div>
          </div>
        </section>

        <section class="card panel" aria-labelledby="scale-h">
          <div class="panel-head">
            <h2 class="panel-title" id="scale-h">
              GPA scale
            </h2>
          </div>
          <div class="setting">
            <div class="setting-text">
              <div class="setting-title">Plus/minus grades</div>
              <div class="setting-desc">A− = 3.7, B+ = 3.3, and so on</div>
            </div>
            <Switch checked={settings.plusMinus} onChange={(plusMinus) => updateGpaSettings({ plusMinus })} label="Plus/minus grades" />
          </div>
          <div class="setting">
            <div class="setting-text">
              <div class="setting-title">A+ counts as 4.3</div>
            </div>
            <Switch checked={settings.aPlus43} onChange={(aPlus43) => updateGpaSettings({ aPlus43 })} label="A+ counts as 4.3" />
          </div>
          {BOOSTED.map((level) => (
            <div key={level} class="setting">
              <div class="setting-text">
                <div class="setting-title">{LEVEL_LABELS[level]} bonus</div>
              </div>
              <NumberField
                value={settings.boost[level]}
                label={`${LEVEL_LABELS[level]} bonus`}
                step="0.5"
                onChange={(n) => updateGpaSettings({ boost: { ...settings.boost, [level]: n ?? 0 } })}
              />
            </div>
          ))}
          <div class="setting">
            <div class="setting-text">
              <div class="setting-title">Default credits per class</div>
            </div>
            <NumberField
              value={data.defaultCredits}
              label="Default credits"
              step="0.25"
              onChange={(n) => updateGpaData({ defaultCredits: n && n > 0 ? n : 1 })}
            />
          </div>
        </section>
      </div>
    </div>
  );
}
