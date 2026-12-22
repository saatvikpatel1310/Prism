/**
 * GPA on a 4.0 scale, unweighted and weighted, with per-level bonuses.
 * Districts differ wildly here, so every rule is a setting.
 */

export type CourseLevel = 'regular' | 'honors' | 'ap' | 'ib' | 'de' | 'exclude';

export const LEVELS: CourseLevel[] = ['regular', 'honors', 'ap', 'ib', 'de', 'exclude'];

export const LEVEL_LABELS: Record<CourseLevel, string> = {
  regular: 'Regular',
  honors: 'Honors',
  ap: 'AP',
  ib: 'IB',
  de: 'Dual Enroll',
  exclude: 'Not in GPA',
};

export interface GpaSettings {
  /** A− = 3.7, B+ = 3.3 and so on; off means letters only. */
  plusMinus: boolean;
  /** A+ is worth 4.3 instead of 4.0. */
  aPlus43: boolean;
  /** Points added for each weighted level. */
  boost: Record<'honors' | 'ap' | 'ib' | 'de', number>;
  /** Whether a failing grade still gets the level bonus. */
  boostFailing: boolean;
}

export const DEFAULT_GPA_SETTINGS: GpaSettings = {
  plusMinus: true,
  aPlus43: false,
  boost: { honors: 0.5, ap: 1, ib: 1, de: 1 },
  boostFailing: false,
};

/** Advisory, homeroom, aide periods and the like never count toward GPA. */
const NON_ACADEMIC =
  /\b(advisory|homeroom|study hall|seminar|lunch|teacher(?:'s)? ?(?:aide|assistant)|\bta\b|office aide|tutorial|flex|access|academic support|pride time|attendance)\b/i;

/** Guesses a course's level from its name. The user can override any guess. */
export function detectLevel(courseName: string): CourseLevel {
  const name = ` ${courseName} `;
  if (NON_ACADEMIC.test(name)) return 'exclude';
  if (/\bAP\b|Advanced Placement/i.test(name) && !/\bPre[- ]?AP\b/i.test(name)) return 'ap';
  if (/\bIB\b|International Baccalaureate/i.test(name)) return 'ib';
  if (/\bDual\b|\bDE\b|\bCHS\b|\bRunning Start\b|\bCCP\b/i.test(name)) return 'de';
  if (/\bHonors?\b|\bHon\b|\bHN\b|\bHNRS\b|\(H\)|\bH\b|\bPre[- ]?AP\b|\bGT\b/i.test(name)) return 'honors';
  return 'regular';
}

/** Unweighted grade points for a letter, or undefined if it isn't an A–F letter. */
export function gradePoints(letter: string | undefined, settings: GpaSettings): number | undefined {
  if (!letter) return undefined;
  const match = letter.trim().toUpperCase().match(/^([ABCDEF])([+-]?)$/);
  if (!match) return undefined;
  const [, base, sign] = match as [string, 'A' | 'B' | 'C' | 'D' | 'E' | 'F', string];
  if (base === 'F' || base === 'E') return 0;
  let points = { A: 4, B: 3, C: 2, D: 1 }[base];
  if (settings.plusMinus) {
    if (sign === '+') points = base === 'A' ? (settings.aPlus43 ? 4.3 : 4) : points + 0.3;
    if (sign === '-') points -= 0.3;
  }
  return Math.round(points * 100) / 100;
}

/** Grade points with the level bonus applied. */
export function weightedPoints(letter: string | undefined, level: CourseLevel, settings: GpaSettings): number | undefined {
  const points = gradePoints(letter, settings);
  if (points === undefined) return undefined;
  if (level === 'regular' || level === 'exclude') return points;
  if (points === 0 && !settings.boostFailing) return 0;
  return points + settings.boost[level];
}

export interface GpaEntry {
  letter: string | undefined;
  level: CourseLevel;
  credits: number;
}

export interface GpaResult {
  unweighted?: number;
  weighted?: number;
  credits: number;
  /** Classes that counted. */
  count: number;
}

/** Credit-weighted average across every class with a gradeable letter. */
export function computeGpa(entries: GpaEntry[], settings: GpaSettings): GpaResult {
  let unweighted = 0;
  let weighted = 0;
  let credits = 0;
  let count = 0;
  for (const e of entries) {
    if (e.level === 'exclude' || !(e.credits > 0)) continue;
    const u = gradePoints(e.letter, settings);
    const w = weightedPoints(e.letter, e.level, settings);
    if (u === undefined || w === undefined) continue;
    unweighted += u * e.credits;
    weighted += w * e.credits;
    credits += e.credits;
    count++;
  }
  return credits > 0 ? { unweighted: unweighted / credits, weighted: weighted / credits, credits, count } : { credits: 0, count: 0 };
}
