/**
 * Prism's own model of a gradebook. Everything StudentVUE sends is normalised
 * into these shapes once (see studentvue/normalize.ts); the grade engine, the
 * UI and the cache only ever see these.
 */

export type AssignmentStatus =
  | 'graded'
  | 'missing'
  | 'excused'
  | 'dropped'
  /** Marked "not for grading" by the teacher. */
  | 'nfg'
  | 'ungraded';

export interface Assignment {
  id: string;
  name: string;
  category: string;
  categoryId?: string | undefined;
  /** Epoch ms of the assignment date, if StudentVUE gave one. */
  date?: number | undefined;
  /** Epoch ms of the due date, if StudentVUE gave one. */
  due?: number | undefined;
  earned?: number | undefined;
  possible?: number | undefined;
  /** What StudentVUE displays for the score, e.g. "18/20", "Missing", "Not Graded". */
  scoreText: string;
  status: AssignmentStatus;
  /** Whether the score is part of the grade calculation. */
  counts: boolean;
  /** Points earned on an assignment worth nothing. */
  extraCredit: boolean;
  notes?: string | undefined;
}

export interface Category {
  id: string;
  name: string;
  /** Percent of the grade (0-100). Zero in total-points classes. */
  weight: number;
  /** Category totals as StudentVUE computed them, when it sends them. */
  points?: number | undefined;
  possible?: number | undefined;
  mark?: string | undefined;
}

export interface Cutoff {
  letter: string;
  /** Lowest percent that earns this letter. */
  min: number;
}

/** A letter-grade scale, highest letter first. */
export type GradeScale = Cutoff[];

export interface Course {
  id: string;
  name: string;
  period?: string | undefined;
  teacher?: string | undefined;
  room?: string | undefined;
  email?: string | undefined;
  /** The letter StudentVUE shows. */
  mark?: string | undefined;
  /** The (usually rounded) percent StudentVUE shows. */
  pct?: number | undefined;
  /** True when categories carry weights; false for total-points classes. */
  weighted: boolean;
  categories: Category[];
  assignments: Assignment[];
  /** The district's own cutoffs, when StudentVUE publishes them. */
  scale?: GradeScale | undefined;
  /** Decimal places StudentVUE rounds to, or null when it doesn't say. */
  rounding: number | null;
  /** True when StudentVUE sent category totals Prism should trust over its own sums. */
  serverTotals: boolean;
  error?: string | undefined;
  loaded: boolean;
}

export interface Student {
  name: string;
  firstName: string;
  school?: string | undefined;
  grade?: string | undefined;
  photo?: string | undefined;
}

export interface GradingPeriod {
  index: number;
  name: string;
  start?: number | undefined;
  end?: number | undefined;
  group?: string | undefined;
}

export interface Gradebook {
  version: number;
  fetchedAt: number;
  student: Student;
  periods: GradingPeriod[];
  periodIndex: number;
  courses: Course[];
}

/** A what-if change to an existing assignment. */
export interface AssignmentEdit {
  /** A tried score; `null` means "clear the real score". */
  earned?: number | null | undefined;
  possible?: number | undefined;
  category?: string | undefined;
  /** Take the assignment out of the grade entirely. */
  excluded?: boolean | undefined;
}

/** An assignment that only exists in what-if mode. */
export interface Hypothetical {
  id: string;
  name: string;
  category: string;
  earned: number | null;
  possible: number;
}

export interface WhatIf {
  edits: Record<string, AssignmentEdit>;
  added: Hypothetical[];
  /** Category weight overrides, keyed by category name. */
  weights?: Record<string, number> | undefined;
}

export interface NavLink {
  name: string;
  href: string;
}
