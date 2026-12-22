import type { Assignment, AssignmentEdit, Category, Course, GradeScale, WhatIf } from './types';

/**
 * The grade engine: recomputes a class grade from its assignments, applies
 * what-if changes, and answers "what do I need" questions.
 *
 * It is deliberately pure (no DOM, no storage, no signals), so every rule here
 * is covered by unit tests in tests/unit/grades.test.ts.
 */

export type ScaleSetting = 'auto' | 'standard' | 'plusminus';

export const STANDARD_SCALE: GradeScale = [
  { letter: 'A', min: 90 },
  { letter: 'B', min: 80 },
  { letter: 'C', min: 70 },
  { letter: 'D', min: 60 },
  { letter: 'F', min: 0 },
];

export const PLUS_MINUS_SCALE: GradeScale = [
  { letter: 'A+', min: 97 },
  { letter: 'A', min: 93 },
  { letter: 'A-', min: 90 },
  { letter: 'B+', min: 87 },
  { letter: 'B', min: 83 },
  { letter: 'B-', min: 80 },
  { letter: 'C+', min: 77 },
  { letter: 'C', min: 73 },
  { letter: 'C-', min: 70 },
  { letter: 'D+', min: 67 },
  { letter: 'D', min: 63 },
  { letter: 'D-', min: 60 },
  { letter: 'F', min: 0 },
];

export const emptyWhatIf = (): WhatIf => ({ edits: {}, added: [] });

export function hasWhatIf(w: WhatIf | undefined): w is WhatIf {
  return !!w && (Object.keys(w.edits).length > 0 || w.added.length > 0 || Object.keys(w.weights ?? {}).length > 0);
}

/** An assignment's score after applying a what-if edit. */
export interface EffectiveScore {
  counts: boolean;
  earned: number | undefined;
  possible: number;
  category: string;
}

export function effectiveScore(a: Assignment, edit?: AssignmentEdit): EffectiveScore {
  if (!edit) return { counts: a.counts, earned: a.earned, possible: a.possible ?? 0, category: a.category };
  const earned = edit.earned === null ? undefined : (edit.earned ?? a.earned);
  // Excused, dropped and not-for-grading work only counts once the student tries a score on it.
  const normallyIgnored = a.status === 'nfg' || a.status === 'dropped' || a.status === 'excused';
  const triedScore = edit.earned !== undefined && edit.earned !== null;
  return {
    counts: !edit.excluded && earned !== undefined && (!normallyIgnored || triedScore),
    earned,
    possible: edit.possible ?? a.possible ?? 0,
    category: edit.category ?? a.category,
  };
}

/** Running totals for one category. */
interface Bucket {
  name: string;
  weight: number;
  earned: number;
  possible: number;
}

function bucketFor(buckets: Bucket[], categories: Category[], name: string, id?: string): Bucket {
  const declared = categories.find(
    (c) => (id && c.id === id) || c.name.trim().toLowerCase() === name.trim().toLowerCase(),
  );
  const key = (declared?.name ?? name).trim().toLowerCase();
  let bucket = buckets.find((b) => b.name.trim().toLowerCase() === key);
  if (!bucket) {
    bucket = { name: declared?.name ?? (name || 'Uncategorized'), weight: declared?.weight ?? 0, earned: 0, possible: 0 };
    buckets.push(bucket);
  }
  return bucket;
}

/**
 * Category totals. When StudentVUE reports a category's own totals, those are
 * trusted over Prism's sum of the visible assignments: teachers can hide work
 * from the portal that still counts.
 */
function buildBuckets(course: Course, useServerTotals: boolean): Bucket[] {
  const buckets: Bucket[] = course.categories.map((c) => ({ name: c.name, weight: c.weight, earned: 0, possible: 0 }));
  const fromServer = new Set<string>();
  if (useServerTotals && course.serverTotals) {
    for (const c of course.categories) {
      if (c.possible === undefined && c.points === undefined) continue;
      const bucket = bucketFor(buckets, course.categories, c.name, c.id);
      bucket.earned = c.points ?? 0;
      bucket.possible = c.possible ?? 0;
      fromServer.add(bucket.name.toLowerCase());
    }
  }
  for (const a of course.assignments) {
    if (!a.counts || a.earned === undefined) continue;
    const bucket = bucketFor(buckets, course.categories, a.category, a.categoryId);
    if (fromServer.has(bucket.name.toLowerCase())) continue;
    bucket.earned += a.earned;
    bucket.possible += a.possible ?? 0;
  }
  return buckets;
}

