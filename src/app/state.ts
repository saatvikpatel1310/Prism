import { computed, signal } from '@preact/signals';
import { courseGrade, currentPct, hasWhatIf, letterFor, scaleFor, type ScaleSetting } from '../lib/grades';
import { DEFAULT_GPA_SETTINGS, detectLevel, type CourseLevel, type GpaSettings } from '../lib/gpa';
import { PAGE_KEYS, writeStore } from '../lib/storage';
import { uid } from '../lib/format';
import type { Course, Gradebook, GradeScale, GradingPeriod, NavLink, WhatIf } from '../lib/types';
import { StudentVueClient } from '../studentvue/client';
import { portalBase, type PortalKind } from '../studentvue/portal';
import { parseRoute, routeHash, type Route } from './route';

/**
 * App state as Preact signals. Components read `.value` and re-render on
 * change; actions are plain functions that write signals and persist what
 * needs persisting.
 */

export type ThemeSetting = 'dark' | 'light' | 'system';

export interface Settings {
  theme: ThemeSetting;
  /** Decimal places for percentages (1-3). */
  decimals: number;
  scale: ScaleSetting;
  /** Blur every grade until hovered. */
  stealth: boolean;
  reduceMotion: boolean;
  /** Replace StudentVUE's home and Grade Book pages automatically. */
  takeover: boolean;
  gpa: GpaSettings;
  /** The welcome card was dismissed. */
  welcomed: boolean;
  /** Count what-if letters in the GPA. */
  gpaWhatIf: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  decimals: 2,
  scale: 'auto',
  stealth: false,
  reduceMotion: false,
  takeover: true,
  gpa: DEFAULT_GPA_SETTINGS,
  welcomed: false,
  gpaWhatIf: false,
};

export interface PastTerm {
  id: string;
  name: string;
  unweighted: number | null;
  weighted: number | null;
  credits: number | null;
}

/** Per-class GPA overrides, keyed by class name so they survive a new term's class IDs. */
export interface GpaCourseSettings {
  level?: CourseLevel | undefined;
  credits?: number | undefined;
  letter?: string | undefined;
}

export interface GpaData {
  courses: Record<string, GpaCourseSettings>;
  terms: PastTerm[];
  defaultCredits: number;
}

/** What the student had already seen, to badge new grades and show "since your last visit". */
export interface Snapshot {
  at: number;
  courses: Record<string, { pct: number | undefined; scores: Record<string, string> }>;
}

export type LoadStatus = 'boot' | 'loading' | 'ready' | 'expired' | 'error';

export interface Toast {
  id: string;
  text: string;
  tone: 'ok' | 'warn' | 'err';
}

/** The portal this tab belongs to. */
export const BASE = portalBase();
/** Before v1.2 grade data was keyed by portal alone; see migrateLegacyData in sync.ts. */
export const LEGACY_PREFIX = `prism:${new URL(BASE).host}${new URL(BASE).pathname}`;

/**
 * Grade data is stored per portal *and* per student, so siblings sharing a
 * browser never see each other's grades, not even for the instant before a
 * refresh. Set once the signed-in student is known.
 */
let student = 'anon';
export const setStudent = (key: string): void => {
  student = key;
};
const prefix = () => `${LEGACY_PREFIX}:${student}`;

export const KEYS = {
  settings: 'prism:settings',
  lastPortal: 'prism:lastPortal',
  cache: () => `${prefix()}:gradebook`,
  gpa: () => `${prefix()}:gpa`,
  /** Name and start date: next year's "Semester 1" must not compare against this year's. */
  snapshot: (period: Pick<GradingPeriod, 'name' | 'start'>) => `${prefix()}:seen:${period.name}@${period.start ?? ''}`,
};

const PORTAL = (sessionStorage.getItem(PAGE_KEYS.portal) ?? 'StudentVUE') as PortalKind;
export const client = new StudentVueClient(BASE, PORTAL);

export const $gradebook = signal<Gradebook | null>(null);
export const $status = signal<LoadStatus>('boot');
export const $refreshing = signal(false);
export const $progress = signal({ done: 0, total: 0 });
export const $loadError = signal('');
export const $route = signal<Route>(parseRoute(location.hash));
export const $settings = signal<Settings>(DEFAULT_SETTINGS);
export const $gpaData = signal<GpaData>({ courses: {}, terms: [], defaultCredits: 1 });
/** What-if changes per class id. Session-only on purpose: nothing hypothetical is ever saved. */
export const $whatIfs = signal<Record<string, WhatIf>>({});
/** Which classes are in what-if mode. */
export const $editing = signal<Record<string, boolean>>({});
export const $snapshot = signal<Snapshot | null>(null);
export const $navLinks = signal<NavLink[]>([]);
export const $toasts = signal<Toast[]>([]);
export const $paletteOpen = signal(false);
/** The palette's search text. A signal so keys typed before its input mounts aren't lost. */
export const $paletteQuery = signal('');
export const $drawerOpen = signal(false);
export const $shortcutsOpen = signal(false);
export const $prefersDark = signal(typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)').matches : true);
/** Ticks every 30 s so "Updated 3 min ago" stays current. */
export const $now = signal(Date.now());

