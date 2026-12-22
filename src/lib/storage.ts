/**
 * Async key/value storage. Inside the extension this is chrome.storage.local;
 * anywhere else (unit tests, a plain page) it falls back to localStorage so
 * the same code runs in both. Failures are swallowed: losing a cache write
 * must never break the page.
 */

const hasChromeStorage = (): boolean => typeof chrome !== 'undefined' && !!chrome?.storage?.local;

export async function readStore<T>(key: string): Promise<T | undefined> {
  try {
    if (hasChromeStorage()) return (await chrome.storage.local.get(key))?.[key] as T | undefined;
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch {
    return undefined;
  }
}

export async function writeStore(key: string, value: unknown): Promise<void> {
  try {
    if (hasChromeStorage()) await chrome.storage.local.set({ [key]: value });
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* quota or context invalidated: the next write will try again */
  }
}

export async function removeStore(key: string): Promise<void> {
  try {
    if (hasChromeStorage()) await chrome.storage.local.remove(key);
    else localStorage.removeItem(key);
  } catch {
    /* nothing to clean up */
  }
}

/** Every stored key that starts with `prefix`. */
export async function listKeys(prefix: string): Promise<string[]> {
  try {
    const keys = hasChromeStorage()
      ? Object.keys(await chrome.storage.local.get(null))
      : Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i) ?? '');
    return keys.filter((k) => k.startsWith(prefix));
  } catch {
    return [];
  }
}

/**
 * Keys the content script reads synchronously at document_start, before
 * chrome.storage could answer. They live in the portal's own localStorage
 * (takeover, theme) and sessionStorage (classic, portal), and are mirrored
 * from the real settings whenever those change.
 */
export const PAGE_KEYS = {
  /** "0" when the user turned off automatic takeover. */
  takeover: 'prism:takeover',
  /** Last resolved theme, so the first paint is already the right colour. */
  theme: 'prism:theme',
  /** "1" while the user is browsing classic StudentVUE in this tab. */
  classic: 'prism:classic',
  /** "StudentVUE" or "ParentVUE", remembered from the login page. */
  portal: 'prism:portal',
  /** "1" after the user asked for the district's own login form. */
  loginClassic: 'prism:loginClassic',
} as const;
