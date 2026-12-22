import { describe, expect, it } from 'vitest';
import {
  PLUS_MINUS_SCALE,
  STANDARD_SCALE,
  assignmentImpacts,
  breakdown,
  courseGrade,
  cutoffFor,
  effectiveScore,
  finalExamNeeded,
  gradeHistory,
  hasWhatIf,
  letterFor,
  letterStanding,
  matchesOfficial,
  scaleFor,
  scoreNeeded,
} from '../../src/lib/grades';
import { asg, cat, course, DAY, weighted } from './helpers';

describe('breakdown', () => {
  it('averages weighted categories by their weights', () => {
    const c = weighted({ Tests: 60, Homework: 40 }, [
      asg({ category: 'Tests', earned: 80, possible: 100 }),
      asg({ category: 'Homework', earned: 10, possible: 10 }),
    ]);
    expect(breakdown(c).pct).toBeCloseTo(0.8 * 60 + 1 * 40, 10);
  });

  it('redistributes the weight of categories with nothing graded', () => {
    const c = weighted({ Tests: 50, Homework: 30, Final: 20 }, [
      asg({ category: 'Tests', earned: 90, possible: 100 }),
      asg({ category: 'Homework', earned: 5, possible: 10 }),
    ]);
    const result = breakdown(c);
    expect(result.pct).toBeCloseTo(((0.9 * 50 + 0.5 * 30) / 80) * 100, 10);
    const final = result.categories.find((x) => x.name === 'Final')!;
    expect(final.active).toBe(false);
    expect(final.share).toBe(0);
    expect(result.categories.find((x) => x.name === 'Tests')!.share).toBeCloseTo(50 / 80);
  });

  it('adds up every point in a total-points class', () => {
    const c = course({
      assignments: [asg({ earned: 45, possible: 50, category: 'Tests' }), asg({ earned: 9, possible: 10 })],
    });
    expect(breakdown(c).pct).toBeCloseTo(90, 10);
  });

  it('counts extra credit as points without possible', () => {
    const c = course({ assignments: [asg({ earned: 54, possible: 60 }), asg({ earned: 2, possible: 0 })] });
    expect(breakdown(c).pct).toBeCloseTo((56 / 60) * 100, 10);
  });

  it('ignores work that does not count', () => {
    const c = course({
      assignments: [
        asg({ earned: 9, possible: 10 }),
        asg({ earned: undefined, possible: 10, status: 'excused', counts: false }),
        asg({ earned: 0, possible: 10, status: 'dropped', counts: false }),
      ],
    });
    expect(breakdown(c).pct).toBeCloseTo(90, 10);
  });

  it("trusts StudentVUE's category totals over the visible assignments", () => {
    // The teacher hid a 20-point quiz from the portal; the category total still includes it.
    const c = weighted(
      { Tests: 100 },
      [asg({ category: 'Tests', earned: 90, possible: 100 })],
      { categories: [cat('Tests', 100, { points: 106, possible: 120 })], serverTotals: true },
    );
    expect(breakdown(c).pct).toBeCloseTo((106 / 120) * 100, 10);
  });

  it('returns undefined when nothing is graded', () => {
    expect(breakdown(course({ assignments: [asg({ earned: undefined })] })).pct).toBeUndefined();
  });
});

