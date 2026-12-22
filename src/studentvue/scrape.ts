import type { NavLink } from '../lib/types';
import { findJsonAfter, jsonDataSources, looseNumber, readAttr, stripTags } from './html';
import type {
  ChartCategory,
  ClassListing,
  CurrentGrade,
  FocusData,
  FocusPeriod,
  GridRow,
  StudentSummary,
} from './types';

/** `PXP.GBFocusData` from the Grade Book page: schools and grading periods. */
export function readFocusData(html: string): FocusData | undefined {
  return findJsonAfter<FocusData>(html, 'PXP.GBFocusData') ?? findJsonAfter<FocusData>(html, 'GBFocusData');
}

/**
 * The grading period to open first: the one StudentVUE marks as default, else
 * the one containing today, else the last "Regular" period, else the last one.
 */
export function defaultPeriodIndex(periods: FocusPeriod[], now = Date.now()): number {
  const flagged = periods.findIndex((p) => p.defaultFocus === true);
  if (flagged >= 0) return flagged;

  const current = periods.findIndex((p) => {
    const start = Date.parse(p.StartDate ?? p.beginDate ?? '');
    const end = Date.parse(p.EndDate ?? p.endDate ?? '');
    return Number.isFinite(start) && Number.isFinite(end) && start <= now && now <= end + 864e5;
  });
  if (current >= 0) return current;

  let regular = -1;
  periods.forEach((p, i) => {
    if (p.GroupName === 'Regular') regular = i;
  });
  return regular >= 0 ? regular : Math.max(0, periods.length - 1);
}

/**
 * Assignment rows from the class-details control. They live in a grid's
 * `dataSource: [...]` literal, ideally in the script that builds the
 * assignments grid; any other script (or the markup itself) is a fallback.
 */
export function readAssignmentGrid(html: string): GridRow[] {
  if (!html) return [];
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1] ?? '');
  const preferred = scripts.filter((s) => /AssignmentsGrid|GBAssignment/.test(s));
  const others = scripts.filter((s) => !preferred.includes(s));
  const isRow = (row: unknown): row is GridRow =>
    !!row && typeof row === 'object' && !Array.isArray(row) && ('GBAssignment' in row || 'gradeBookId' in row);

  for (const source of [...preferred, ...others, html]) {
    for (const rows of jsonDataSources(source)) {
      const found = rows.filter(isRow);
      if (found.length > 0) return found;
    }
  }
  return [];
}

