import { $toasts } from '../state';

const TONE = { ok: 'var(--g-a)', warn: 'var(--g-c)', err: 'var(--g-f)' } as const;

export function Toasts() {
  return (
    <div class="toasts" role="status" aria-live="polite">
      {$toasts.value.map((t) => (
        <div key={t.id} class="toast" style={{ '--gc': TONE[t.tone] }}>
          <span class="nav-dot" />
          {t.text}
        </div>
      ))}
    </div>
  );
}
