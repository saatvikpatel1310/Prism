import {
  courseGrade,
  cutoffFor,
  emptyWhatIf,
  letterFor,
  letterStanding,
  scaleFor,
  currentPct,
  type ScaleSetting,
} from './grades';
import type { Assignment, Course, WhatIf } from './types';

/**
 * Forward-looking questions about a class: how much each piece of missing
 * work is worth, what score each posted assignment needs, and where the
 * grade could land. Powers the Focus page, the overview insights and the
 * "What do I need?" calculator.
 */

/** Posted assignments with points but no score yet. */
export function ungradedWithPoints(course: Course): Assignment[] {
  return course.assignments.filter((a) => a.status === 'ungraded' && (a.possible ?? 0) > 0);
}

/** The grade if `assignment` scored `earned`, on top of any what-if changes. */
function gradeWithScore(course: Course, whatIf: WhatIf, assignment: Assignment, earned: number): number | undefined {
  return courseGrade(course, {
    ...whatIf,
    edits: { ...whatIf.edits, [assignment.id]: { ...(whatIf.edits[assignment.id] ?? {}), earned } },
  }).pct;
}

/** The grade if every untouched ungraded assignment scored `pct`%. */
export function projectRemaining(course: Course, pct: number, whatIf: WhatIf = emptyWhatIf()): number | undefined {
  const edits = { ...whatIf.edits };
  for (const a of ungradedWithPoints(course)) {
    if (edits[a.id]?.earned !== undefined || edits[a.id]?.excluded) continue;
    edits[a.id] = { ...(edits[a.id] ?? {}), earned: ((a.possible ?? 0) * pct) / 100 };
  }
  return courseGrade(course, { ...whatIf, edits }).pct;
}

export interface PossibleRange {
  now: number | undefined;
  /** Grade if every ungraded assignment scored zero. */
  min: number | undefined;
  /** Grade if every ungraded assignment scored full marks. */
  max: number | undefined;
  count: number;
  points: number;
}

export function possibleRange(course: Course, whatIf: WhatIf = emptyWhatIf()): PossibleRange {
  const open = ungradedWithPoints(course).filter(
    (a) => whatIf.edits[a.id]?.earned === undefined && !whatIf.edits[a.id]?.excluded,
  );
  const now = courseGrade(course, whatIf).pct;
  if (!open.length) return { now, min: now, max: now, count: 0, points: 0 };
  return {
    now,
    min: projectRemaining(course, 0, whatIf),
    max: projectRemaining(course, 100, whatIf),
    count: open.length,
    points: open.reduce((sum, a) => sum + (a.possible ?? 0), 0),
  };
}

interface Solved {
  /** Percent needed on the assignment. */
  pct: number;
  feasible: boolean;
  /** A zero already reaches the target. */
  safe: boolean;
}

/** Percent needed on an existing ungraded assignment to finish at `target`. Linear, so two evaluations suffice. */
function solveFor(course: Course, whatIf: WhatIf, assignment: Assignment, target: number): Solved | undefined {
  const possible = assignment.possible ?? 0;
  if (!(possible > 0)) return undefined;
  const low = gradeWithScore(course, whatIf, assignment, 0);
  const high = gradeWithScore(course, whatIf, assignment, possible);
  if (low === undefined || high === undefined) return undefined;
  if (low >= target - 1e-9) return { pct: 0, feasible: true, safe: true };
  if (high - low < 1e-9) return { pct: Infinity, feasible: false, safe: false };
  const points = (possible * (target - low)) / (high - low);
  return { pct: (points / possible) * 100, feasible: points <= possible + 1e-9, safe: false };
}

export interface UpcomingOutlook {
  assignment: Assignment;
  course: Course;
  /** Grade after a zero / a perfect score on this assignment. */
  low: number | undefined;
  high: number | undefined;
  /** high − low: how much this one assignment can move the grade. */
  swing: number;
  letter: string | undefined;
  /** What it takes to keep the current letter. */
  keep?: { letter: string; pct: number; safe: boolean; feasible: boolean };
  /** What it takes to reach the next letter up, if possible. */
  reach?: { letter: string; pct: number };
}