/** The mark and percent in the class-details header (`#current-grade`). */
export function readCurrentGrade(html: string): CurrentGrade {
  const block = html.match(/id=["']current-grade["'][\s\S]{0,800}/i)?.[0];
  if (!block) return {};
  const mark = stripTags(block.match(/class=["'][^"']*\bmark\b[^"']*["'][^>]*>([\s\S]{0,80}?)</i)?.[1] ?? '');
  const score = stripTags(block.match(/class=["'][^"']*\bscore\b[^"']*["'][^>]*>([\s\S]{0,80}?)</i)?.[1] ?? '');
  return {
    mark: mark && !/^n\/?a$/i.test(mark) ? mark : undefined,
    pct: /\d/.test(score) ? looseNumber(score) : undefined,
  };
}

/** Category weights from the grade-breakdown chart's `data-data-source` JSON. */
export function readCategoryChart(html: string): ChartCategory[] {
  for (const tag of html.matchAll(/<[^>]*\sdata-data-source\s*=\s*("[^"]*"|'[^']*')[^>]*>/gi)) {
    const json = readAttr(tag[0], 'data-data-source');
    if (!json) continue;
    let rows: unknown;
    try {
      rows = JSON.parse(json);
    } catch {
      continue;
    }
    if (!Array.isArray(rows)) continue;
    const categories = rows
      .filter((r): r is Record<string, unknown> => !!r && typeof r === 'object')
      .map((r) => ({
        name: String(r.Category ?? r.category ?? r.Name ?? '').trim(),
        weight: looseNumber(r.PctOfGrade ?? r.Weight ?? r.weight),
        grade: looseNumber(r.CategoryGrade ?? r.CurrentGrade),
        points: looseNumber(r.Points),
        possible: looseNumber(r.PointsPossible),
      }))
      .filter((c) => c.name && !/^total/i.test(c.name));
    if (categories.length) return categories;
  }
  return [];
}

/** Period, room, teacher and email for each class header on the Grade Book page. */
export function readClassListings(html: string): ClassListing[] {
  const headers = [...html.matchAll(/<div\b[^>]*\bclass=["'][^"']*\bgb-class-header\b[^"']*["'][^>]*>/gi)];
  const listings: ClassListing[] = [];
  headers.forEach((header, i) => {
    const start = header.index ?? 0;
    const block = html.slice(start, headers[i + 1]?.index ?? Math.min(html.length, start + 20_000));
    const classID = looseNumber(readAttr(header[0], 'data-guid')) ?? classIdFromFocus(block);
    if (classID === undefined) return;
    const title = textByClass(block, 'course-title') ?? '';
    const numbered = title.match(/^\s*(\d+)\s*[:.)-]\s*(.+)$/);
    listings.push({
      classID,
      name: (numbered?.[2] ?? title).trim() || undefined,
      period: numbered?.[1],
      room:
        (textByClass(block, 'teacher-room') ?? textByClass(block, 'room'))?.replace(/^\s*room\s*:?\s*/i, '').trim() ||
        undefined,
      teacher: textByClass(block, 'teacher'),
      email: block.match(/mailto:([^"'?\s>]+)/i)?.[1],
    });
  });
  return listings;
}

function classIdFromFocus(block: string): number | undefined {
  for (const match of block.matchAll(/data-focus\s*=\s*("[^"]*"|'[^']*')/gi)) {
    const id = readAttr(` data-focus=${match[1]}`, 'data-focus')?.match(/"classID"\s*:\s*(\d+)/)?.[1];
    if (id) return parseInt(id, 10);
  }
  return undefined;
}

/** Text of the first element carrying `className` (exact class token match). */
function textByClass(html: string, className: string): string | undefined {
  for (const tag of html.matchAll(/<([a-z][a-z0-9]*)\b([^>]*)>/gi)) {
    const classes = (readAttr(` ${tag[2] ?? ''}`, 'class') ?? '').split(/\s+/);
    if (!classes.includes(className)) continue;
    const from = (tag.index ?? 0) + tag[0].length;
    const content = stripTags(html.slice(from, from + 600).split(/<\/(?:div|span|button|a|td|h\d)>/i)[0] ?? '');
    if (content) return content;
  }
  return undefined;
}

/** The JSON inside a `<JSON_RESPONSE>` element of an XMLDoRequest reply. */
export function readJsonResponse(xml: string): StudentSummary | undefined {
  const inner = xml
    .match(/<JSON_RESPONSE>\s*(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?\s*<\/JSON_RESPONSE>/i)?.[1]
    ?.trim();
  if (inner) {
    try {
      return JSON.parse(inner) as StudentSummary;
    } catch {
      /* fall through to the forgiving scan */
    }
  }
  return findJsonAfter<StudentSummary>(xml, '<JSON_RESPONSE>');
}

/**
 * The portal's other pages (attendance, schedule, documents…) from its
 * navigation, so Prism can link to them. Skips login/logout and the pages
 * Prism replaces.
 */
export function readNavLinks(html: string, base: string): NavLink[] {
  const links: NavLink[] = [];
  const seen = new Set<string>();
  for (const anchor of html.matchAll(/<a\b([^>]*)>([\s\S]{0,300}?)<\/a>/gi)) {
    const attrs = ` ${anchor[1] ?? ''}`;
    const href = readAttr(attrs, 'href');
    if (!href || /^javascript:|^#/i.test(href)) continue;
    let url: URL;
    try {
      url = new URL(href, base);
    } catch {
      continue;
    }
    if (!/\.aspx$/i.test(url.pathname) || /Login|Logout|Home_PXP2|PXP2_Gradebook|ResetPassword/i.test(url.pathname)) {
      continue;
    }
    const name = (readAttr(attrs, 'data-desc') ?? stripTags(anchor[2] ?? '')).trim();
    if (!name || name.length > 40) continue;
    const key = url.pathname.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    links.push({ name, href: url.href });
  }
  return links;
}

/** True when a response is really the login form (StudentVUE redirects silently on expiry). */
export function isLoginPage(html: string): boolean {
  return /ctl00[_$]MainContent[_$]username/i.test(html);
}
