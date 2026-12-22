import { useMemo, useState } from 'preact/hooks';
import { compact, fixed, letterColor, pctColor } from '../../../lib/format';
import { projectRemaining, ungradedWithPoints } from '../../../lib/forecast';
import { breakdown, cutoffFor, finalExamNeeded, letterFor, letterStanding, scoreNeeded } from '../../../lib/grades';
import type { Course, WhatIf } from '../../../lib/types';
import { $settings, scaleOf } from '../../state';

type Mode = 'next' | 'final' | 'rest';

interface Answer {
  big: string;
  text: string;
  color: string;
}

/**
 * "What do I need?": the score needed on the next assignment, on the final,
 * or the grade if everything still ungraded averages a given score.
 */
export function SolverPanel({
  course,
  whatIf,
  currentPct,
}: {
  course: Course;
  whatIf: WhatIf | undefined;
  currentPct: number | undefined;
}) {
  const [mode, setMode] = useState<Mode>('next');
  const [average, setAverage] = useState(90);
  const scale = scaleOf(course);
  const decimals = $settings.value.decimals;
  const targets = scale.filter((c) => c.min > 0).slice(0, 6);
  const categories = breakdown(course).categories.filter((c) => (course.weighted ? c.weight > 0 : true));

  // Default target: the next letter up, so the first answer is the useful one.
  const initialTarget = useMemo(() => {
    const standing = letterStanding(currentPct, scale, course);
    return standing.next?.letter ?? standing.letter ?? targets[0]?.letter ?? 'A';
  }, [course.id]);
  const [targetLetter, setTargetLetter] = useState(initialTarget);
  const [customTarget, setCustomTarget] = useState('');
  const [category, setCategory] = useState(
    () => (categories.find((c) => /test|exam|assess|summative|major/i.test(c.name)) ?? categories[0])?.name ?? '',
  );
  const [worth, setWorth] = useState('100');
  const [finalWeight, setFinalWeight] = useState('20');
  const [currentOverride, setCurrentOverride] = useState('');

  const cutoff = scale.find((c) => c.letter === targetLetter);
  const target = customTarget.trim() ? parseFloat(customTarget) : cutoff ? cutoffFor(course, cutoff.min) : NaN;
  const points = parseFloat(worth);

  let answer: Answer | null = null;
  if (mode === 'next') {
    if (Number.isFinite(target) && points > 0 && category) {
      const need = scoreNeeded(course, whatIf, category, points, target);
      if (!need) {
        answer = { big: '—', text: 'Add some graded work first.', color: 'var(--text-3)' };
      } else if (need.guaranteed) {
        answer = {
          big: 'Already there',
          text: `Even a 0 keeps you at ${fixed(need.min, decimals)}%. You’re locked in for this assignment.`,
          color: 'var(--g-a)',
        };
      } else if (need.feasible) {
        answer = {
          big: `${compact(Math.max(0, need.points), 1)} / ${compact(points)}`,
          text: `You need ${fixed(need.pctOfAssignment, 1)}% on a ${compact(points)}-point ${category} assignment to reach ${fixed(target, 2)}%${cutoff && !customTarget ? ` (${cutoff.letter})` : ''}.`,
          color: pctColor(need.pctOfAssignment),
        };
      } else {
        answer = {
          big: `${compact(need.points, 1)} / ${compact(points)}`,
          text: `That’s ${fixed(need.pctOfAssignment, 1)}%, more than the assignment is worth. A perfect score gets you to ${fixed(need.max, decimals)}%.`,
          color: 'var(--g-f)',
        };
      }
    }
  } else if (mode === 'rest') {
    const open = ungradedWithPoints(course).filter(
      (a) => whatIf?.edits[a.id]?.earned === undefined && !whatIf?.edits[a.id]?.excluded,
    );
    if (!open.length) {
      answer = {
        big: '—',
        text: 'Nothing is posted ahead yet. Turn on What-if and add assignments to plan further out.',
        color: 'var(--text-3)',
      };
    } else {
      const projected = projectRemaining(course, average, whatIf);
      const projectedLetter = letterFor(projected, scale, course);
      const openPoints = open.reduce((sum, a) => sum + (a.possible ?? 0), 0);
      answer = {
        big: `${fixed(projected, decimals)}%${projectedLetter ? ` · ${projectedLetter}` : ''}`,
        text: `If you average ${average}% on the ${open.length === 1 ? 'one posted assignment that isn’t' : `${open.length} posted assignments that aren’t`} graded yet (${compact(openPoints)} pts).`,
        color: pctColor(projected),
      };
    }
  } else {
    const current = currentOverride.trim() ? parseFloat(currentOverride) : currentPct;
    const weight = parseFloat(finalWeight);
    if (current !== undefined && Number.isFinite(current) && weight > 0 && weight < 100 && Number.isFinite(target)) {
      const need = finalExamNeeded(current, weight, target);
      answer =
        need <= 0
          ? {
              big: 'Already there',
              text: `Even a 0 on the final keeps you at ${fixed(current * (1 - weight / 100), decimals)}%.`,
              color: 'var(--g-a)',
            }
          : {
              big: `${fixed(need, 1)}%`,
              text:
                need > 100
                  ? `More than 100% on the final. The best you can reach is ${fixed(current * (1 - weight / 100) + weight, decimals)}%.`
                  : `Needed on a final worth ${compact(weight)}% to finish at ${fixed(target, 2)}%.`,
              color: need > 100 ? 'var(--g-f)' : pctColor(need),
            };
    }
  }

  if (!categories.length && mode === 'next') {
    return (
      <section class="card panel" aria-labelledby="solver-h">
        <div class="panel-head">
          <h2 class="panel-title" id="solver-h">
            What do I need?
          </h2>
        </div>
        <div class="empty">
          <b>Nothing graded yet</b>
          <span>The calculator unlocks once this class has graded work.</span>
        </div>
      </section>
    );
  }

  return (
    <section class="card panel" aria-labelledby="solver-h">
      <div class="panel-head solver-head">
        <h2 class="panel-title" id="solver-h">
          What do I need?
        </h2>
        <div class="seg solver-tabs" role="group" aria-label="Calculator">
          <button aria-pressed={mode === 'next'} onClick={() => setMode('next')}>
            Next assignment
          </button>
          <button aria-pressed={mode === 'final'} onClick={() => setMode('final')}>
            Final exam
          </button>
          <button aria-pressed={mode === 'rest'} onClick={() => setMode('rest')}>
            What’s left
          </button>
        </div>
      </div>

      {mode !== 'rest' && (
        <div class="field" style={{ marginBottom: '12px' }}>
          <span>Target</span>
          <div class="targets">
            {targets.map((t) => (
              <button
                key={t.letter}
                class="target"
                style={{ '--gc': letterColor(t.letter) }}
                aria-pressed={!customTarget && targetLetter === t.letter}
                onClick={() => {
                  setTargetLetter(t.letter);
                  setCustomTarget('');
                }}
              >
                {t.letter}
              </button>
            ))}
            <input
              class="input num"
              style={{ width: '84px' }}
              placeholder="Custom %"
              inputMode="decimal"
              aria-label="Custom target percent"
              value={customTarget}
              onInput={(e) => setCustomTarget(e.currentTarget.value)}
            />
          </div>
        </div>
      )}

      {mode === 'rest' ? (
        <label class="field slider-field">
          <span>
            Average on what’s left:{' '}
            <b class="num" style={{ color: pctColor(average) }}>
              {average}%
            </b>
          </span>
          <input
            type="range"
            class="slider"
            min="0"
            max="100"
            step="1"
            value={average}
            style={{ '--p': `${average}%`, '--gc': pctColor(average) }}
            onInput={(e) => setAverage(parseInt(e.currentTarget.value, 10))}
            aria-label="Average score on remaining assignments"
          />
          <span class="slider-marks" aria-hidden="true">
            <span>0</span>
            <span>50</span>
            <span>100</span>
          </span>
        </label>
      ) : mode === 'next' ? (
        <div class="fields">
          <label class="field">
            <span>Category</span>
            <select class="select" value={category} onChange={(e) => setCategory(e.currentTarget.value)}>
              {categories.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                  {course.weighted ? ` (${compact(c.weight)}%)` : ''}
                </option>
              ))}
            </select>
          </label>
          <label class="field">
            <span>Worth (points)</span>
            <input class="input num" inputMode="decimal" value={worth} onInput={(e) => setWorth(e.currentTarget.value)} />
          </label>
        </div>
      ) : (
        <div class="fields">
          <label class="field">
            <span>Current grade %</span>
            <input
              class="input num"
              inputMode="decimal"
              placeholder={fixed(currentPct, 2)}
              value={currentOverride}
              onInput={(e) => setCurrentOverride(e.currentTarget.value)}
            />
          </label>
          <label class="field">
            <span>Final is worth %</span>
            <input
              class="input num"
              inputMode="decimal"
              value={finalWeight}
              onInput={(e) => setFinalWeight(e.currentTarget.value)}
            />
          </label>
        </div>
      )}

      <div class="answer" style={{ '--gc': answer?.color }} aria-live="polite">
        {answer ? (
          <>
            <div class="answer-big">{answer.big}</div>
            <div class="answer-text">{answer.text}</div>
          </>
        ) : (
          <div class="answer-text">Pick a target and fill in the details.</div>
        )}
      </div>
    </section>
  );
}
