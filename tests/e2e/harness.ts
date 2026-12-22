import { chromium, type BrowserContext, type Page } from '@playwright/test';
import type { Server } from 'node:http';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startMockPortal } from '../../mock/server.ts';

/**
 * Launches Chromium with the built extension (dist/) loaded and a mock
 * StudentVUE portal running, so tests drive the real extension against
 * realistic pages without anyone's account.
 */

const DIST = join(resolve(dirname(fileURLToPath(import.meta.url)), '../..'), 'dist');

export interface Harness {
  context: BrowserContext;
  server: Server;
  base: string;
  close: () => Promise<void>;
}

export async function launch(
  opts: { width?: number; height?: number; dark?: boolean; reducedMotion?: boolean } = {},
): Promise<Harness> {
  const { server, url } = await startMockPortal();
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'prism-')), {
    channel: 'chromium',
    headless: true,
    viewport: { width: opts.width ?? 1440, height: opts.height ?? 900 },
    colorScheme: opts.dark === false ? 'light' : 'dark',
    reducedMotion: opts.reducedMotion ? 'reduce' : 'no-preference',
    args: [`--disable-extensions-except=${DIST}`, `--load-extension=${DIST}`],
  });
  return {
    context,
    server,
    base: url,
    close: async () => {
      server.closeAllConnections();
      server.close();
      // Chromium can take a long time to shut down on Windows; Playwright reaps it either way.
      await Promise.race([context.close(), new Promise((r) => setTimeout(r, 8_000))]);
    },
  };
}

/** Signs in through the (Prism-styled) login page and waits for Prism's overview. */
export async function signIn(page: Page, base: string): Promise<void> {
  await page.goto(`${base}/PXP2_Login_Student.aspx?regenerateSessionId=True`);
  await page.locator('#ctl00_MainContent_username').fill('alex.rivera');
  await page.locator('#ctl00_MainContent_password').fill('demo');
  await page.locator('#ctl00_MainContent_Submit1').click();
  await page.locator('.prism-app .courses .course-card:not([aria-busy])').first().waitFor();
}

/** The unpacked extension's id, read from chrome://extensions (Prism has no service worker to ask). */
export async function extensionId(context: BrowserContext): Promise<string> {
  const page = await context.newPage();
  await page.goto('chrome://extensions');
  const id = await page.evaluate(async () => {
    // chrome.developerPrivate is available on chrome://extensions itself.
    const api = (chrome as unknown as { developerPrivate: { getExtensionsInfo: () => Promise<{ id: string; name: string }[]> } })
      .developerPrivate;
    const all = await api.getExtensionsInfo();
    return all.find((e) => e.name.startsWith('Prism'))?.id ?? '';
  });
  await page.close();
  return id;
}
