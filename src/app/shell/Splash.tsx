import type { ComponentChildren } from 'preact';
import { PrismMark } from '../components/PrismMark';
import { $progress } from '../state';

/** Full-screen state: loading, signed out, errors, empty terms. */
export function Splash({
  title,
  text,
  loading,
  children,
}: {
  title: string;
  text: string;
  loading?: boolean;
  children?: ComponentChildren;
}) {
  const { done, total } = $progress.value;
  return (
    <main class="splash">
      <div class="splash-inner">
        <PrismMark size={64} class="splash-mark" />
        <h1>{title}</h1>
        <p>{text}</p>
        {loading && (
          <div
            style={{ width: '220px', height: '2px', background: 'var(--surface-3)', borderRadius: '2px', overflow: 'hidden' }}
          >
            <div
              style={{
                height: '100%',
                width: `${total ? (done / total) * 100 : 12}%`,
                background: 'var(--spectrum)',
                transition: 'width 300ms',
              }}
            />
          </div>
        )}
        {children}
      </div>
    </main>
  );
}
