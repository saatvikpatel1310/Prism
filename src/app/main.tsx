import { Component, render, type ComponentChildren } from 'preact';
import { PrismMark } from './components/PrismMark';
import { App } from './shell/App';
import { $status, $theme, installGlobalListeners } from './state';
import { clearCache, initSync, loadGrades, openClassic } from './sync';

/**
 * Last line of defence: if rendering ever throws (an unexpected shape from a
 * district Prism hasn't seen), clear the cache that may hold the bad data and
 * offer a way out instead of a blank page.
 */
class ErrorBoundary extends Component<{ children: ComponentChildren }, { error?: Error }> {
  override state: { error?: Error } = {};

  override componentDidCatch(error: Error) {
    console.error('[Prism]', error);
    void clearCache();
    this.setState({ error });
  }

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div class="prism-app" data-theme={$theme.value}>
        <div class="ambient" />
        <main class="splash">
          <div class="splash-inner">
            <PrismMark size={64} class="splash-mark" />
            <h1>Prism hit a snag</h1>
            <p>
              Something in your StudentVUE data surprised Prism. Your grades are safe. Reload, or use classic StudentVUE
              for now.
            </p>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
              <button class="btn btn-primary" onClick={() => location.reload()}>
                Reload
              </button>
              <button class="btn" onClick={() => openClassic()}>
                Open classic StudentVUE
              </button>
            </div>
            <pre class="log" style={{ maxWidth: '440px', textAlign: 'left' }}>
              {String(error.message || error)}
            </pre>
          </div>
        </main>
      </div>
    );
  }
}

/** Mounts Prism into the emptied StudentVUE page and starts loading grades. */
export async function start(root: HTMLElement): Promise<void> {
  installGlobalListeners();
  await initSync();
  render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>,
    root,
  );
  if ($status.value === 'boot') $status.value = 'loading';
  void loadGrades();
}
