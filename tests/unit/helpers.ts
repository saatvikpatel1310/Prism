import type { Assignment, Category, Course } from '../../src/lib/types';

let next = 0;

/** A counted, graded assignment unless overridden. */
export function asg(overrides: Partial<Assignment> = {}): Assignment {
  const earned = 'earned' in overrides ? overrides.earned : 9;
  const status = overrides.status ?? (earned === undefined ? 'ungraded' : 'graded');
  return {
    id: `a${++next}`,
    name: 'Assignment',
    category: 'Homework',
    possible: 10,
    scoreText: '',
    counts: status === 'graded' || (status === 'missing' && earned !== undefined),
    extraCredit: false,
    ...overrides,
    earned,
    status,
  };
}

export function cat(name: string, weight = 0, extra: Partial<Category> = {}): Category {
  return { id: name.toLowerCase(), name, weight, ...extra };
}

export function course(overrides: Partial<Course> = {}): Course {
  return {
    id: 'c1',
    name: 'Course',
    weighted: false,
    categories: [],
    assignments: [],
    rounding: null,
    serverTotals: false,
    loaded: true,
    ...overrides,
  };
}

/** A weighted course from { category: weight } and its assignments. */
export function weighted(weights: Record<string, number>, assignments: Assignment[], extra: Partial<Course> = {}): Course {
  return course({
    weighted: true,
    categories: Object.entries(weights).map(([name, w]) => cat(name, w)),
    assignments,
    ...extra,
  });
}

export const DAY = 864e5;
