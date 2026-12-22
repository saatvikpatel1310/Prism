import { useEffect, useRef, useState } from 'preact/hooks';
import { cx, timeAgo } from '../../lib/format';
import { IconAlert, IconBook, IconChevronLeft, IconEye, IconEyeOff, IconMenu, IconMoon, IconRefresh, IconSearch, IconSun } from '../components/icons';
import { CoursePage } from '../pages/course/CoursePage';
import { FocusPage } from '../pages/FocusPage';
import { GpaPage } from '../pages/GpaPage';
import { OverviewPage } from '../pages/overview/OverviewPage';
import { SettingsPage } from '../pages/SettingsPage';
import {
  $currentCourse,
  $drawerOpen,
  $gradebook,
  $now,
  $paletteOpen,
  $progress,
  $refreshing,
  $route,
  $settings,
  $status,
  $theme,
  navigate,
  updateSettings,
} from '../state';
import { loadGrades, refresh, signIn } from '../sync';

/** A class id in the URL that isn't in the selected grading period. */
function MissingCourse() {
  return (
    <div class="page">
      <div class="empty" style={{ minHeight: '50vh' }}>
        <IconBook />
        <b>This class isn’t in the selected grading period</b>
        <button class="btn" onClick={() => navigate({ name: 'overview' })}>
          Back to overview
        </button>
      </div>
    </div>
  );
}

const TITLES = { overview: 'Overview', focus: 'Focus', gpa: 'GPA', settings: 'Settings' } as const;
const isMac = () => navigator.platform.includes('Mac');

/** The main column: top bar (period, refresh, stealth, theme, search) and the current page. */
export function Main() {
  const main = useRef<HTMLElement>(null);
  const [scrolled, setScrolled] = useState(false);
  const route = $route.value;
  const course = $currentCourse.value;
  const gradebook = $gradebook.value!;
  const { done, total } = $progress.value;
  const refreshing = $refreshing.value;

  useEffect(() => {
    const el = main.current;
    if (!el) return;
    const onScroll = () => setScrolled(el.scrollTop > 4);
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);

  const page =
    route.name === 'course' ? (
      course ? (
        <CoursePage course={course} />
      ) : (
        <MissingCourse />
      )
    ) : route.name === 'gpa' ? (
      <GpaPage />
    ) : route.name === 'focus' ? (
      <FocusPage />
    ) : route.name === 'settings' ? (
      <SettingsPage />
    ) : (
      <OverviewPage />
    );
  const title = route.name === 'course' ? (course?.name ?? 'Class') : TITLES[route.name];
  const updated = timeAgo(gradebook.fetchedAt, $now.value);

  return (
    <main class={cx('main', scrolled && 'scrolled')} ref={main} id="prism-main">
      <div class="topbar">
        <button class="icon-btn menu-btn" aria-label="Open navigation" onClick={() => ($drawerOpen.value = true)}>
          <IconMenu />
        </button>
        <div class="crumbs">
          {route.name !== 'overview' && (
            <button
              class="icon-btn"
              aria-label="Back to overview"
              onClick={() => navigate({ name: 'overview' })}
              style={{ width: '28px', height: '28px' }}
            >
              <IconChevronLeft />
            </button>
          )}
          <b>{title}</b>
        </div>
        <span class="topbar-spacer" />
        {gradebook.periods.length > 1 && (
          <select
            class="select"
            aria-label="Grading period"
            value={gradebook.periodIndex}
            onChange={(e) => void loadGrades(parseInt(e.currentTarget.value, 10))}
            disabled={refreshing}
          >
            {gradebook.periods.map((p) => (
              <option key={p.index} value={p.index}>
                {p.name}
              </option>
            ))}
          </select>
        )}
        <button
          class="btn btn-ghost btn-sm"
          onClick={() => void refresh()}
          disabled={refreshing}
          title="Refresh grades (R)"
          aria-label="Refresh grades"
        >
          <IconRefresh class={refreshing ? 'spin' : undefined} />
          <span class="muted refresh-label" style={{ fontWeight: 500 }}>
            {refreshing ? (total ? `${done}/${total}` : 'Updating') : `Updated ${updated}`}
          </span>
        </button>
        <button
          class="icon-btn"
          aria-label={$settings.value.stealth ? 'Show grades' : 'Hide grades (stealth mode)'}
          title="Stealth mode (.)"
          onClick={() => updateSettings({ stealth: !$settings.value.stealth })}
        >
          {$settings.value.stealth ? <IconEyeOff /> : <IconEye />}
        </button>
        <button
          class="icon-btn theme-btn"
          aria-label="Toggle theme"
          title="Toggle theme"
          onClick={() => updateSettings({ theme: $theme.value === 'dark' ? 'light' : 'dark' })}
        >
          {$theme.value === 'dark' ? <IconSun /> : <IconMoon />}
        </button>
        <button class="search-btn" onClick={() => ($paletteOpen.value = true)} aria-label="Open command palette">
          <IconSearch />
          <span class="label">Jump to…</span>
          <span class="kbd">{isMac() ? '⌘K' : 'Ctrl K'}</span>
        </button>
        {refreshing && (
          <span class="progress-line" style={{ width: `${total ? Math.max(6, (done / total) * 100) : 8}%` }} />
        )}
      </div>
      {$status.value === 'expired' && (
        <div style={{ padding: '16px 32px 0', maxWidth: '1240px', margin: '0 auto' }}>
          <div class="banner" style={{ '--gc': 'var(--g-c)', marginBottom: 0 }}>
            <IconAlert />
            <span class="grow">Your StudentVUE session ended. These are your grades from {updated}.</span>
            <button class="btn btn-sm btn-primary" onClick={signIn}>
              Sign in again
            </button>
          </div>
        </div>
      )}
      {page}
    </main>
  );
}