export function upcomingOutlook(
  course: Course,
  assignment: Assignment,
  setting: ScaleSetting,
  whatIf: WhatIf = emptyWhatIf(),
): UpcomingOutlook {
  const scale = scaleFor(course, setting);
  const possible = assignment.possible ?? 0;
  const low = possible > 0 ? gradeWithScore(course, whatIf, assignment, 0) : undefined;
  const high = possible > 0 ? gradeWithScore(course, whatIf, assignment, possible) : undefined;
  const now = courseGrade(course, whatIf).pct;
  const standing = letterStanding(now, scale, course);
  const outlook: UpcomingOutlook = {
    assignment,
    course,
    low,
    high,
    swing: low !== undefined && high !== undefined ? high - low : 0,
    letter: standing.letter,
  };
  if (standing.letter && now !== undefined) {
    const current = scale.find((c) => c.letter === standing.letter);
    if (current && current.min > 0) {
      const keep = solveFor(course, whatIf, assignment, cutoffFor(course, current.min));
      if (keep) {
        outlook.keep = { letter: standing.letter, pct: Math.max(0, keep.pct), safe: keep.safe, feasible: keep.feasible };
      }
    }
    if (standing.next) {
      const reach = solveFor(course, whatIf, assignment, standing.next.at);
      if (reach?.feasible && !reach.safe) outlook.reach = { letter: standing.next.letter, pct: reach.pct };
      else if (reach?.safe) outlook.reach = { letter: standing.next.letter, pct: 0 };
    }
  }
  return outlook;
}

export interface MissingValue {
  assignment: Assignment;
  course: Course;
  /** Grade gained by turning it in for full credit. */
  full: number;
  /** Grade gained at half credit. */
  half: number;
  from: string | undefined;
  /** The letter full credit would earn, if it changes. */
  to: string | undefined;
}

/** What a missing assignment is worth if it's turned in. */
export function missingValue(course: Course, assignment: Assignment, setting: ScaleSetting): MissingValue | undefined {
  const possible = assignment.possible ?? 0;
  if (!(possible > 0)) return undefined;
  const whatIf = emptyWhatIf();
  const now = courseGrade(course).pct;
  const full = gradeWithScore(course, whatIf, assignment, possible);
  const half = gradeWithScore(course, whatIf, assignment, possible / 2);
  if (now === undefined || full === undefined || half === undefined) return undefined;
  const scale = scaleFor(course, setting);
  const from = letterFor(now, scale, course);
  const to = letterFor(full, scale, course);
  return { assignment, course, full: full - now, half: half - now, from, to: to !== from ? to : undefined };
}

/** Position of a letter in the scale (0 = best), for "did the letter improve?" checks. */
export function letterRank(letter: string | undefined, course: Course, setting: ScaleSetting): number {
  if (!letter) return 99;
  const i = scaleFor(course, setting).findIndex((c) => c.letter === letter);
  return i < 0 ? 98 : i;
}

export interface EdgeItem {
  course: Course;
  pct: number;
  /** "next": close to the letter above. "drop": close to falling below. */
  kind: 'next' | 'drop';
  letter: string;
  gap: number;
}

export interface FocusItems {
  /** Missing work, most valuable first. */
  missing: MissingValue[];
  /** Upcoming work, soonest first, then by how much it can swing the grade. */
  upcoming: UpcomingOutlook[];
  /** Classes within a point or so of a letter cutoff, closest first. */
  edge: EdgeItem[];
}

export function focusItems(courses: Course[], setting: ScaleSetting, now = Date.now()): FocusItems {
  const ready = courses.filter((c) => c.loaded && !c.error);

  const missing = ready
    .flatMap((c) => c.assignments.filter((a) => a.status === 'missing').map((a) => missingValue(c, a, setting)))
    .filter((m): m is MissingValue => !!m && m.full > 0.005)
    .sort((a, b) => b.full - a.full);

  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const when = (a: Assignment) => a.due ?? a.date ?? Infinity;
  const upcoming = ready
    .flatMap((c) =>
      ungradedWithPoints(c)
        .filter((a) => when(a) >= today.getTime())
        .map((a) => upcomingOutlook(c, a, setting)),
    )
    .sort((a, b) => when(a.assignment) - when(b.assignment) || b.swing - a.swing);

  const edge: EdgeItem[] = [];
  for (const course of ready) {
    const pct = currentPct(course);
    if (pct === undefined) continue;
    const standing = letterStanding(pct, scaleFor(course, setting), course);
    if (standing.prev && standing.prev.cushion <= 1) {
      edge.push({ course, pct, kind: 'drop', letter: standing.prev.letter, gap: standing.prev.cushion });
    } else if (standing.next && standing.next.gap > 0 && standing.next.gap <= 1.5) {
      edge.push({ course, pct, kind: 'next', letter: standing.next.letter, gap: standing.next.gap });
    }
  }
  edge.sort((a, b) => a.gap - b.gap);

  return { missing, upcoming, edge };
}
