import { test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, signIn } from './harness';

/**
 * Renders the README images from the real extension running against the mock
 * portal (no mock-ups). Run with `npm run screenshots`.
 */

test.skip(!process.env.SCREENSHOTS, 'set SCREENSHOTS=1 (npm run screenshots) to regenerate docs/images');

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), '../../docs/images');
mkdirSync(OUT, { recursive: true });

async function shoot(page: Page, file: string, opts: { scrollTo?: number } = {}) {
  await page.bringToFront();
  if (opts.scrollTo !== undefined) {
    await page.locator('#prism-main').evaluate((el, y) => el.scrollTo(0, y), opts.scrollTo);
  }
  await page.waitForTimeout(450);
  await page.screenshot({ path: join(OUT, file) });
}

/** Toasts are transient; keep them out of the pictures. */
const hideToasts = (page: Page) => page.addStyleTag({ content: '.toasts{display:none!important}' });

test('README screenshots', async () => {
  test.setTimeout(180_000);
  const h = await launch({ width: 1440, height: 900, reducedMotion: true });
  const page = await h.context.newPage();
  await page.request.get(`${h.base}/__demo/reset`);

  await page.goto(`${h.base}/PXP2_Login_Student.aspx?regenerateSessionId=True`);
  await page.locator('.prism-login-shell').waitFor();
  await shoot(page, 'login.png');

  // First visit: everything counts as seen. Then two grades are posted and Prism refreshes.
  await signIn(page, h.base);
  await page.getByRole('button', { name: 'Dismiss welcome' }).click();
  await page.request.get(`${h.base}/__demo/post`);
  await page.keyboard.press('r');
  await page.locator('.digest').waitFor();
  await page.locator('.topbar .refresh-label', { hasText: 'Updated' }).waitFor();
  await hideToasts(page);
  await shoot(page, 'overview.png');

  await page.locator('.sidebar').getByRole('button', { name: 'AP Biology' }).click();
  await page.locator('.grade-panel').waitFor();
  await shoot(page, 'course.png');

  await page.keyboard.press('w');
  await page.getByLabel('Score for Unit 4 Test: Cell Communication').fill('96');
  await page.keyboard.press('Escape');
  // Frame the banner, the edited row and its effect on the grade.
  await page.locator('#prism-main').evaluate((el) => {
    const list = document.querySelector('.alist') as HTMLElement;
    el.scrollTo(0, list.getBoundingClientRect().top + el.scrollTop - 330);
  });
  await shoot(page, 'whatif.png');
  await page.getByRole('button', { name: 'Reset' }).click();
  await page.keyboard.press('w');

  await page.keyboard.press('f');
  await page.locator('.focus-section').first().waitFor();
  await shoot(page, 'focus.png');

  await page.keyboard.press('g');
  await page.locator('.gpa-hero').waitFor();
  await shoot(page, 'gpa.png');

  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+k');
  await page.keyboard.type('ap');
  await shoot(page, 'palette.png');
  await page.keyboard.press('Escape');

  // Light theme.
  await page.locator('.theme-btn').click();
  await shoot(page, 'overview-light.png', { scrollTo: 0 });
  await page.locator('.sidebar').getByRole('button', { name: 'Honors English 10' }).click();
  await shoot(page, 'course-light.png');
  await page.locator('.theme-btn').click();

  // Phone: overview and a class, side by side.
  const phone = await h.context.newPage();
  await phone.setViewportSize({ width: 390, height: 844 });
  await phone.goto(`${h.base}/PXP2_Gradebook.aspx?AGU=0`, { waitUntil: 'commit' });
  await phone.locator('.course-card').first().waitFor();
  await hideToasts(phone);
  await phone.waitForTimeout(600);
  const phoneOverview = await phone.screenshot();
  await phone.locator('.course-card', { hasText: 'Precalculus' }).click();
  await phone.locator('.grade-panel').waitFor();
  await phone.waitForTimeout(600);
  const phoneCourse = await phone.screenshot();
  const b64 = (b: Buffer) => `data:image/png;base64,${b.toString('base64')}`;
  const host = await h.context.newPage();
  await host.setViewportSize({ width: 960, height: 940 });
  await host.setContent(`<style>
      html,body{margin:0;background:#0b0b0f}
      .row{display:flex;gap:56px;justify-content:center;align-items:center;height:940px}
      img{width:390px;border-radius:34px;box-shadow:0 0 0 10px #1c1c24,0 30px 80px rgba(0,0,0,.6)}
    </style><div class="row"><img src="${b64(phoneOverview)}"><img src="${b64(phoneCourse)}"></div>`);
  await host.screenshot({ path: join(OUT, 'mobile.png') });

  await page.request.get(`${h.base}/__demo/reset`);
  await h.close();
});
