import type { Assignment, AssignmentStatus, Category, Course, GradeScale } from '../lib/types';
import { cellText, parseDate, parseScorePair, strictNumber, stripTags } from './html';
import type { ClassData, ClassDataAssignment, GridRow, Loose, RawCourse } from './types';

/**
 * Turns the three overlapping sources StudentVUE offers for a class (the
 * focus-class info, the assignments grid HTML, and the GetClassData JSON) into
 * one Course. Where the sources disagree, the JSON wins for numbers and the
 * grid wins for what the student is shown.
 */

/** Plain text from a string field, or "" for anything else. */
const text = (value: unknown): string => (typeof value === 'string' ? stripTags(value) : '');

/** A finite number from a number or a numeric string. */
const num = (value: Loose | unknown): number | undefined =>
  typeof value === 'number' ? (Number.isFinite(value) ? value : undefined) : strictNumber(value);

const isKey = (value: unknown): value is string | number => typeof value === 'number' || typeof value === 'string';

/** Score texts that mean "no score yet" rather than a value. */
const UNGRADED_TEXT = /^(n\/?a|not graded|not applicable|\*|ne|not entered|pending|-+)$/i;

/** "3: AP Biology (12345)" → "AP Biology". */
export function cleanCourseName(name: string): string {
  return name
    .replace(/^\s*\d+\s*[:.)-]\s*/, '')
    .replace(/\s*\(\s*\d{3,}\s*\)\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeCourse(raw: RawCourse): Course {
  const { focusClass, listing, classData, current, chart } = raw;
  const name = text(focusClass.Name) || listing?.name || text(classData?.className) || 'Class';
  const id = String(focusClass.ID ?? listing?.classID ?? classData?.classId ?? name);
  const classGrade = classData?.classGrades?.[0];
  const studentGrade = classData?.students?.[0];

  const categories = readCategories(classData, chart);
  const weighted = classData
    ? classData.isAssignmentWeightingOn !== false && categories.some((c) => c.weight > 0)
    : categories.some((c) => c.weight > 0);
  if (!weighted) categories.forEach((c) => (c.weight = 0));

  const assignments = readAssignments(raw, categories);
  // Assignments can name categories the class metadata never declared.
  for (const a of assignments) {
    if (a.category && !categories.some((c) => sameCategory(c, a))) {
      categories.push({ id: `name:${a.category.toLowerCase()}`, name: a.category, weight: 0 });
    }
  }

  const mark = [
    current.mark,
    classGrade?.manualMark,
    classGrade?.calculatedMark,
    studentGrade?.manualMark,
    studentGrade?.calculatedMark,
  ]
    .map((m) => (typeof m === 'string' ? stripTags(m) : ''))
    .find((m) => m && m.length <= 4 && !/^n\/?a$/i.test(m));

  let pct = num(current.pct) ?? num(studentGrade?.percentage);
  if (pct === undefined && classGrade) {
    const possible = num(classGrade.pointsPossible);
    pct = weighted
      ? num(classGrade.totalWeightedPercentage)
      : possible
        ? ((num(classGrade.points) ?? 0) / possible) * 100
        : undefined;
  }
  if (pct !== undefined && !Number.isFinite(pct)) pct = undefined;

  return {
    id,
    name: cleanCourseName(name),
    period: listing?.period,
    teacher: listing?.teacher || text(focusClass.TeacherName) || undefined,
    room: listing?.room,
    email: listing?.email,
    mark,
    pct,
    weighted,
    categories,
    assignments,
    scale: readGradeScale(classData),
    rounding:
      classData?.percentageRoundingOn === true
        ? Math.max(0, Math.min(6, Math.round(num(classData.percentageRoundingPlaces) ?? 0)))
        : null,
    serverTotals: categories.some((c) => c.possible !== undefined && c.possible > 0),
    error: raw.error,
    loaded: true,
  };
}

/**
 * Categories from the richest source available: GetClassData's measure types,
 * then its bare measure-type grades, then the breakdown chart on the page.
 * Weights given as fractions (0.4) are scaled to percents (40).
 */
export function readCategories(classData: ClassData | undefined, chart: RawCourse['chart']): Category[] {
  const types = Array.isArray(classData?.measureTypes) ? classData.measureTypes : [];
  const grades = Array.isArray(classData?.measureTypeGrades) ? classData.measureTypeGrades : [];
  const gradeByType = new Map(grades.map((g) => [String(g.measureTypeId), g]));
  let categories: Category[] = [];

  if (types.length) {
    for (const type of types) {
      const name = text(type.name);
      if (!name) continue;
      const grade = gradeByType.get(String(type.id));
      if (!grade && !((num(type.weight) ?? 0) > 0)) continue;
      if (categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) continue;
      categories.push({
        id: String(type.id ?? name),
        name,
        weight: Math.max(0, num(grade?.measureTypeWeight) ?? num(type.weight) ?? 0),
        points: num(grade?.points),
        possible: num(grade?.pointsPossible),
        mark: typeof grade?.calculatedMark === 'string' && grade.calculatedMark ? grade.calculatedMark : undefined,
      });
    }
  } else if (grades.length) {
    categories = grades.map((g, i) => ({
      id: String(g.measureTypeId ?? i),
      name: `Category ${i + 1}`,
      weight: Math.max(0, num(g.measureTypeWeight) ?? 0),
      points: num(g.points),
      possible: num(g.pointsPossible),
    }));
  }

  if (!categories.length && chart.length) {
    categories = chart.map((c) => ({
      id: `name:${c.name.toLowerCase()}`,
      name: c.name,
      weight: Math.max(0, c.weight ?? 0),
      points: c.points,
      possible: c.possible,
    }));
  }

  const total = categories.reduce((sum, c) => sum + (c.weight || 0), 0);
  if (total > 0 && total <= 1.0001) categories.forEach((c) => (c.weight *= 100));
  return categories;
}

export function sameCategory(category: Category, ref: { category: string; categoryId?: string | undefined }): boolean {
  if (ref.categoryId && category.id === ref.categoryId) return true;
  return category.name.trim().toLowerCase() === ref.category.trim().toLowerCase();
}

/**
 * The district's own letter cutoffs, if GetClassData lists them and they look
 * like a real scale (three or more distinct, sensible letters).
 */
export function readGradeScale(classData: ClassData | undefined): GradeScale | undefined {
  const scale = (Array.isArray(classData?.reportCardScoreTypes) ? classData.reportCardScoreTypes : [])
    .map((t) => ({ letter: text(t?.score), min: num(t?.minimumValue) }))
    .filter(
      (t): t is { letter: string; min: number } =>
        !!t.letter && typeof t.min === 'number' && Number.isFinite(t.min) && t.min >= 0 && t.min <= 110,
    )
    .sort((a, b) => b.min - a.min);
  if (scale.length < 3 || new Set(scale.map((t) => t.min)).size !== scale.length) return undefined;
  if (!scale.every((t) => /^[A-F][+-]?$|^[EFNPSU]$/i.test(t.letter) || /^\d/.test(t.letter))) return undefined;
  return scale;
}

/**
 * Merges grid rows and GetClassData assignments by gradebook id. Rows only in
 * the JSON (often future work) are kept; rows the teacher hid are dropped.
 * Newest first.
 */
export function readAssignments(raw: RawCourse, categories: Category[]): Assignment[] {
  const byId = new Map<string, ClassDataAssignment>();
  for (const a of Array.isArray(raw.classData?.assignments) ? raw.classData.assignments : []) {
    if (a && isKey(a.gradeBookId) && String(a.gradeBookId).trim()) byId.set(String(a.gradeBookId), a);
  }
  const categoriesById = new Map(categories.map((c) => [c.id, c]));
  const list: Assignment[] = [];
  const seen = new Set<string>();
  const add = (id: string, row: GridRow | undefined, data: ClassDataAssignment | undefined) => {
    if (!data?.hideInPortal) list.push(normalizeAssignment(id, row, data, categoriesById));
  };

  for (const row of raw.grid) {
    if (!row || typeof row !== 'object') continue;
    const id = (isKey(row.gradeBookId) ? String(row.gradeBookId).trim() : '') || `row${list.length}`;
    if (seen.has(id)) continue;
    seen.add(id);
    add(id, row, byId.get(id));
  }
  for (const [id, data] of byId) if (!seen.has(id)) add(id, undefined, data);

  return list.sort((a, b) => (b.date ?? b.due ?? 0) - (a.date ?? a.due ?? 0));
}

export function normalizeAssignment(
  id: string,
  row: GridRow | undefined,
  data: ClassDataAssignment | undefined,
  categoriesById: Map<string, Category>,
): Assignment {
  const scoreCell = cellText(row?.GBScore);
  const pointsCell = cellText(row?.GBPoints);
  const pointsPair = parseScorePair(pointsCell);
  const scorePair = parseScorePair(scoreCell);
  const rawScore = isKey(data?.score) ? String(data.score).trim() : '';
  const notes = [text(data?.publicNote), cellText(row?.GBNotes)]
    .filter((note, i, all): note is string => !!note && all.indexOf(note) === i)
    .join(' · ');
  const categoryId = isKey(data?.measureTypeId) ? String(data.measureTypeId) : undefined;
  const category = (
    cellText(row?.GBAssignmentType) ||
    text(data?.category) ||
    (categoryId ? categoriesById.get(categoryId)?.name : '') ||
    ''
  ).trim();

  const haystack = `${scoreCell ?? ''} ${rawScore} ${notes}`;
  const excused = data?.excused === true || /\bexcused\b|^\s*ex\s*$/i.test(scoreCell ?? '') || /^ex$/i.test(rawScore);
  const notForGrading = data?.isForGrading === false || /not for grading/i.test(haystack);
  const dropped = !!(data?.dropScoreText && String(data.dropScoreText).trim());
  const missing = data?.isGradeBookMissingMark === true || /\bmissing\b/i.test(haystack) || /^m$/i.test(rawScore);

  const jsonPossible = num(data?.pointsPossible);
  const statedPossible = strictNumber(pointsCell?.match(/^\s*([\d.]+)\s*points?\s*possible/i)?.[1]);
  let possible = pointsPair?.possible ?? jsonPossible ?? scorePair?.possible ?? statedPossible;

  let earned = pointsPair?.earned;
  if (earned === undefined) {
    const jsonScore = strictNumber(rawScore);
    if (jsonScore !== undefined) {
      // The JSON score can be on a different scale (maxValue) than the points.
      const max = num(data?.maxValue);
      earned = max && jsonPossible && Math.abs(max - jsonPossible) > 1e-9 ? (jsonScore / max) * jsonPossible : jsonScore;
    } else if (scorePair?.earned !== undefined) {
      earned = scorePair.possible && possible ? (scorePair.earned / scorePair.possible) * possible : scorePair.earned;
    }
  }
  if (possible !== undefined && (!Number.isFinite(possible) || possible < 0)) possible = undefined;
  if (earned !== undefined && !Number.isFinite(earned)) earned = undefined;

  const hasScore = earned !== undefined && !excused;
  const status: AssignmentStatus = excused
    ? 'excused'
    : dropped
      ? 'dropped'
      : notForGrading
        ? 'nfg'
        : missing
          ? 'missing'
          : hasScore
            ? 'graded'
            : 'ungraded';
  const counts = hasScore && !dropped && !notForGrading;

  let scoreText = scoreCell ?? '';
  if (!scoreText || UNGRADED_TEXT.test(scoreText)) {
    if (hasScore && earned !== undefined) {
      scoreText = possible ? `${trimNumber(earned)}/${trimNumber(possible)}` : `+${trimNumber(earned)}`;
    } else {
      scoreText = rawScore && !UNGRADED_TEXT.test(rawScore) ? rawScore : '';
    }
  }

  return {
    id,
    name: cellText(row?.GBAssignment) || text(data?.assignmentName) || text(data?.Measure) || category || 'Assignment',
    category,
    categoryId,
    date: parseDate(row?.Date) ?? parseDate(data?.dueDate),
    due: parseDate(row?.DueDate) ?? parseDate(data?.dueDate),
    earned: hasScore ? earned : undefined,
    possible,
    scoreText,
    status,
    counts,
    extraCredit: counts && !possible && (earned ?? 0) > 0,
    notes: notes || undefined,
  };
}

/** 18.5 → "18.5", 18.0 → "18", 2.3333 → "2.33". */
export function trimNumber(n: number, places = 2): string {
  return String(parseFloat(n.toFixed(places)));
}
