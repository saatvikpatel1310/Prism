import type { Course, Gradebook, NavLink } from '../lib/types';
import { normalizeCourse } from './normalize';
import {
  markPeriodGU,
  orgYearGU,
  periodGU,
  readStudent,
  sortByPeriod,
  toPeriod,
  type PortalKind,
} from './portal';
import {
  defaultPeriodIndex,
  isLoginPage,
  readAssignmentGrid,
  readCategoryChart,
  readClassListings,
  readCurrentGrade,
  readFocusData,
  readJsonResponse,
  readNavLinks,
} from './scrape';
import type {
  ClassData,
  ClassListing,
  FocusClass,
  FocusPeriod,
  FocusSchool,
  RawCourse,
  ServiceEnvelope,
  StudentSummary,
} from './types';

/** Bump when the cached Gradebook shape changes; older caches are ignored. */
export const CACHE_VERSION = 3;
const REQUEST_TIMEOUT_MS = 30_000;

/** The StudentVUE session is gone; the user has to sign in again. */
export class AuthError extends Error {
  constructor(message = 'Your StudentVUE session has expired.') {
    super(message);
    this.name = 'AuthError';
  }
}

/** StudentVUE answered, but not with something Prism can use. */
export class PortalError extends Error {
  constructor(
    message: string,
    readonly detail?: string,
  ) {
    super(message);
    this.name = 'PortalError';
  }
}

/** Everything learned from the Grade Book page that later requests need. */
export interface PortalContext {
  base: string;
  portal: PortalKind;
  studentGU: string;
  agu: string;
  summary: StudentSummary | undefined;
  school: FocusSchool | undefined;
  schoolID: string | number;
  periods: FocusPeriod[];
  defaultIndex: number;
  listings: ClassListing[];
  gradebookHtml: string;
}

export interface LoadProgress {
  stage: 'classes' | 'course' | 'done';
  done: number;
  total: number;
  courses?: Course[];
}

export interface GradebookOptions {
  ctx?: PortalContext | undefined;
  periodIndex?: number | undefined;
  onProgress?: (progress: LoadProgress) => void;
}

/**
 * Talks to StudentVUE the same way its own Grade Book page does: same-origin
 * requests with the session cookie the student already has. No credentials
 * are ever handled, stored, or sent anywhere else.
 *
 * Loading a gradebook takes 1 + 2 + 2N requests:
 *   1. the student summary (name, studentGU) and the Grade Book page
 *      (schools, grading periods, class headers),
 *   2. the class list for the chosen grading period,
 *   3. for each class, its details control (assignments grid) and its
 *      GetClassData JSON (categories, weights, rounding, scale).
 * Classes load one at a time because GetClassData answers for whichever class
 * the session last opened; progress is reported after each so the UI fills in.
 */
export class StudentVueClient {
  private readonly log: string[] = [];
  private identity: Promise<StudentSummary | undefined> | undefined;

  constructor(
    readonly base: string,
    readonly portal: PortalKind = 'StudentVUE',
  ) {}

  /** The last 60 request lines, for the diagnostics report. No bodies, no names, no grades. */
  diagnostics(): string[] {
    return this.log.slice(-60);
  }

  private note(line: string): void {
    this.log.push(`${new Date().toISOString().slice(11, 19)} ${line}`);
  }

