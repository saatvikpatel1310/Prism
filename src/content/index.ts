import { PAGE_KEYS } from '../lib/storage';

/**
 * Content script entry, injected at document_start on every StudentVUE page.
 *
 * It decides, synchronously and before StudentVUE paints, which of three
 * things this page gets:
 *   - Home or Grade Book page (and takeover is on): stop the page and mount Prism.
 *   - Login page: restyle the district's own login form.
 *   - Any other portal page: add a floating "Open Prism" button.
 * The decision only reads the portal's own localStorage/sessionStorage,
 * because chrome.storage is async and would cost a flash of StudentVUE.
 */

const path = location.pathname;
const isLogin = /PXP2?_Login|Login_Student|Login_Parent/i.test(path);
const isTakeoverPage = /(^|\/)(Home_PXP2|PXP2_Gradebook)\.aspx$/i.test(path);
const isPortalPage = /PXP2_|Home_PXP2/i.test(path);

function safely<T>(read: () => T, fallback: T): T {
  try {
    return read();
  } catch {
    return fallback;
  }
}

const takeoverOn = safely(() => localStorage.getItem(PAGE_KEYS.takeover) !== '0', true);
const browsingClassic = safely(() => sessionStorage.getItem(PAGE_KEYS.classic) === '1', false);
/** `?prism` or `#prism` forces Prism open (the popup and the pill use it). */
const forced = /[#&?]prism\b/i.test(location.hash + location.search);
const savedTheme = safely(() => localStorage.getItem(PAGE_KEYS.theme) ?? 'dark', 'dark');

function initialTheme(): 'dark' | 'light' {
  return savedTheme === 'light' || (savedTheme === 'system' && matchMedia('(prefers-color-scheme: light)').matches)
    ? 'light'
    : 'dark';
}

function whenReady(run: () => void): void {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run, { once: true });
  else run();
}

/** Replaces the StudentVUE page with an empty document and mounts Prism into it. */
function takeOver(): void {
  window.stop();
  if (forced) sessionStorage.removeItem(PAGE_KEYS.classic);
  const html = document.documentElement;
  html.innerHTML =
    '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Prism · Grades</title></head><body></body>';
  html.className = 'prism-root';
  html.dataset.theme = initialTheme();
  html.lang = 'en';
  try {
    const icon = document.createElement('link');
    icon.rel = 'icon';
    icon.href = chrome.runtime.getURL('icons/icon32.png');
    document.head.appendChild(icon);
  } catch {
    /* extension context gone; the default icon is fine */
  }
  const root = document.createElement('div');
  root.id = 'prism';
  document.body.appendChild(root);

  import('../app/main')
    .then(({ start }) => start(root))
    .catch((err: unknown) => {
      // Never strand the student: fall back to classic StudentVUE for this tab.
      console.error('[Prism] failed to start', err);
      safely(() => sessionStorage.setItem(PAGE_KEYS.classic, '1'), undefined);
      location.reload();
    });
}

if (isTakeoverPage && ((takeoverOn && !browsingClassic) || forced)) {
  takeOver();
} else if (isLogin) {
  whenReady(() => void import('./login').then(({ enhanceLogin }) => enhanceLogin(initialTheme())));
} else if (isPortalPage) {
  whenReady(() => void import('./pill').then(({ addPill }) => addPill()));
}

// Keep the synchronous takeover flag in step with the real setting and the popup.
try {
  void chrome.storage.local.get('prism:settings').then((stored) => {
    const takeover = (stored?.['prism:settings'] as { takeover?: unknown } | undefined)?.takeover;
    if (typeof takeover === 'boolean') localStorage.setItem(PAGE_KEYS.takeover, takeover ? '1' : '0');
  });
  chrome.runtime.onMessage.addListener((message: { type?: string; value?: boolean }) => {
    if (message?.type === 'prism:takeover') localStorage.setItem(PAGE_KEYS.takeover, message.value ? '1' : '0');
    if (message?.type === 'prism:open') sessionStorage.removeItem(PAGE_KEYS.classic);
  });
} catch {
  /* not running as an extension (tests) */
}
