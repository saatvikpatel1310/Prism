import type { Assignment } from './types';

/** Joins truthy class names: cx('card', active && 'on') → "card on". */
export const cx = (...names: (string | false | null | undefined)[]): string => names.filter(Boolean).join(' ');

const DASH = '\u2014';
const MINUS = '\u2212';

/** Fixed decimals, or an em dash for no value: fixed(93.456, 1) → "93.5". */
export function fixed(n: number | undefined, places = 2): string {
  return n === undefined || !Number.isFinite(n) ? DASH : n.toFixed(places);
}

/** Up to `places` decimals without trailing zeros: compact(18.50) → "18.5". */
export function compact(n: number | undefined, places = 2): string {
  return n === undefined || !Number.isFinite(n) ? DASH : String(parseFloat(n.toFixed(places)));
}

/** A change with its sign: +0.42, −1.10, ±0.00. Uses a true minus sign. */
export function signed(n: number, places = 2): string {
  const v = Math.abs(n) < 0.5 * Math.pow(10, -places) ? 0 : n;
  return `${v > 0 ? '+' : v < 0 ? MINUS : '\u00b1'}${Math.abs(v).toFixed(places)}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Mar 14", or "Mar 14, 2026" with the year. */
export function shortDate(t: number | undefined, withYear = false): string {
  if (t === undefined) return '';
  const d = new Date(t);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}${withYear ? `, ${d.getFullYear()}` : ''}`;
}

/** "Today", "Tomorrow", "3 days ago", "In 4 days", else "Mar 14". */
export function relativeDay(t: number | undefined, now = Date.now()): string {
  if (t === undefined) return '';
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const day = new Date(t);
  day.setHours(0, 0, 0, 0);
  const diff = Math.round((day.getTime() - today.getTime()) / 864e5);
  if (diff === 0) return 'Today';
  if (diff === -1) return 'Yesterday';
  if (diff === 1) return 'Tomorrow';
  if (diff < 0 && diff > -7) return `${-diff} days ago`;
  if (diff > 0 && diff < 7) return `In ${diff} days`;
  return shortDate(t);
}

/** relativeDay for use mid-sentence: "due tomorrow", but "due Mar 14". */
export function relativeDayInline(t: number | undefined, now = Date.now()): string {
  const text = relativeDay(t, now);
  return /^[A-Z][a-z]{2} \d/.test(text) ? text : text.toLowerCase();
}

/** "just now", "5 min ago", "3 hr ago", "2 days ago". */
export function timeAgo(t: number, now = Date.now()): string {
  const seconds = Math.max(0, Math.round((now - t) / 1000));
  if (seconds < 45) return 'just now';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.round(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

/** The theme colour for a letter grade, falling back to the percent when there's no letter. */
export function letterColor(letter: string | undefined, pct?: number): string {
  switch ((letter ?? '').trim().toUpperCase()[0]) {
    case 'A':
      return 'var(--g-a)';
    case 'B':
      return 'var(--g-b)';
    case 'C':
      return 'var(--g-c)';
    case 'D':
      return 'var(--g-d)';
    case 'F':
    case 'E':
      return 'var(--g-f)';
    default:
      return pct !== undefined && Number.isFinite(pct) ? pctColor(pct) : 'var(--g-none)';
  }
}

/** The theme colour for a percent on a standard scale (rounded at .5). */
export function pctColor(pct: number | undefined): string {
  if (pct === undefined || !Number.isFinite(pct)) return 'var(--g-none)';
  if (pct >= 89.5) return 'var(--g-a)';
  if (pct >= 79.5) return 'var(--g-b)';
  if (pct >= 69.5) return 'var(--g-c)';
  if (pct >= 59.5) return 'var(--g-d)';
  return 'var(--g-f)';
}

export function assignmentPct(a: Pick<Assignment, 'earned' | 'possible'>): number | undefined {
  return a.earned === undefined || !a.possible ? undefined : (a.earned / a.possible) * 100;
}

export function greeting(date = new Date()): string {
  const hour = date.getHours();
  if (hour < 5) return 'Up late';
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

/** "Alex Rivera" → "AR". */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

/** "an A", "a B", "an F". */
export const withArticle = (letter: string): string => (/^[AEF]/i.test(letter) ? `an ${letter}` : `a ${letter}`);

/**
 * Reads a score typed into a what-if field: "45", "45/50" (also sets the
 * points possible), or "90%" (of `possible`). Empty means "no score";
 * anything else is invalid (null).
 */
export function parseScoreInput(input: string, possible: number): { earned?: number; possible?: number } | null {
  const text = input.trim();
  if (!text) return { earned: undefined };
  const pair = text.match(/^(-?\d*\.?\d+)\s*\/\s*(\d*\.?\d+)$/);
  if (pair) return { earned: parseFloat(pair[1]!), possible: parseFloat(pair[2]!) };
  const percent = text.match(/^(-?\d*\.?\d+)\s*%$/);
  if (percent) return { earned: (parseFloat(percent[1]!) / 100) * possible };
  return /^-?\d*\.?\d+$/.test(text) ? { earned: parseFloat(text) } : null;
}

export const uid = (): string => Math.random().toString(36).slice(2, 10);