  private async request(path: string, init: RequestInit & { timeout?: number } = {}): Promise<Response> {
    const url = new URL(path, this.base).href;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), init.timeout ?? REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(url, { credentials: 'include', redirect: 'follow', ...init, signal: controller.signal });
      this.note(`${init.method ?? 'GET'} ${path.split('?')[0]} -> ${res.status}`);
      // An expired session redirects every request to the login page.
      if (/PXP2_Login|Login_Student|Login_Parent/i.test(res.url) && !/Login/i.test(path)) throw new AuthError();
      if (res.status === 401 || res.status === 403) throw new AuthError();
      return res;
    } catch (err) {
      if (err instanceof AuthError) throw err;
      if ((err as Error).name === 'AbortError') throw new PortalError('StudentVUE took too long to respond.', path);
      throw new PortalError('Could not reach StudentVUE. Check your connection.', String(err));
    } finally {
      clearTimeout(timer);
    }
  }

  private async getText(path: string): Promise<string> {
    const res = await this.request(path, { headers: { Accept: 'text/html,application/xhtml+xml,*/*' } });
    const body = await res.text();
    if (isLoginPage(body)) throw new AuthError();
    if (!res.ok) throw new PortalError(`StudentVUE returned an error (${res.status}).`, path);
    return body;
  }

  private async postJson<T>(path: string, payload: unknown, headers: Record<string, string> = {}): Promise<T> {
    const res = await this.request(path, {
      method: 'POST',
      headers: {
        Accept: 'application/json, text/javascript, */*; q=0.01',
        'Content-Type': 'application/json; charset=utf-8',
        'X-Requested-With': 'XMLHttpRequest',
        ...headers,
      },
      body: JSON.stringify(payload),
    });
    const body = await res.text();
    if (isLoginPage(body)) throw new AuthError();
    if (!res.ok) throw new PortalError(`StudentVUE returned an error (${res.status}).`, `${path}: ${body.slice(0, 200)}`);
    try {
      return JSON.parse(body) as T;
    } catch {
      throw new PortalError('StudentVUE sent a response Prism could not read.', `${path}: ${body.slice(0, 200)}`);
    }
  }

  /** Opens an ASP.NET `{ d: … }` envelope, turning session errors into AuthError. */
  private unwrap<T>(envelope: ServiceEnvelope<T>, what: string): { data: T; focusKey: string } {
    const d = envelope?.d;
    if (!d) throw new PortalError(`Unexpected ${what} response from StudentVUE.`);
    if (d.Error) {
      const message = typeof d.Error === 'string' ? d.Error : (d.Error.Message ?? '');
      throw /session|expired|log ?in/i.test(message)
        ? new AuthError()
        : new PortalError(message || `StudentVUE could not load ${what}.`);
    }
    if (d.Data === undefined || d.Data === null) throw new PortalError(`StudentVUE returned no ${what}.`);
    return { data: d.Data, focusKey: d.FOCUS_KEY ?? '' };
  }

  /** Name, photo and IDs of the signed-in student. Optional: a failure here never blocks grades. */
  async summary(): Promise<StudentSummary | undefined> {
    const body = new URLSearchParams({
      xml: '<REV_REQUEST><EVENT NAME="PXP_Get_StudentSummary"><REQUEST WINDOW_ID="prism"></REQUEST></EVENT></REV_REQUEST>',
    });
    try {
      const res = await this.request(`Service/RTCommunication.asmx/XMLDoRequest?PORTAL=${this.portal}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body,
      });
      const xml = await res.text();
      if (isLoginPage(xml)) throw new AuthError();
      return readJsonResponse(xml);
    } catch (err) {
      if (err instanceof AuthError) throw err;
      this.note(`summary failed: ${(err as Error).message}`);
      return undefined;
    }
  }

  /**
   * Who is signed in, fetched once per page. Prism needs it before showing
   * anything cached, and loading the gradebook reuses the same answer.
   */
  identify(): Promise<StudentSummary | undefined> {
    this.identity ??= this.summary();
    return this.identity;
  }

  /** Cheap session check: false only when the session has definitely expired. */
  async ping(): Promise<boolean> {
    try {
      await this.summary();
      return true;
    } catch (err) {
      return !(err instanceof AuthError);
    }
  }

  async context(): Promise<PortalContext> {
    const summary = await this.identify();
    const student = summary?.students?.[0];
    const studentGU = student?.studentGU ?? summary?.personGU ?? '';
    const agu = String(student?.agu ?? '0');
    const params = new URLSearchParams({ AGU: agu });
    if (studentGU) params.set('studentGU', studentGU);

    const html = await this.getText(`PXP2_Gradebook.aspx?${params}`);
    const focus = readFocusData(html);
    if (!focus && !/PXP2_Gradebook|GBFocusData/i.test(html)) {
      throw new PortalError("Prism couldn't read your district's Grade Book page.", 'GBFocusData missing');
    }
    const schools = focus?.Schools ?? [];
    const school = schools.find((s) => (s.GradingPeriods?.length ?? 0) > 0) ?? schools[0];
    const periods = school?.GradingPeriods ?? [];
    this.note(`context: schools=${schools.length} periods=${periods.length} studentGU=${studentGU ? 'yes' : 'no'}`);

    return {
      base: this.base,
      portal: this.portal,
      studentGU,
      agu,
      summary,
      school,
      schoolID: (school?.SchoolID ?? school?.SchoolId ?? '') as string | number,
      periods,
      defaultIndex: periods.length ? defaultPeriodIndex(periods) : 0,
      listings: readClassListings(html),
      gradebookHtml: html,
    };
  }

  private async classList(ctx: PortalContext, period: FocusPeriod): Promise<{ classes: FocusClass[]; focusKey: string }> {
    const envelope = await this.postJson<ServiceEnvelope<{ Classes?: FocusClass[] }>>(
      'service/PXP2Communication.asmx/GradebookFocusClassInfo',
      {
        request: {
          gradingPeriodGU: periodGU(period),
          AGU: ctx.agu,
          orgYearGU: orgYearGU(period),
          schoolID: ctx.schoolID,
          markPeriodGU: markPeriodGU(period),
        },
      },
      { AGU: ctx.agu },
    );
    const { data, focusKey } = this.unwrap(envelope, 'class list');
    return { classes: data.Classes ?? [], focusKey };
  }

  /** The class-details control's HTML (assignments grid, header grade, category chart). */
  private async classDetail(ctx: PortalContext, period: FocusPeriod, cls: FocusClass, focusKey: string): Promise<string> {
    const envelope = await this.postJson<ServiceEnvelope<{ html?: string }>>(
      'service/PXP2Communication.asmx/LoadControl',
      {
        request: {
          control: cls.ClassDetailControl ?? 'Gradebook_ClassDetails',
          parameters: {
            viewName: null,
            studentGU: ctx.studentGU,
            schoolID: ctx.schoolID,
            classID: cls.ID,
            markPeriodGU: markPeriodGU(period),
            gradePeriodGU: periodGU(period),
            subjectID: -1,
            teacherID: -1,
            assignmentID: -1,
            standardIdentifier: null,
            AGU: ctx.agu,
            OrgYearGU: orgYearGU(period),
            gradingPeriodGroup: null,
          },
        },
      },
      { AGU: ctx.agu, ...(focusKey ? { FOCUS_KEY: focusKey } : {}) },
    );
    return this.unwrap(envelope, 'class details').data.html ?? '';
  }

  /** GetClassData for the class the session opened last. Optional enrichment. */
  private async classData(focusKey: string): Promise<ClassData | undefined> {
    try {
      const data = await this.postJson<ClassData>(
        'api/GB/ClientSideData/Transfer?action=genericdata.classdata-GetClassData',
        { FriendlyName: 'genericdata.classdata', Method: 'GetClassData', Parameters: '{}' },
        { CURRENT_WEB_PORTAL: this.portal, ...(focusKey ? { FOCUS_KEY: focusKey } : {}) },
      );
      return data && typeof data === 'object' ? data : undefined;
    } catch (err) {
      if (err instanceof AuthError) throw err;
      this.note(`GetClassData failed: ${(err as Error).message}`);
      return undefined;
    }
  }

  async gradebook(options: GradebookOptions = {}): Promise<{ gradebook: Gradebook; ctx: PortalContext }> {
    const ctx = options.ctx ?? (await this.context());
    const index =
      options.periodIndex !== undefined && options.periodIndex >= 0 && options.periodIndex < ctx.periods.length
        ? options.periodIndex
        : ctx.defaultIndex;
    const period = ctx.periods[index];
    const student = readStudent(ctx.summary, ctx.school);
    const periods = ctx.periods.map(toPeriod);

    if (!period) {
      const empty: Gradebook = {
        version: CACHE_VERSION,
        fetchedAt: Date.now(),
        student,
        periods,
        periodIndex: 0,
        courses: [],
      };
      return { gradebook: empty, ctx };
    }

    options.onProgress?.({ stage: 'classes', done: 0, total: 0 });
    const { classes, focusKey } = await this.classList(ctx, period);
    // IDs arrive as numbers in some districts and strings in others.
    const listingFor = (cls: FocusClass) => ctx.listings.find((l) => Number(l.classID) === Number(cls.ID));

    // Placeholders first, so the overview can show every class while they load.
    const courses: Course[] = classes.map((cls) => ({
      ...normalizeCourse({ focusClass: cls, listing: listingFor(cls), grid: [], current: {}, chart: [] }),
      loaded: false,
    }));
    options.onProgress?.({ stage: 'course', done: 0, total: classes.length, courses: [...courses] });

    for (let i = 0; i < classes.length; i++) {
      const cls = classes[i]!;
      const raw: RawCourse = { focusClass: cls, listing: listingFor(cls), grid: [], current: {}, chart: [] };
      try {
        const html = await this.classDetail(ctx, period, cls, focusKey);
        raw.grid = readAssignmentGrid(html);
        raw.current = readCurrentGrade(html);
        raw.chart = readCategoryChart(html);
        if (html) raw.classData = await this.classData(focusKey);
        if (raw.classData?.classId !== undefined && Number(raw.classData.classId) !== Number(cls.ID)) {
          this.note(`classId mismatch ${raw.classData.classId} != ${cls.ID}; ignoring class JSON`);
          raw.classData = undefined;
        }
        this.note(
          `class ${i + 1}/${classes.length}: grid=${raw.grid.length} json=${raw.classData ? 'yes' : 'no'} cats=${raw.classData?.measureTypes?.length ?? 0}`,
        );
      } catch (err) {
        if (err instanceof AuthError) throw err;
        raw.error = (err as Error).message;
        this.note(`class ${i + 1} failed: ${raw.error}`);
      }
      courses[i] = normalizeCourse(raw);
      options.onProgress?.({ stage: 'course', done: i + 1, total: classes.length, courses: [...courses] });
    }

    const gradebook: Gradebook = {
      version: CACHE_VERSION,
      fetchedAt: Date.now(),
      student,
      periods,
      periodIndex: index,
      courses: sortByPeriod(courses),
    };
    options.onProgress?.({ stage: 'done', done: classes.length, total: classes.length, courses: gradebook.courses });
    return { gradebook, ctx };
  }

  /** Links to the rest of the portal, from HTML already in hand or the home page. */
  async navigation(html?: string): Promise<NavLink[]> {
    const fromPage = html ? readNavLinks(html, this.base) : [];
    if (fromPage.length >= 3) return fromPage;
    try {
      return readNavLinks(await this.getText('Home_PXP2.aspx'), this.base);
    } catch (err) {
      if (err instanceof AuthError) throw err;
      return [];
    }
  }
}
