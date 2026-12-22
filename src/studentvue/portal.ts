import type { Course, GradingPeriod, Student } from '../lib/types';
import { parseDate } from './html';
import type { FocusPeriod, FocusSchool, StudentSummary } from './types';

export type PortalKind = 'StudentVUE' | 'ParentVUE';

/** The portal's root folder: `https://district.example/svue/PXP2_Gradebook.aspx?x` → `https://district.example/svue/`. */
export function portalBase(href = location.href): string {
  const url = new URL(href);
  url.search = '';
  url.hash = '';
  url.pathname = url.pathname.replace(/[^/]*$/, '');
  return url.href;
}

export function loginUrl(base: string, portal: PortalKind = 'StudentVUE'): string {
  const page = portal === 'ParentVUE' ? 'PXP2_Login_Parent.aspx' : 'PXP2_Login_Student.aspx';
  return new URL(`${page}?regenerateSessionId=True`, base).href;
}

/** Courses in period order; classes without a numeric period keep their order at the end. */
export function sortByPeriod(courses: Course[]): Course[] {
  return [...courses].sort((a, b) => {
    const pa = parseInt(a.period ?? '', 10);
    const pb = parseInt(b.period ?? '', 10);
    const fa = Number.isFinite(pa);
    const fb = Number.isFinite(pb);
    if (fa && fb && pa !== pb) return pa - pb;
    if (fa !== fb) return fa ? -1 : 1;
    return 0;
  });
}

export function toPeriod(period: FocusPeriod, index: number): GradingPeriod {
  return {
    index,
    name: (period.Name ?? '').trim() || `Period ${index + 1}`,
    start: parseDate(period.StartDate ?? period.beginDate),
    end: parseDate(period.EndDate ?? period.endDate),
    group: period.GroupName,
  };
}

/**
 * The student card: "Rivera, Alex J" becomes "Alex J Rivera" (first name
 * "Alex"). A bare base64 photo is turned into a data URL; anything else that
 * isn't a URL is dropped.
 */
export function readStudent(summary: StudentSummary | undefined, school?: FocusSchool): Student {
  const s = summary?.students?.[0];
  const raw = (s?.name ?? '').trim();
  const [last, rest] = raw.includes(',') ? [raw.split(',')[0]?.trim(), raw.split(',')[1]?.trim()] : [undefined, raw];
  const firstName = (rest ?? raw).split(/\s+/)[0] ?? raw;
  const name = last !== undefined ? `${rest ?? ''} ${last}`.trim() : raw;

  let photo = typeof s?.photo === 'string' ? s.photo.trim() : '';
  if (photo && !/^data:|^https?:|^\//.test(photo)) {
    photo = /^[A-Za-z0-9+/=\s]{200,}$/.test(photo) ? `data:image/png;base64,${photo.replace(/\s/g, '')}` : '';
  }
  const grade = String(s?.grade ?? s?.gradeLevel ?? s?.Grade ?? '').trim();

  return {
    name,
    firstName,
    school: (s?.schoolName ?? school?.SchoolName ?? '').trim() || undefined,
    grade: grade && grade !== '0' ? grade : undefined,
    photo: photo || undefined,
  };
}

/**
 * A short, stable key for the signed-in student, used to keep each student's
 * data apart in storage. It's a hash (FNV-1a) of their StudentVUE id, so the
 * id itself never appears in a storage key.
 */
export function studentKey(summary: StudentSummary | undefined): string {
  const id = summary?.students?.[0]?.studentGU ?? summary?.personGU ?? '';
  if (!id) return 'anon';
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

export const periodGU =(p: FocusPeriod): string => p.GU ?? p.Gu ?? '';
export const orgYearGU = (p: FocusPeriod): string => p.OrgYearGU ?? p.OrgYearGu ?? '';
export const markPeriodGU = (p: FocusPeriod): string => p.MarkPeriods?.[0]?.GU ?? p.MarkPeriods?.[0]?.Gu ?? '';
