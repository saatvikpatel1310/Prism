import { batch, effect } from '@preact/signals';
import { DEFAULT_GPA_SETTINGS } from '../lib/gpa';
import { currentPct } from '../lib/grades';
import { PAGE_KEYS, listKeys, readStore, removeStore, writeStore } from '../lib/storage';
import type { Assignment, Course, Gradebook } from '../lib/types';
import { AuthError, CACHE_VERSION, type PortalContext } from '../studentvue/client';
import { loginUrl, studentKey } from '../studentvue/portal';
import {
  $gpaData,
  $gradebook,
  $loadError,
  $navLinks,
  $progress,
  $refreshing,
  $settings,
  $snapshot,
  $status,
  BASE,
  DEFAULT_SETTINGS,
  KEYS,
  LEGACY_PREFIX,
  client,
  setStudent,
  toast,
  type GpaData,
  type Settings,
  type Snapshot,
} from './state';

/**
 * Loading grades, caching them, and remembering what the student has seen.
 *
 * Prism opens instantly from the last cached gradebook, then refreshes in the
 * background and swaps classes in as each one arrives.
 */

const MINUTE = 60_000;
/** Refresh when the tab comes back after this long. */
const STALE_AFTER = 10 * MINUTE;
/** While the student is active, check the session this often so expiry is noticed early. */
const PING_EVERY = 8 * MINUTE;
const IDLE_AFTER = 15 * MINUTE;

/** Context from the last load, reused so switching periods skips the Grade Book page. */
let cachedContext: PortalContext | undefined;
/** Increments per load, so a slow earlier load can't overwrite a newer one. */
let loadSeq = 0;

/**
 * v1.0 and v1.1 stored grade data per portal, not per student. Past terms and
 * GPA overrides were typed in by hand, so they move to the first student seen;
 * the cache and snapshots are rebuilt on the next load, so they're dropped.
 */
async function migrateLegacyData(): Promise<void> {
  const legacyGpa = `${LEGACY_PREFIX}:gpa`;
  const gpa = await readStore<GpaData>(legacyGpa);
  if (gpa && !(await readStore(KEYS.gpa()))) await writeStore(KEYS.gpa(), gpa);
  const stale = await listKeys(`${LEGACY_PREFIX}:seen:`);
  for (const key of [legacyGpa, `${LEGACY_PREFIX}:gradebook`, ...stale]) await removeStore(key);
}

export async function initSync(): Promise<void> {
  // Know who is signed in before showing anything cached. An expired session
  // is handled by the first load; here it just means "nobody yet".
  const summary = await client.identify().catch(() => undefined);
  setStudent(studentKey(summary));
  await migrateLegacyData();

  const [settings, gpa, cache] = await Promise.all([
    readStore<Partial<Settings>>(KEYS.settings),
    readStore<Partial<GpaData>>(KEYS.gpa()),
    readStore<Gradebook>(KEYS.cache()),
  ]);
  batch(() => {
    if (settings) {
      $settings.value = {
        ...DEFAULT_SETTINGS,
        ...settings,
        gpa: {
          ...DEFAULT_GPA_SETTINGS,
          ...(settings.gpa ?? {}),
          boost: { ...DEFAULT_GPA_SETTINGS.boost, ...(settings.gpa?.boost ?? {}) },
        },
      };
    }
    if (gpa) $gpaData.value = { ...$gpaData.value, ...gpa };
    if (cache && cache.version === CACHE_VERSION && cache.courses?.length) {
      $gradebook.value = cache;
      $status.value = 'ready';
    }
  });
  const period = cache?.periods?.[cache.periodIndex];
  if (period) $snapshot.value = (await readStore<Snapshot>(KEYS.snapshot(period))) ?? null;

  // Lets the toolbar popup offer "Open my StudentVUE" from any tab.
  void writeStore(KEYS.lastPortal, { url: new URL('PXP2_Gradebook.aspx?AGU=0', BASE).href, at: Date.now() });

  // Mirror what the content script needs synchronously at document_start.
  effect(() => {
    const { theme, takeover } = $settings.value;
    try {
      localStorage.setItem(PAGE_KEYS.theme, theme);
      localStorage.setItem(PAGE_KEYS.takeover, takeover ? '1' : '0');
    } catch {
      /* storage disabled */
    }
  });

  addEventListener('pagehide', saveSnapshot);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveSnapshot();
    else if (isIdleAndReady() && Date.now() - $gradebook.value!.fetchedAt > STALE_AFTER) void refresh();
  });

  let lastActive = Date.now();
  for (const type of ['pointerdown', 'keydown', 'wheel']) {
    addEventListener(type, () => (lastActive = Date.now()), { passive: true });
  }
  setInterval(() => {
    if (document.visibilityState !== 'visible' || Date.now() - lastActive > IDLE_AFTER || !isIdleAndReady()) return;
    void client.ping().then((alive) => {
      if (!alive) $status.value = 'expired';
    });
  }, PING_EVERY);
}

const isIdleAndReady = () => $status.value === 'ready' && !$refreshing.value && !!$gradebook.value;

/** Identity of a score: any change to status, points earned or possible makes it "new". */
const scoreKey = (a: Assignment) => `${a.status}:${a.earned ?? ''}/${a.possible ?? ''}`;

