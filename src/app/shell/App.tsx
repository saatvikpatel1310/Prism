import { useEffect } from 'preact/hooks';
import { IconRefresh } from '../components/icons';
import { Toasts } from '../components/Toasts';
import { $drawerOpen, $gradebook, $loadError, $paletteOpen, $progress, $settings, $shortcutsOpen, $status, $theme } from '../state';
import { loadGrades, openClassic, signIn } from '../sync';
import { CommandPalette } from './CommandPalette';
import { Main } from './Main';
import { useShortcuts } from './shortcuts';
import { ShortcutsSheet } from './ShortcutsSheet';
import { Sidebar } from './Sidebar';
import { Splash } from './Splash';

/**
 * The root. Shows the app as soon as there are classes to show (cached or
 * arriving); until then, a full-screen state for loading, sign-in or errors.
 */
export function App() {
  const settings = $settings.value;
  const status = $status.value;
  const gradebook = $gradebook.value;
  const hasClasses = !!gradebook && gradebook.courses.length > 0;

  useEffect(() => {
    document.documentElement.dataset.theme = $theme.value;
  }, [$theme.value]);
  useShortcuts();

  const root = {
    class: 'prism-app',
    'data-theme': $theme.value,
    'data-stealth': String(settings.stealth),
    'data-motion': settings.reduceMotion ? 'reduce' : 'full',
    'data-drawer': $drawerOpen.value ? 'open' : 'closed',
  };

  if (hasClasses) {
    return (
      <div {...root}>
        <div class="ambient" />
        <Sidebar />
        <div class="drawer-scrim" onClick={() => ($drawerOpen.value = false)} />
        <Main />
        {$paletteOpen.value && <CommandPalette />}
        {$shortcutsOpen.value && <ShortcutsSheet />}
        <Toasts />
      </div>
    );
  }

  let splash;
  if (status === 'boot' || status === 'loading') {
    const { done, total } = $progress.value;
    splash = (
      <Splash
        title="Refracting your grades"
        text={total ? `Loading class ${Math.min(done + 1, total)} of ${total}…` : 'Connecting to StudentVUE…'}
        loading
      />
    );
  } else if (status === 'expired') {
    splash = (
      <Splash
        title="Sign in to StudentVUE"
        text="Your session ended. Sign in again and Prism will pick up right where you left off."
      >
        <button class="btn btn-primary" onClick={signIn}>
          Sign in
        </button>
      </Splash>
    );
  } else if (status === 'error') {
    splash = (
      <Splash title="Couldn’t load your grades" text={$loadError.value || 'StudentVUE didn’t respond the way Prism expected.'}>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
          <button class="btn btn-primary" onClick={() => void loadGrades()}>
            <IconRefresh /> Try again
          </button>
          <button class="btn" onClick={() => openClassic()}>
            Open classic StudentVUE
          </button>
        </div>
      </Splash>
    );
  } else {
    splash = (
      <Splash
        title="No grades published yet"
        text="StudentVUE doesn’t have any classes for this grading period. This is normal between terms."
      >
        <button class="btn" onClick={() => openClassic()}>
          Open classic StudentVUE
        </button>
      </Splash>
    );
  }

  return (
    <div {...root}>
      <div class="ambient" />
      {splash}
    </div>
  );
}