export interface CategoryResult {
  name: string;
  weight: number;
  /** Fraction of the final grade this category currently controls (0-1). */
  share: number;
  earned: number;
  possible: number;
  pct: number | undefined;
  /** Grade points this category contributes (pct × share). */
  contribution: number;
  /** False for a weighted category with nothing graded: its weight is redistributed. */
  active: boolean;
}

export interface Breakdown {
  pct: number | undefined;
  categories: CategoryResult[];
}

/**
 * Weighted classes: each graded category's percent times its weight, divided
 * by the weight of the categories that have grades (empty categories don't
 * count against you, matching StudentVUE). Total-points classes: earned over
 * possible across everything.
 */
function scoreBuckets(course: Course, buckets: Bucket[], weightOverrides?: Record<string, number>): Breakdown {
  for (const b of buckets) {
    const override = weightOverrides?.[b.name];
    if (override !== undefined) b.weight = override;
  }
  const weighted = course.weighted;
  const active = buckets.filter((b) => b.possible > 0 && (!weighted || b.weight > 0));
  const activeWeight = active.reduce((sum, b) => sum + b.weight, 0);

  let pct: number | undefined;
  if (weighted) {
    pct =
      activeWeight > 0
        ? (active.reduce((sum, b) => sum + (b.earned / b.possible) * b.weight, 0) / activeWeight) * 100
        : undefined;
  } else {
    const earned = buckets.reduce((sum, b) => sum + b.earned, 0);
    const possible = buckets.reduce((sum, b) => sum + b.possible, 0);
    pct = possible > 0 ? (earned / possible) * 100 : undefined;
  }

  const totalPossible = buckets.reduce((sum, b) => sum + b.possible, 0);
  const categories = buckets.map((b): CategoryResult => {
    const isActive = active.includes(b);
    const catPct = b.possible > 0 ? (b.earned / b.possible) * 100 : undefined;
    const share = weighted
      ? isActive && activeWeight > 0
        ? b.weight / activeWeight
        : 0
      : totalPossible > 0
        ? b.possible / totalPossible
        : 0;
    return {
      name: b.name,
      weight: b.weight,
      share,
      earned: b.earned,
      possible: b.possible,
      pct: catPct,
      contribution: catPct !== undefined ? catPct * share : 0,
      active: isActive,
    };
  });
  return { pct, categories };
}

/** Prism's own computation of a class grade, with what-if changes applied. */
export function breakdown(course: Course, whatIf?: WhatIf): Breakdown {
  const buckets = buildBuckets(course, true);
  if (whatIf) {
    for (const a of course.assignments) {
      const edit = whatIf.edits[a.id];
      if (!edit) continue;
      if (a.counts && a.earned !== undefined) {
        const bucket = bucketFor(buckets, course.categories, a.category, a.categoryId);
        bucket.earned -= a.earned;
        bucket.possible -= a.possible ?? 0;
      }
      const next = effectiveScore(a, edit);
      if (next.counts && next.earned !== undefined) {
        const bucket = bucketFor(
          buckets,
          course.categories,
          next.category,
          next.category === a.category ? a.categoryId : undefined,
        );
        bucket.earned += next.earned;
        bucket.possible += next.possible;
      }
    }
    for (const h of whatIf.added) {
      if (h.earned === null || !Number.isFinite(h.earned)) continue;
      const bucket = bucketFor(buckets, course.categories, h.category);
      bucket.earned += h.earned;
      bucket.possible += h.possible;
    }
    // Float dust from add-then-subtract must not resurrect an emptied category.
    for (const b of buckets) if (Math.abs(b.possible) < 1e-9) b.possible = 0;
  }
  return scoreBuckets(course, buckets, whatIf?.weights);
}