describe('what-if', () => {
  const tests = asg({ id: 't1', category: 'Tests', earned: 90, possible: 100 });
  const hw = asg({ id: 'h1', category: 'Homework', earned: 8, possible: 10 });
  const c = weighted({ Tests: 50, Homework: 50 }, [tests, hw]);

  it('edits a score', () => {
    expect(breakdown(c, { edits: { t1: { earned: 100 } }, added: [] }).pct).toBeCloseTo(90, 10);
  });

  it('removes an assignment from the grade', () => {
    expect(breakdown(c, { edits: { h1: { excluded: true } }, added: [] }).pct).toBeCloseTo(90, 10);
  });

  it('adds a hypothetical assignment', () => {
    const w = { edits: {}, added: [{ id: 'x', name: 'Quiz', category: 'Homework', earned: 2, possible: 10 }] };
    expect(breakdown(c, w).pct).toBeCloseTo(((0.9 + 10 / 20) / 2) * 100, 10);
  });

  it('ignores a hypothetical with no score yet', () => {
    const w = { edits: {}, added: [{ id: 'x', name: 'Quiz', category: 'Homework', earned: null, possible: 10 }] };
    expect(breakdown(c, w).pct).toBeCloseTo(85, 10);
  });

  it('overrides a category weight', () => {
    expect(breakdown(c, { edits: {}, added: [], weights: { Tests: 75, Homework: 25 } }).pct).toBeCloseTo(87.5, 10);
  });

  it('applies edits on top of server totals', () => {
    const server = weighted(
      { Tests: 100 },
      [asg({ id: 't', category: 'Tests', earned: 90, possible: 100 })],
      { categories: [cat('Tests', 100, { points: 170, possible: 200 })], serverTotals: true },
    );
    expect(breakdown(server, { edits: { t: { earned: 100 } }, added: [] }).pct).toBeCloseTo(90, 10);
  });

  it('lets an excused assignment count once a score is tried', () => {
    const excused = asg({ earned: undefined, status: 'excused', counts: false });
    expect(effectiveScore(excused, { earned: 7 }).counts).toBe(true);
    expect(effectiveScore(excused, { possible: 20 }).counts).toBe(false);
  });

  it('knows an empty what-if from a real one', () => {
    expect(hasWhatIf(undefined)).toBe(false);
    expect(hasWhatIf({ edits: {}, added: [] })).toBe(false);
    expect(hasWhatIf({ edits: {}, added: [], weights: { Tests: 10 } })).toBe(true);
  });
});

describe('courseGrade', () => {
  it("shows Prism's exact grade when it reproduces StudentVUE's", () => {
    const c = course({ pct: 86.1, rounding: 1, assignments: [asg({ earned: 86.13, possible: 100 })] });
    const g = courseGrade(c);
    expect(g.precise).toBe(true);
    expect(g.pct).toBeCloseTo(86.13, 10);
  });

  it("falls back to StudentVUE's grade when the math disagrees, and shifts what-ifs by the same offset", () => {
    const a = asg({ id: 'a', earned: 90, possible: 100 });
    const c = course({ pct: 92, assignments: [a] });
    const real = courseGrade(c);
    expect(real.precise).toBe(false);
    expect(real.pct).toBe(92);
    const tried = courseGrade(c, { edits: { a: { earned: 95 } }, added: [] });
    expect(tried.raw).toBeCloseTo(95, 10);
    expect(tried.pct).toBeCloseTo(97, 10);
  });

  it('does not calibrate against a wildly different official grade', () => {
    const a = asg({ id: 'a', earned: 90, possible: 100 });
    const c = course({ pct: 70, assignments: [a] });
    expect(courseGrade(c, { edits: { a: { earned: 95 } }, added: [] }).pct).toBeCloseTo(95, 10);
  });
});

describe('matchesOfficial', () => {
  it("allows for StudentVUE's stated rounding", () => {
    const c = course({ pct: 89.6, rounding: 1 });
    expect(matchesOfficial(c, 89.64)).toBe(true);
    expect(matchesOfficial(c, 89.66)).toBe(false);
  });

  it('infers precision from the displayed number when none is stated', () => {
    expect(matchesOfficial(course({ pct: 92 }), 92.4)).toBe(true);
    expect(matchesOfficial(course({ pct: 92.25 }), 92.26)).toBe(false);
  });
});

