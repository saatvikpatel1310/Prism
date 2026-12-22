import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { letterColor } from '../../lib/format';
import { fuzzyScore } from '../../lib/fuzzy';
import { currentPct } from '../../lib/grades';
import {
  IconEye,
  IconEyeOff,
  IconExternal,
  IconGauge,
  IconGrid,
  IconLogOut,
  IconMoon,
  IconRefresh,
  IconSearch,
  IconSettings,
  IconSun,
  IconTarget,
  IconWand,
} from '../components/icons';
import {
  $courses,
  $currentCourse,
  $editing,
  $navLinks,
  $paletteOpen,
  $paletteQuery,
  $settings,
  $shortcutsOpen,
  $theme,
  letterOf,
  navigate,
  updateSettings,
} from '../state';
import { openClassic, refresh } from '../sync';
import { setEditing } from '../whatif';

interface Command {
  id: string;
  group: string;
  label: string;
  hint?: string | undefined;
  icon: JSX.Element;
  run: () => void;
}

/** Ctrl/⌘K: jump to any page or class, or run any action, by typing a few letters. */
export function CommandPalette() {
  const query = $paletteQuery.value;
  const setQuery = (text: string) => ($paletteQuery.value = text);
  const [selected, setSelected] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const listbox = useRef<HTMLDivElement>(null);
  const course = $currentCourse.value;

  const commands = useMemo(() => {
    const list: Command[] = [
      { id: 'ov', group: 'Go to', label: 'Overview', icon: <IconGrid />, run: () => navigate({ name: 'overview' }) },
      {
        id: 'focus',
        group: 'Go to',
        label: 'Focus: what matters most',
        hint: 'F',
        icon: <IconTarget />,
        run: () => navigate({ name: 'focus' }),
      },
      { id: 'gpa', group: 'Go to', label: 'GPA calculator', icon: <IconGauge />, run: () => navigate({ name: 'gpa' }) },
      {
        id: 'keys',
        group: 'Go to',
        label: 'Keyboard shortcuts',
        hint: '?',
        icon: <IconSearch />,
        run: () => ($shortcutsOpen.value = true),
      },
      { id: 'set', group: 'Go to', label: 'Settings', icon: <IconSettings />, run: () => navigate({ name: 'settings' }) },
    ];
    $courses.value.forEach((c, i) => {
      list.push({
        id: `c${c.id}`,
        group: 'Classes',
        label: c.name,
        hint: i < 9 ? String(i + 1) : undefined,
        icon: <span class="nav-dot" style={{ '--gc': letterColor(c.loaded ? letterOf(c) : undefined, currentPct(c)) }} />,
        run: () => navigate({ name: 'course', id: c.id }),
      });
    });
    if (course) {
      const on = !!$editing.value[course.id];
      list.push({
        id: 'wi',
        group: 'Actions',
        label: on ? `Turn off What-if for ${course.name}` : `What-if mode for ${course.name}`,
        hint: 'W',
        icon: <IconWand />,
        run: () => setEditing(course.id, !on),
      });
    }
    const dark = $theme.value === 'dark';
    const stealth = $settings.value.stealth;
    list.push(
      { id: 'rf', group: 'Actions', label: 'Refresh grades', hint: 'R', icon: <IconRefresh />, run: () => void refresh() },
      {
        id: 'th',
        group: 'Actions',
        label: `Switch to ${dark ? 'light' : 'dark'} theme`,
        icon: dark ? <IconSun /> : <IconMoon />,
        run: () => updateSettings({ theme: dark ? 'light' : 'dark' }),
      },
      {
        id: 'st',
        group: 'Actions',
        label: stealth ? 'Turn off stealth mode' : 'Stealth mode (blur grades)',
        hint: '.',
        icon: stealth ? <IconEye /> : <IconEyeOff />,
        run: () => updateSettings({ stealth: !stealth }),
      },
      { id: 'cl', group: 'StudentVUE', label: 'Classic StudentVUE', icon: <IconLogOut />, run: () => openClassic() },
    );
    for (const link of $navLinks.value) {
      list.push({
        id: `n${link.href}`,
        group: 'StudentVUE',
        label: link.name,
        icon: <IconExternal />,
        run: () => openClassic(link.href),
      });
    }
    return list;
  }, [course?.id]);

  const results = query
    ? commands
        .map((c) => ({ c, score: fuzzyScore(query, `${c.label} ${c.group}`) }))
        .filter((r) => r.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((r) => r.c)
    : commands;

  useEffect(() => {
    input.current?.focus();
    return () => ($paletteQuery.value = '');
  }, []);
  useEffect(() => setSelected(0), [query]);
  useEffect(() => {
    listbox.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [selected]);

  const run = (command: Command | undefined) => {
    if (!command) return;
    $paletteOpen.value = false;
    command.run();
  };

  let lastGroup = '';
  return (
    <div class="scrim" onMouseDown={(e) => e.target === e.currentTarget && ($paletteOpen.value = false)}>
      <div class="palette" role="dialog" aria-modal="true" aria-label="Command palette">
        <div class="palette-input">
          <IconSearch />
          <input
            ref={input}
            value={query}
            placeholder="Search classes and actions…"
            role="combobox"
            aria-expanded="true"
            aria-controls="prism-palette-list"
            aria-activedescendant={results[selected] ? `pi-${results[selected].id}` : undefined}
            onInput={(e) => setQuery(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelected((i) => Math.min(results.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelected((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                run(results[selected]);
              } else if (e.key === 'Tab') {
                e.preventDefault();
              }
            }}
          />
          <span class="kbd">Esc</span>
        </div>
        <div class="palette-list" id="prism-palette-list" role="listbox" ref={listbox}>
          {results.length === 0 && <div class="empty">No matches for “{query}”</div>}
          {results.map((c, i) => {
            const heading = !query && c.group !== lastGroup ? c.group : null;
            lastGroup = c.group;
            return (
              <div key={c.id}>
                {heading && <div class="palette-group">{heading}</div>}
                <button
                  id={`pi-${c.id}`}
                  class="palette-item"
                  role="option"
                  aria-selected={i === selected}
                  onMouseMove={() => setSelected(i)}
                  onClick={() => run(c)}
                >
                  {c.icon}
                  <span class="pi-text">{c.label}</span>
                  {c.hint && <span class="kbd">{c.hint}</span>}
                </button>
              </div>
            );
          })}
        </div>
        <div class="palette-foot">
          <span>
            <span class="kbd">↑</span>
            <span class="kbd">↓</span> to move
          </span>
          <span>
            <span class="kbd">↵</span> to open
          </span>
          <span>
            <span class="kbd">.</span> stealth
          </span>
        </div>
      </div>
    </div>
  );
}