export interface CourseGrade {
  /** The grade to show. */
  pct: number | undefined;
  /** Prism's computation with what-if applied, before any calibration. */
  raw: number | undefined;
  /** Prism's computation of the real grade. */
  baseline: number | undefined;
  /** True when Prism's computation reproduces StudentVUE's own grade. */
  precise: boolean;
}

/**
 * The grade to display. If Prism's math reproduces StudentVUE's number, the
 * exact (unrounded) value is shown. If it doesn't (a district rule Prism
 * can't see), the official grade is shown, and what-if results are shifted by
 * the same small offset so the *change* is still right.
 */
export function courseGrade(course: Course, whatIf?: WhatIf): CourseGrade {
  const baseline = breakdown(course).pct;
  const precise = matchesOfficial(course, baseline);
  if (!hasWhatIf(whatIf)) {
    return { pct: precise ? baseline : (course.pct ?? baseline), raw: baseline, baseline, precise };
  }
  const raw = breakdown(course, whatIf).pct;
  if (raw === undefined) return { pct: undefined, raw: undefined, baseline, precise };
  if (!precise && course.pct !== undefined && baseline !== undefined && Math.abs(course.pct - baseline) < 3) {
    return { pct: clampZero(raw + (course.pct - baseline)), raw, baseline, precise };
  }
  return { pct: raw, raw, baseline, precise };
}

export const currentPct = (course: Course): number | undefined => courseGrade(course).pct;

const clampZero = (n: number): number => Math.max(0, n);

/**
 * Whether a computed percent is the same grade StudentVUE shows, allowing for
 * StudentVUE's rounding (its stated places, or as many as it displayed).
 */
export function matchesOfficial(course: Course, computed: number | undefined): boolean {
  if (computed === undefined) return false;
  if (course.pct === undefined) return true;
  const places = course.rounding ?? (String(course.pct).split('.')[1] ?? '').length;
  const tolerance = 0.5 * Math.pow(10, -Math.min(places, 6)) + 1e-7;
  return Math.abs(computed - course.pct) <= tolerance;
}

/** How much each counted assignment moves the grade: grade now minus grade without it. */
export function assignmentImpacts(course: Course): Map<string, number> {
  const impacts = new Map<string, number>();
  const now = breakdown(course).pct;
  if (now === undefined) return impacts;
  for (const a of course.assignments) {
    if (!a.counts || a.earned === undefined) continue;
    const without = breakdown(course, { edits: { [a.id]: { excluded: true } }, added: [] }).pct;
    impacts.set(a.id, without === undefined ? 0 : now - without);
  }
  return impacts;
}

export const startOfDay = (t: number): number => {
  const d = new Date(t);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
};

export interface HistoryPoint {
  t: number;
  pct: number;
}

/**
 * The grade as it stood at the end of each day that had graded work,
 * rebuilt by replaying assignments in date order. StudentVUE keeps no grade
 * history, so this is the only way to draw a trend. If the replay ends
 * slightly off the official grade (hidden work, rounding), the gap is spread
 * across the curve so it lands exactly on today's grade.
 */
export function gradeHistory(course: Course): HistoryPoint[] {
  const dated = course.assignments.filter((a) => a.counts && a.earned !== undefined && (a.date ?? a.due) !== undefined);
  if (dated.length < 2) return [];
  const days = [...new Set(dated.map((a) => startOfDay((a.date ?? a.due)!)))].sort((a, b) => a - b);
  const points: HistoryPoint[] = [];
  for (const day of days) {
    const pct = breakdown({
      ...course,
      serverTotals: false,
      assignments: dated.filter((a) => startOfDay((a.date ?? a.due)!) <= day),
    }).pct;
    if (pct !== undefined) points.push({ t: day, pct });
  }
  const last = points[points.length - 1];
  if (last && course.pct !== undefined) {
    const gap = course.pct - last.pct;
    if (Math.abs(gap) < 1.5) points.forEach((p, i) => (p.pct += (gap * (i + 1)) / points.length));
  }
  return points;
}

