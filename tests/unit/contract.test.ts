import { describe, expect, it } from 'vitest';
import { classData, classDetailHtml } from '../../mock/server.ts';
import { CLASSES, PERIODS } from '../../mock/data.ts';
import { courseGrade } from '../../src/lib/grades';
import { normalizeCourse } from '../../src/studentvue/normalize';
import { readAssignmentGrid, readCategoryChart, readCurrentGrade } from '../../src/studentvue/scrape';

/**
 * Contract test: the mock portal computes each class's official grade on its
 * own (the way StudentVUE does, hidden work and rounding included). Prism, fed
 * only what the portal serves, must arrive at the same grade.
 */
describe.each(PERIODS.map((p) => [p.name, p.gu]))('%s', (_name, gu) => {
  it.each(CLASSES.map((c) => [c.name, c]))('%s matches the official grade', (_n, cls) => {
    const html = classDetailHtml(cls, gu);
    const course = normalizeCourse({
      focusClass: { ID: cls.id, Name: cls.name },
      grid: readAssignmentGrid(html),
      current: readCurrentGrade(html),
      chart: readCategoryChart(html),
      classData: classData(cls, gu),
    });
    const grade = courseGrade(course);
    if (course.pct === undefined) {
      expect(grade.pct).toBeUndefined();
      return;
    }
    expect(grade.precise).toBe(true);
    expect(Math.round(grade.pct! * 10) / 10).toBe(course.pct);
    expect(course.assignments.some((a) => a.name === 'Teacher-only quiz')).toBe(false);
  });
});
