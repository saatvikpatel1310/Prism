import { useEffect } from 'preact/hooks';
import {
  $courses,
  $drawerOpen,
  $paletteOpen,
  $paletteQuery,
  $route,
  $settings,
  $shortcutsOpen,
  navigate,
  updateSettings,
} from '../state';
import { refresh } from '../sync';

/** True while the user is typing into a field, when single-key shortcuts must stay out of the way. */
export const isTyping = (e: Event): boolean =>
  !!(e.target as Element | null)?.closest?.('input, textarea, select, [contenteditable]');

export const SHORTCUTS: [keys: string[], action: string][] = [
  [['Ctrl', 'K'], 'Jump to anything'],
  [['/'], 'Jump to anything'],
  [['1–9'], 'Open a class'],
  [['F'], 'Focus page'],
  [['G'], 'GPA page'],
  [['W'], 'What-if mode (on a class)'],
  [['R'], 'Refresh grades'],
  [['.'], 'Stealth mode'],
  [['Esc'], 'Back to overview'],
  [['?'], 'This sheet'],
];

/** Global keyboard shortcuts. (W lives on the class page, which owns what-if mode.) */
export function useShortcuts(): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        $paletteOpen.value = !$paletteOpen.value;
        return;
      }
      // Escape closes the topmost layer, leaves a text field (so shortcuts work again), then backs out to the overview.
      if (e.key === 'Escape') {
        if ($shortcutsOpen.value) $shortcutsOpen.value = false;
        else if ($paletteOpen.value) $paletteOpen.value = false;
        else if ($drawerOpen.value) $drawerOpen.value = false;
        else if (isTyping(e)) (e.target as HTMLElement).blur();
        else if ($route.value.name !== 'overview') navigate({ name: 'overview' });
        return;
      }
      // Keys typed in the instant between Ctrl+K and the palette's input mounting belong to its query.
      if ($paletteOpen.value && !isTyping(e) && e.key.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        $paletteQuery.value += e.key;
        return;
      }
      if (isTyping(e) || e.metaKey || e.ctrlKey || e.altKey || $paletteOpen.value || $shortcutsOpen.value) return;

      if (e.key === '?') {
        e.preventDefault();
        $shortcutsOpen.value = true;
      } else if (e.key === '/') {
        e.preventDefault();
        $paletteOpen.value = true;
      } else if (e.key === '.') {
        updateSettings({ stealth: !$settings.value.stealth });
      } else if (e.key === 'f' || e.key === 'F') {
        navigate({ name: 'focus' });
      } else if (e.key === 'g' || e.key === 'G') {
        navigate({ name: 'gpa' });
      } else if (e.key === 'r' || e.key === 'R') {
        void refresh();
      } else if (/^[1-9]$/.test(e.key)) {
        const course = $courses.value[parseInt(e.key, 10) - 1];
        if (course) navigate({ name: 'course', id: course.id });
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
}
