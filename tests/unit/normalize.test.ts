import { describe, expect, it } from 'vitest';
import {
  cleanCourseName,
  normalizeAssignment,
  normalizeCourse,
  readCategories,
  readGradeScale,
} from '../../src/studentvue/normalize';
import type { ClassData, GridRow } from '../../src/studentvue/types';

const one = (row?: GridRow, data?: Parameters<typeof normalizeAssignment>[2]) =>
  normalizeAssignment('1', row, data, new Map());

describe('normalizeAssignment', () => {
  it('reads a graded score from the points column', () => {
    const a = one({ GBAssignment: 'Lab', GBAssignmentType: 'Labs', GBScore: '18 out of 20', GBPoints: '18.00 / 20.0000' });
    expect(a).toMatchObject({ name: 'Lab', category: 'Labs', earned: 18, possible: 20, status: 'graded', counts: true });
    expect(a.scoreText).toBe('18 out of 20');
  });

  it('keeps ungraded work with its points possible', () => {
    const a = one({ GBScore: 'Not Graded', GBPoints: '20.0000 Points Possible' });
    expect(a).toMatchObject({ earned: undefined, possible: 20, status: 'ungraded', counts: false, scoreText: '' });
  });

  it('marks missing work and counts its zero', () => {
    const a = one({ GBScore: 'Missing', GBPoints: '0.00 / 10.0000' });
    expect(a).toMatchObject({ earned: 0, status: 'missing', counts: true });
  });

  it('honours excused, not-for-grading and dropped work', () => {
    expect(one({ GBScore: '9 out of 10' }, { excused: true }).status).toBe('excused');
    expect(one({ GBScore: '9 out of 10', GBNotes: '(Not For Grading)' })).toMatchObject({ status: 'nfg', counts: false });
    expect(one({ GBPoints: '4.00 / 10.0000' }, { dropScoreText: 'Dropped' })).toMatchObject({ status: 'dropped', counts: false });
  });

  it('rescales a JSON score given out of a different maximum', () => {
    expect(one(undefined, { score: '4', maxValue: 5, pointsPossible: 20 }).earned).toBe(16);
  });

  it('recognises extra credit', () => {
    const a = one(undefined, { score: '2', pointsPossible: 0, assignmentName: 'Bonus' });
    expect(a).toMatchObject({ name: 'Bonus', earned: 2, extraCredit: true, scoreText: '+2' });
  });

  it('joins distinct notes from the grid and the JSON', () => {
    expect(one({ GBNotes: 'Late' }, { publicNote: 'Nice work' }).notes).toBe('Nice work · Late');
    expect(one({ GBNotes: 'Same' }, { publicNote: 'Same' }).notes).toBe('Same');
  });
});

describe('categories and scales', () => {
  it('scales fractional weights to percents and skips duplicates and empty types', () => {
    const data: ClassData = {
      measureTypes: [
        { id: 1, name: 'Tests', weight: 0.6 },
        { id: 2, name: 'Homework', weight: 0.4 },
        { id: 3, name: 'tests', weight: 0.1 },
        { id: 4, name: 'Unused', weight: 0 },
      ],
      measureTypeGrades: [{ measureTypeId: '1', points: 170, pointsPossible: 200 }],
    };
    const cats = readCategories(data, []);
    expect(cats.map((c) => [c.name, c.weight])).toEqual([
      ['Tests', 60],
      ['Homework', 40],
    ]);
    expect(cats[0]).toMatchObject({ points: 170, possible: 200 });
  });

  it('falls back to the breakdown chart', () => {
    const cats = readCategories(undefined, [{ name: 'Essays', weight: 40 }, { name: 'Quizzes', weight: 60 }]);
    expect(cats.map((c) => c.name)).toEqual(['Essays', 'Quizzes']);
  });

  it('accepts only plausible district scales', () => {
    const t = (score: string, minimumValue: number) => ({ score, minimumValue });
    expect(readGradeScale({ reportCardScoreTypes: [t('C', 70), t('A', 90), t('B', 80), t('F', 0)] })?.map((c) => c.letter)).toEqual([
      'A',
      'B',
      'C',
      'F',
    ]);
    expect(readGradeScale({ reportCardScoreTypes: [t('A', 90), t('F', 0)] })).toBeUndefined();
    expect(readGradeScale({ reportCardScoreTypes: [t('A', 90), t('B', 90), t('F', 0)] })).toBeUndefined();
    expect(readGradeScale({ reportCardScoreTypes: [t('Great', 90), t('Good', 70), t('Poor', 0)] })).toBeUndefined();
  });
});

describe('normalizeCourse', () => {
  it('cleans class names', () => {
    expect(cleanCourseName('3: Precalculus (12345)')).toBe('Precalculus');
    expect(cleanCourseName('  AP   Biology ')).toBe('AP Biology');
  });

  it('treats a class as total points when weighting is off', () => {
    const course = normalizeCourse({
      focusClass: { ID: 7, Name: '2. Chemistry' },
      grid: [{ gradeBookId: 1, GBAssignment: 'Quiz', GBAssignmentType: 'Quizzes', GBPoints: '9.00 / 10.0000' }],
      current: {},
      chart: [],
      classData: {
        isAssignmentWeightingOn: false,
        measureTypes: [{ id: 1, name: 'Quizzes', weight: 50 }],
        classGrades: [{ points: 9, pointsPossible: 10 }],
      },
    });
    expect(course).toMatchObject({ id: '7', name: 'Chemistry', weighted: false, pct: 90 });
    expect(course.categories.every((c) => c.weight === 0)).toBe(true);
  });

  it('adds categories that only assignments mention, and hides work hidden from the portal', () => {
    const course = normalizeCourse({
      focusClass: { ID: 1 },
      grid: [{ gradeBookId: 1, GBAssignmentType: 'Projects', GBPoints: '5.00 / 5.0000' }],
      current: { mark: 'A', pct: 100 },
      chart: [],
      classData: { assignments: [{ gradeBookId: 2, assignmentName: 'Secret', hideInPortal: true }] },
    });
    expect(course.categories.map((c) => c.name)).toEqual(['Projects']);
    expect(course.assignments.map((a) => a.id)).toEqual(['1']);
    expect(course.mark).toBe('A');
  });
});