export function takeSnapshot(gradebook: Gradebook): Snapshot {
  const snapshot: Snapshot = { at: Date.now(), courses: {} };
  for (const course of gradebook.courses) {
    if (!course.loaded || course.error) continue;
    const scores: Record<string, string> = {};
    for (const a of course.assignments) if (a.status !== 'ungraded') scores[a.id] = scoreKey(a);
    snapshot.courses[course.id] = { pct: currentPct(course), scores };
  }
  return snapshot;
}

/** Records the current grades as seen, when the student leaves the page. */
function saveSnapshot(): void {
  const gradebook = $gradebook.value;
  if (!gradebook || $status.value !== 'ready' || $refreshing.value) return;
  const period = gradebook.periods[gradebook.periodIndex];
  if (period) void writeStore(KEYS.snapshot(period), takeSnapshot(gradebook));
}

export function markAllSeen(): void {
  const gradebook = $gradebook.value;
  if (!gradebook) return;
  const snapshot = takeSnapshot(gradebook);
  $snapshot.value = snapshot;
  const period = gradebook.periods[gradebook.periodIndex];
  if (period) void writeStore(KEYS.snapshot(period), snapshot);
  toast('All caught up');
}

/** True for a score that appeared or changed since the student last looked. */
export function isNew(courseId: string, a: Assignment): boolean {
  const seen = $snapshot.value?.courses[courseId];
  if (!seen || a.status === 'ungraded') return false;
  const key = seen.scores[a.id];
  return key === undefined || key !== scoreKey(a);
}

/** How far a class grade moved since the last visit (0 for no change, undefined if unknown). */
export function changeSinceVisit(course: Course): number | undefined {
  const before = $snapshot.value?.courses[course.id]?.pct;
  const now = currentPct(course);
  if (before === undefined || now === undefined) return undefined;
  const delta = now - before;
  return Math.abs(delta) < 0.005 ? 0 : delta;
}

export async function loadGrades(periodIndex?: number): Promise<void> {
  const seq = ++loadSeq;
  const previous = $gradebook.value;
  const samePeriod = periodIndex === undefined || previous?.periodIndex === periodIndex;
  batch(() => {
    $refreshing.value = true;
    $loadError.value = '';
    $progress.value = { done: 0, total: 0 };
    if (!previous || !samePeriod) $status.value = previous && !samePeriod ? 'ready' : 'loading';
  });

  try {
    const result = await client.gradebook({
      ctx: cachedContext,
      periodIndex,
      onProgress: (progress) => {
        if (seq !== loadSeq || !progress.courses) return;
        $progress.value = { done: progress.done, total: progress.total };
        // Keep showing the cached version of a class until its fresh copy arrives.
        const cached = previous && samePeriod ? previous.courses : [];
        const courses = progress.courses.map((c) => (c.loaded ? c : (cached.find((p) => p.id === c.id) ?? c)));
        const current: Gradebook =
          $gradebook.value && samePeriod
            ? $gradebook.value
            : {
                version: CACHE_VERSION,
                fetchedAt: Date.now(),
                student: previous?.student ?? { name: '', firstName: '' },
                periods: previous?.periods ?? [],
                periodIndex: periodIndex ?? previous?.periodIndex ?? 0,
                courses: [],
              };
        $gradebook.value = { ...current, periodIndex: periodIndex ?? current.periodIndex, courses };
        if ($status.value === 'loading' && progress.total > 0) $status.value = 'ready';
      },
    });
    if (seq !== loadSeq) return;
    cachedContext = result.ctx;

    const gradebook = result.gradebook;
    const period = gradebook.periods[gradebook.periodIndex] ?? { name: '', start: undefined };
    let snapshot = await readStore<Snapshot>(KEYS.snapshot(period));
    if (!snapshot) {
      // First visit to this period: everything already there counts as seen.
      snapshot = takeSnapshot(gradebook);
      void writeStore(KEYS.snapshot(period), snapshot);
    }
    batch(() => {
      $gradebook.value = gradebook;
      $snapshot.value = snapshot ?? null;
      $status.value = 'ready';
      $refreshing.value = false;
    });
    void writeStore(KEYS.cache(), gradebook);
    if (!$navLinks.value.length) {
      client
        .navigation(cachedContext?.gradebookHtml)
        .then((links) => ($navLinks.value = links))
        .catch(() => {});
    }
  } catch (err) {
    if (seq !== loadSeq) return;
    $refreshing.value = false;
    if (err instanceof AuthError) {
      $status.value = 'expired';
      return;
    }
    $loadError.value = (err as Error).message || 'Something went wrong.';
    if ($gradebook.value?.courses.some((c) => c.loaded)) {
      $status.value = 'ready';
      toast($loadError.value, 'err');
    } else {
      $status.value = 'error';
    }
  }
}

export const refresh = (): Promise<void> => loadGrades($gradebook.value?.periodIndex);

export function signIn(): void {
  location.href = loginUrl(BASE, client.portal);
}

/** Leaves Prism for classic StudentVUE in this tab (a floating button brings the student back). */
export function openClassic(href?: string): void {
  sessionStorage.setItem(PAGE_KEYS.classic, '1');
  location.href = href ?? new URL('PXP2_Gradebook.aspx?AGU=0', BASE).href;
}

export async function clearCache(): Promise<void> {
  await removeStore(KEYS.cache());
  toast('Cached grades cleared');
}
