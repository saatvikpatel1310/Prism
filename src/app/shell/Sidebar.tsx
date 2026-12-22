import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { fixed, initials, letterColor } from '../../lib/format';
import { focusItems } from '../../lib/forecast';
import { currentPct } from '../../lib/grades';
import { IconExternal, IconGauge, IconGrid, IconLayers, IconSettings, IconTarget, IconWand } from '../components/icons';
import { PrismMark } from '../components/PrismMark';
import type { Route } from '../route';
import { $courses, $editing, $gradebook, $navLinks, $route, $settings, letterOf, navigate } from '../state';
import { openClassic } from '../sync';

function NavItem({ icon, label, to, current }: { icon: JSX.Element; label: string; to: Route; current: boolean }) {
  return (
    <button class="nav-item" aria-current={current ? 'page' : undefined} onClick={() => navigate(to)}>
      {icon}
      <span class="nav-text">{label}</span>
    </button>
  );
}

/** Focus, with a count of what needs attention. */
function FocusNavItem({ current }: { current: boolean }) {
  const { missing, edge } = focusItems($courses.value, $settings.value.scale);
  const count = missing.length + edge.length;
  return (
    <button class="nav-item" aria-current={current ? 'page' : undefined} onClick={() => navigate({ name: 'focus' })}>
      <IconTarget />
      <span class="nav-text">Focus</span>
      {count > 0 && (
        <span class="nav-count" aria-label={`${count} items need attention`}>
          {count}
        </span>
      )}
    </button>
  );
}

export function Sidebar() {
  const route = $route.value;
  const student = $gradebook.value!.student;
  const [moreOpen, setMoreOpen] = useState(false);

  return (
    <aside class="sidebar" aria-label="Navigation">
      <div class="brand">
        <PrismMark class="brand-mark" />
        <span class="brand-name">Prism</span>
      </div>
      <nav class="nav-scroll">
        <NavItem icon={<IconGrid />} label="Overview" to={{ name: 'overview' }} current={route.name === 'overview'} />
        <FocusNavItem current={route.name === 'focus'} />
        <NavItem icon={<IconGauge />} label="GPA" to={{ name: 'gpa' }} current={route.name === 'gpa'} />
        <div class="nav-label">Classes</div>
        {$courses.value.map((course) => {
          const pct = currentPct(course);
          const color = letterColor(course.loaded ? letterOf(course) : undefined, pct);
          return (
            <button
              key={course.id}
              class="nav-item"
              aria-current={route.name === 'course' && route.id === course.id ? 'page' : undefined}
              onClick={() => navigate({ name: 'course', id: course.id })}
              style={{ '--gc': color }}
              title={course.name}
            >
              <span class="nav-period">{course.period ?? '·'}</span>
              <span class="nav-text">{course.name}</span>
              {$editing.value[course.id] && <IconWand style={{ width: '14px', height: '14px', color: 'var(--accent)' }} />}
              <span class="nav-grade stealth">
                {course.loaded ? (
                  pct !== undefined ? (
                    fixed(pct, 1)
                  ) : (
                    '—'
                  )
                ) : (
                  <span class="skeleton" style={{ display: 'inline-block', width: '28px', height: '12px' }} />
                )}
              </span>
            </button>
          );
        })}
        {$navLinks.value.length > 0 && (
          <>
            <button
              class="nav-label"
              style={{ display: 'flex', width: '100%', alignItems: 'center', gap: '6px' }}
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen(!moreOpen)}
            >
              More in StudentVUE <span aria-hidden="true">{moreOpen ? '−' : '+'}</span>
            </button>
            {moreOpen &&
              $navLinks.value.map((link) => (
                <button key={link.href} class="nav-item" onClick={() => openClassic(link.href)}>
                  <IconExternal />
                  <span class="nav-text">{link.name}</span>
                </button>
              ))}
          </>
        )}
      </nav>
      <div class="sidebar-foot">
        <NavItem icon={<IconSettings />} label="Settings" to={{ name: 'settings' }} current={route.name === 'settings'} />
        <button class="nav-item" onClick={() => openClassic()}>
          <IconLayers />
          <span class="nav-text">Classic StudentVUE</span>
        </button>
        <div class="me">
          {student.photo ? (
            <img
              class="avatar"
              src={student.photo}
              alt=""
              onError={(e) => (e.currentTarget.style.display = 'none')}
            />
          ) : (
            <span class="avatar">{initials(student.name || 'You')}</span>
          )}
          <div style={{ minWidth: 0 }}>
            <div class="me-name">{student.name || 'Student'}</div>
            <div class="me-sub">
              {[student.grade && `Grade ${student.grade}`, student.school].filter(Boolean).join(' · ') || 'StudentVUE'}
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
