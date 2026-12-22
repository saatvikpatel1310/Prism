import { useEffect, useRef } from 'preact/hooks';
import { IconClose } from '../components/icons';
import { $shortcutsOpen } from '../state';
import { SHORTCUTS } from './shortcuts';

/** The "?" sheet listing every keyboard shortcut. */
export function ShortcutsSheet() {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => close.current?.focus(), []);
  return (
    <div class="scrim" onMouseDown={(e) => e.target === e.currentTarget && ($shortcutsOpen.value = false)}>
      <div class="palette sheet" role="dialog" aria-modal="true" aria-labelledby="keys-h">
        <div class="panel-head" style={{ padding: '18px 20px 0' }}>
          <h2 class="panel-title" id="keys-h">
            Keyboard shortcuts
          </h2>
          <button
            ref={close}
            class="icon-btn"
            style={{ marginLeft: 'auto' }}
            aria-label="Close"
            onClick={() => ($shortcutsOpen.value = false)}
          >
            <IconClose />
          </button>
        </div>
        <div class="keys-grid">
          {SHORTCUTS.map(([keys, action]) => (
            <div key={action + keys.join()} class="keys-row">
              <span class="keys">
                {keys.map((k) => (
                  <span key={k} class="kbd">
                    {k}
                  </span>
                ))}
              </span>
              <span class="dim">{action}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