/** The letter scale to use: forced by the setting, else the district's, else guessed from the mark. */
export function scaleFor(course: Course | undefined, setting: ScaleSetting): GradeScale {
  if (setting === 'standard') return STANDARD_SCALE;
  if (setting === 'plusminus') return PLUS_MINUS_SCALE;
  if (course?.scale?.length) return course.scale;
  return course?.mark && /^[A-D][+-]$/.test(course.mark) ? PLUS_MINUS_SCALE : STANDARD_SCALE;
}

/** Rounds the way the district does before comparing against cutoffs. */
export function applyRounding(course: Course | undefined, pct: number): number {
  const places = course?.rounding;
  if (places == null) return pct;
  const factor = Math.pow(10, places);
  return Math.round(pct * factor + 1e-9) / factor;
}

export function letterFor(pct: number | undefined, scale: GradeScale, course?: Course): string | undefined {
  if (pct === undefined || !Number.isFinite(pct)) return undefined;
  const rounded = applyRounding(course, pct);
  for (const cut of scale) if (rounded >= cut.min - 1e-9) return cut.letter;
  return scale[scale.length - 1]?.letter;
}

/** The lowest raw percent that earns `min` after the district's rounding (89.5 for a rounded-to-whole 90). */
export function cutoffFor(course: Course | undefined, min: number): number {
  const places = course?.rounding;
  return places == null ? min : min - 0.5 / Math.pow(10, places);
}

export interface LetterStanding {
  letter?: string | undefined;
  /** The next letter up and how far away it is. */
  next?: { letter: string; gap: number; at: number };
  /** The letter below and how much room is left before falling to it. */
  prev?: { letter: string; cushion: number; at: number };
}

export function letterStanding(pct: number | undefined, scale: GradeScale, course?: Course): LetterStanding {
  if (pct === undefined) return {};
  const letter = letterFor(pct, scale, course);
  const i = scale.findIndex((c) => c.letter === letter);
  const standing: LetterStanding = { letter };
  if (i > 0) {
    const up = scale[i - 1]!;
    const at = cutoffFor(course, up.min);
    standing.next = { letter: up.letter, gap: Math.max(0, at - pct), at };
  }
  if (i >= 0 && i < scale.length - 1) {
    const at = cutoffFor(course, scale[i]!.min);
    standing.prev = { letter: scale[i + 1]!.letter, cushion: Math.max(0, pct - at), at };
  }
  return standing;
}

export interface ScoreNeeded {
  points: number;
  pctOfAssignment: number;
  /** Reachable without extra credit. */
  feasible: boolean;
  /** Even a zero reaches the target. */
  guaranteed: boolean;
  /** The grade after a zero and after a perfect score. */
  min: number;
  max: number;
}

/**
 * Points needed on a new assignment (in `category`, worth `possible`) to finish
 * at `target`. The grade is linear in that one score, so two evaluations
 * (a zero and a perfect score) pin down the exact answer, including
 * category weights, rounding calibration, and any what-if edits already made.
 */
export function scoreNeeded(
  course: Course,
  whatIf: WhatIf | undefined,
  category: string,
  possible: number,
  target: number,
): ScoreNeeded | undefined {
  if (!(possible > 0)) return undefined;
  const base = whatIf ?? emptyWhatIf();
  const gradeWith = (earned: number) =>
    courseGrade(course, {
      ...base,
      added: [...base.added, { id: '__solve', name: '', category, earned, possible }],
    }).pct;
  const min = gradeWith(0);
  const max = gradeWith(possible);
  if (min === undefined || max === undefined) return undefined;
  if (min >= target) return { points: 0, pctOfAssignment: 0, feasible: true, guaranteed: true, min, max };
  if (Math.abs(max - min) < 1e-9) {
    return { points: Infinity, pctOfAssignment: Infinity, feasible: false, guaranteed: false, min, max };
  }
  const points = (possible * (target - min)) / (max - min);
  return {
    points,
    pctOfAssignment: (points / possible) * 100,
    feasible: points <= possible + 1e-9,
    guaranteed: false,
    min,
    max,
  };
}

/** The classic final-exam formula: score needed on a final worth `weightPct`% to finish at `target`. */
export function finalExamNeeded(current: number, weightPct: number, target: number): number {
  const w = weightPct / 100;
  return w <= 0 ? NaN : (target - current * (1 - w)) / w;
}