export const $theme = computed<'dark' | 'light'>(() => {
  const theme = $settings.value.theme;
  return theme === 'system' ? ($prefersDark.value ? 'dark' : 'light') : theme;
});
export const $courses = computed(() => $gradebook.value?.courses ?? []);
export const $currentCourse = computed(() => {
  const route = $route.value;
  return route.name === 'course' ? $courses.value.find((c) => c.id === route.id) : undefined;
});
export const $coursesWithWhatIf = computed(() =>
  $courses.value.filter((c) => $editing.value[c.id] && hasWhatIf($whatIfs.value[c.id])),
);

/** Keeps the route in sync with the address bar and the theme with the OS. Called once at start. */
export function installGlobalListeners(): void {
  addEventListener('hashchange', () => {
    const route = parseRoute(location.hash);
    if (routeHash(route) !== routeHash($route.value)) {
      $route.value = route;
      document.querySelector('.prism-app .main')?.scrollTo({ top: 0 });
    }
  });
  matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', (e) => ($prefersDark.value = e.matches));
  setInterval(() => ($now.value = Date.now()), 30_000);
}

export function navigate(route: Route): void {
  $drawerOpen.value = false;
  const hash = routeHash(route);
  if (hash !== location.hash) location.hash = hash;
  $route.value = route;
  document.querySelector('.prism-app .main')?.scrollTo({ top: 0 });
}

export function toast(text: string, tone: Toast['tone'] = 'ok'): void {
  const item: Toast = { id: uid(), text, tone };
  $toasts.value = [...$toasts.value, item].slice(-3);
  setTimeout(() => ($toasts.value = $toasts.value.filter((t) => t.id !== item.id)), 3400);
}

export function updateSettings(patch: Partial<Settings>): void {
  $settings.value = { ...$settings.value, ...patch };
  void writeStore(KEYS.settings, $settings.value);
}

export function updateGpaSettings(patch: Partial<GpaSettings>): void {
  updateSettings({ gpa: { ...$settings.value.gpa, ...patch } });
}

export function updateGpaData(patch: Partial<GpaData>): void {
  $gpaData.value = { ...$gpaData.value, ...patch };
  void writeStore(KEYS.gpa(), $gpaData.value);
}

export function updateGpaCourse(courseName: string, patch: GpaCourseSettings): void {
  const next: GpaCourseSettings = { ...($gpaData.value.courses[courseName] ?? {}), ...patch };
  for (const key of Object.keys(next) as (keyof GpaCourseSettings)[]) if (next[key] === undefined) delete next[key];
  updateGpaData({ courses: { ...$gpaData.value.courses, [courseName]: next } });
}

export function updateTerm(id: string, patch: Partial<PastTerm>): void {
  updateGpaData({ terms: $gpaData.value.terms.map((t) => (t.id === id ? { ...t, ...patch } : t)) });
}

/** The letter scale in effect for a class. */
export const scaleOf = (course: Course | undefined): GradeScale => scaleFor(course, $settings.value.scale);

/**
 * The letter to show. On "auto", StudentVUE's own mark is shown for the real
 * grade (it may reflect rules Prism can't see); what-if grades and forced
 * scales use Prism's scale.
 */
export function letterOf(course: Course, pct = currentPct(course)): string | undefined {
  if ($settings.value.scale === 'auto' && course.mark && /^[A-F][+-]?$/i.test(course.mark) && pct === currentPct(course)) {
    return course.mark.toUpperCase();
  }
  return letterFor(pct, scaleOf(course), course) ?? (course.mark || undefined);
}

export interface GpaRow {
  level: CourseLevel;
  credits: number;
  /** The letter counted: an override, a what-if letter, or the real one. */
  letter: string | undefined;
  official: string | undefined;
  overridden: boolean;
  whatIf: boolean;
}

export function gpaEntry(course: Course): GpaRow {
  const saved = $gpaData.value.courses[course.name] ?? {};
  const official = letterOf(course);
  const whatIf = $whatIfs.value[course.id];
  const whatIfLetter =
    $settings.value.gpaWhatIf && $editing.value[course.id] && hasWhatIf(whatIf)
      ? letterFor(courseGrade(course, whatIf).pct, scaleOf(course), course)
      : undefined;
  return {
    level: saved.level ?? detectLevel(course.name),
    credits: saved.credits ?? $gpaData.value.defaultCredits,
    letter: saved.letter ?? whatIfLetter ?? official,
    official,
    overridden: !!saved.letter,
    whatIf: !saved.letter && !!whatIfLetter && whatIfLetter !== official,
  };
}