describe('letters', () => {
  it('reads letters off a scale', () => {
    expect(letterFor(89.99, STANDARD_SCALE)).toBe('B');
    expect(letterFor(90, STANDARD_SCALE)).toBe('A');
    expect(letterFor(92.9, PLUS_MINUS_SCALE)).toBe('A-');
    expect(letterFor(undefined, STANDARD_SCALE)).toBeUndefined();
  });

  it('rounds the way the district does before comparing', () => {
    const rounded = course({ rounding: 0 });
    expect(letterFor(89.5, STANDARD_SCALE, rounded)).toBe('A');
    expect(letterFor(89.5, STANDARD_SCALE)).toBe('B');
    expect(cutoffFor(rounded, 90)).toBe(89.5);
    expect(cutoffFor(course(), 90)).toBe(90);
  });

  it('finds the distance to the next letter and the cushion above the last', () => {
    const s = letterStanding(85, STANDARD_SCALE);
    expect(s.letter).toBe('B');
    expect(s.next).toEqual({ letter: 'A', gap: 5, at: 90 });
    expect(s.prev).toEqual({ letter: 'C', cushion: 5, at: 80 });
    expect(letterStanding(95, STANDARD_SCALE).next).toBeUndefined();
  });

  it("prefers the district's scale, then guesses from the mark", () => {
    const own = [
      { letter: 'E', min: 90 },
      { letter: 'S', min: 70 },
      { letter: 'U', min: 0 },
    ];
    expect(scaleFor(course({ scale: own }), 'auto')).toBe(own);
    expect(scaleFor(course({ scale: own }), 'standard')).toBe(STANDARD_SCALE);
    expect(scaleFor(course({ mark: 'B+' }), 'auto')).toBe(PLUS_MINUS_SCALE);
    expect(scaleFor(course({ mark: 'B' }), 'auto')).toBe(STANDARD_SCALE);
  });
});

describe('scoreNeeded', () => {
  const c = weighted({ Tests: 50, Homework: 50 }, [
    asg({ category: 'Tests', earned: 90, possible: 100 }),
    asg({ category: 'Homework', earned: 8, possible: 10 }),
  ]);

  it('solves exactly for a reachable target', () => {
    const need = scoreNeeded(c, undefined, 'Tests', 100, 87)!;
    expect(need.points).toBeCloseTo(98, 10);
    expect(need.feasible).toBe(true);
    // Plug the answer back in: it lands on the target.
    const check = courseGrade(c, {
      edits: {},
      added: [{ id: 'x', name: '', category: 'Tests', earned: need.points, possible: 100 }],
    });
    expect(check.pct).toBeCloseTo(87, 10);
  });

  it('reports an unreachable target with the best possible grade', () => {
    const need = scoreNeeded(c, undefined, 'Tests', 100, 90)!;
    expect(need.feasible).toBe(false);
    expect(need.pctOfAssignment).toBeCloseTo(110, 10);
    expect(need.max).toBeCloseTo(87.5, 10);
  });

  it('says so when even a zero reaches the target', () => {
    expect(scoreNeeded(c, undefined, 'Tests', 100, 50)!.guaranteed).toBe(true);
  });

  it('works out the final exam score', () => {
    expect(finalExamNeeded(85, 20, 90)).toBeCloseTo(110, 10);
    expect(finalExamNeeded(85, 20, 80)).toBeCloseTo(60, 10);
    expect(finalExamNeeded(85, 0, 90)).toBeNaN();
  });
});

describe('history and impact', () => {
  const t0 = new Date(2026, 8, 1).getTime();
  const a1 = asg({ id: 'a1', earned: 8, possible: 10, date: t0 });
  const a2 = asg({ id: 'a2', earned: 10, possible: 10, date: t0 + DAY });

  it('replays the grade day by day', () => {
    const points = gradeHistory(course({ pct: 90, assignments: [a1, a2] }));
    expect(points.map((p) => Math.round(p.pct * 100) / 100)).toEqual([80, 90]);
  });

  it('bends the replay onto the official grade when it ends slightly off', () => {
    const points = gradeHistory(course({ pct: 91, assignments: [a1, a2] }));
    expect(points[0]!.pct).toBeCloseTo(80.5, 10);
    expect(points[1]!.pct).toBeCloseTo(91, 10);
  });

  it('needs at least two dated grades', () => {
    expect(gradeHistory(course({ assignments: [a1] }))).toEqual([]);
  });

  it('measures how much each assignment moves the grade', () => {
    const impacts = assignmentImpacts(course({ assignments: [a1, a2] }));
    expect(impacts.get('a1')).toBeCloseTo(-10, 10);
    expect(impacts.get('a2')).toBeCloseTo(10, 10);
  });
});
