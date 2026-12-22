import { describe, expect, it } from 'vitest';
import { DEFAULT_GPA_SETTINGS as S, computeGpa, detectLevel, gradePoints, weightedPoints } from '../../src/lib/gpa';

describe('detectLevel', () => {
  it.each([
    ['AP Biology', 'ap'],
    ['Advanced Placement Calculus', 'ap'],
    ['Pre-AP English 9', 'honors'],
    ['Honors Chemistry', 'honors'],
    ['Algebra 2 (H)', 'honors'],
    ['IB Mathematics HL', 'ib'],
    ['Dual Enrollment Psychology', 'de'],
    ['Advisory', 'exclude'],
    ['Study Hall', 'exclude'],
    ['Geometry', 'regular'],
  ])('%s → %s', (name, level) => expect(detectLevel(name)).toBe(level));
});

describe('grade points', () => {
  it('uses the plus/minus 4.0 scale', () => {
    expect(gradePoints('A-', S)).toBe(3.7);
    expect(gradePoints('B+', S)).toBe(3.3);
    expect(gradePoints('A+', S)).toBe(4);
    expect(gradePoints('A+', { ...S, aPlus43: true })).toBe(4.3);
    expect(gradePoints('B+', { ...S, plusMinus: false })).toBe(3);
    expect(gradePoints('F', S)).toBe(0);
    expect(gradePoints('P', S)).toBeUndefined();
  });

  it('adds level bonuses, but not to failing grades unless asked', () => {
    expect(weightedPoints('B', 'ap', S)).toBe(4);
    expect(weightedPoints('B', 'honors', S)).toBe(3.5);
    expect(weightedPoints('F', 'ap', S)).toBe(0);
    expect(weightedPoints('F', 'ap', { ...S, boostFailing: true })).toBe(1);
  });

  it('averages by credits and skips classes outside the GPA', () => {
    const result = computeGpa(
      [
        { letter: 'A', level: 'regular', credits: 1 },
        { letter: 'B', level: 'honors', credits: 1 },
        { letter: 'C', level: 'exclude', credits: 1 },
        { letter: 'P', level: 'regular', credits: 1 },
        { letter: 'A', level: 'ap', credits: 0 },
      ],
      S,
    );
    expect(result).toEqual({ unweighted: 3.5, weighted: 3.75, credits: 2, count: 2 });
    expect(computeGpa([], S)).toEqual({ credits: 0, count: 0 });
  });
});
