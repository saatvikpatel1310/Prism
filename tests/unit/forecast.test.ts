import { describe, expect, it } from 'vitest';
import { focusItems, missingValue, possibleRange, projectRemaining, upcomingOutlook } from '../../src/lib/forecast';
import { asg, course, DAY } from './helpers';

describe('possibleRange', () => {
  it('spans a zero to a perfect score on everything ungraded', () => {
    const c = course({ assignments: [asg({ earned: 18, possible: 20 }), asg({ earned: undefined, possible: 20 })] });
    expect(possibleRange(c)).toEqual({ now: 90, min: 45, max: 95, count: 1, points: 20 });
  });

  it('collapses to the current grade when nothing is left', () => {
    const c = course({ assignments: [asg({ earned: 18, possible: 20 })] });
    expect(possibleRange(c)).toMatchObject({ min: 90, max: 90, count: 0 });
  });

  it('projects an average on what is left', () => {
    const c = course({ assignments: [asg({ earned: 18, possible: 20 }), asg({ earned: undefined, possible: 20 })] });
    expect(projectRemaining(c, 50)).toBeCloseTo(70, 10);
  });
});

describe('missingValue', () => {
  it('values missing work at full and half credit', () => {
    const missing = asg({ status: 'missing', earned: 0, possible: 10 });
    const c = course({ assignments: [asg({ earned: 18, possible: 20 }), missing] });
    const value = missingValue(c, missing, 'standard')!;
    expect(value.full).toBeCloseTo(100 * (28 / 30) - 60, 10);
    expect(value.half).toBeCloseTo(100 * (23 / 30) - 60, 10);
    expect(value.from).toBe('D');
    expect(value.to).toBe('A');
  });
});

describe('upcomingOutlook', () => {
  it('finds the score that keeps the letter and the score that reaches the next', () => {
    const next = asg({ earned: undefined, possible: 100 });
    const c = course({ assignments: [asg({ earned: 85, possible: 100 }), next] });
    const o = upcomingOutlook(c, next, 'standard');
    expect(o.letter).toBe('B');
    expect(o.swing).toBeCloseTo(50, 10);
    expect(o.keep).toMatchObject({ letter: 'B', safe: false, feasible: true });
    expect(o.keep!.pct).toBeCloseTo(75, 10); // (85 + 75) / 200 = 80%
    expect(o.reach).toMatchObject({ letter: 'A' });
    expect(o.reach!.pct).toBeCloseTo(95, 10); // (85 + 95) / 200 = 90%
  });
});

describe('focusItems', () => {
  it('ranks missing work, upcoming work and classes on a cutoff', () => {
    const now = new Date(2026, 9, 10).getTime();
    const edge = course({ id: 'edge', assignments: [asg({ earned: 89.6, possible: 100 })] });
    const busy = course({
      id: 'busy',
      assignments: [
        asg({ earned: 70, possible: 100 }),
        asg({ id: 'm1', status: 'missing', earned: 0, possible: 10 }),
        asg({ id: 'm2', status: 'missing', earned: 0, possible: 50 }),
        asg({ id: 'later', earned: undefined, possible: 20, due: now + 5 * DAY }),
        asg({ id: 'soon', earned: undefined, possible: 20, due: now + DAY }),
        asg({ id: 'past', earned: undefined, possible: 20, due: now - 5 * DAY }),
      ],
    });
    const items = focusItems([edge, busy], 'standard', now);
    expect(items.missing.map((m) => m.assignment.id)).toEqual(['m2', 'm1']);
    expect(items.upcoming.map((u) => u.assignment.id)).toEqual(['soon', 'later']);
    expect(items.edge).toHaveLength(1);
    expect(items.edge[0]).toMatchObject({ kind: 'next', letter: 'A' });
    expect(items.edge[0]!.course.id).toBe('edge');
  });
});
