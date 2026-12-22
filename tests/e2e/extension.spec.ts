import { expect, test, type Page } from '@playwright/test';
import { extensionId, launch, signIn, type Harness } from './harness';

/**
 * End-to-end: the built extension in real Chromium against the mock portal,
 * asserting on what a student actually sees and does.
 */

let h: Harness;
let page: Page;
const errors: string[] = [];

test.beforeAll(async () => {
  h = await launch();
});
test.afterAll(async () => h?.close());

test.beforeEach(async () => {
  errors.length = 0;
  page = await h.context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
});
test.afterEach(async () => {
  expect(errors, 'no uncaught page errors').toEqual([]);
  await page.close();
});

const openCourse = (name: string) => page.locator('.sidebar').getByRole('button', { name }).click();

test('restyles the login page around the district’s own form', async () => {
  await page.goto(`${h.base}/PXP2_Login_Student.aspx?regenerateSessionId=True`);
  const shell = page.locator('.prism-login-shell');
  await expect(shell).toBeVisible();
  await expect(shell.locator('.district')).toHaveText('Northwood Unified School District (demo)');
  // The district's real inputs were moved in, not copied, so the form still posts to the district.
  await expect(shell.locator('#ctl00_MainContent_username')).toHaveCount(1);
  await expect(page.locator('#aspnetForm .prism-login-shell')).toHaveCount(1);
  await expect(shell.getByRole('button', { name: 'Forgot Password?' })).toBeVisible();
});

test('shows a login error from the district', async () => {
  await page.goto(`${h.base}/PXP2_Login_Student.aspx`);
  await page.locator('#ctl00_MainContent_username').fill('alex');
  await page.locator('#ctl00_MainContent_Submit1').click();
  await expect(page.locator('.prism-error')).toHaveText('Invalid user ID or password.');
});

test('takes over the Grade Book with every class and exact grades', async () => {
  await signIn(page, h.base);
  await expect(page.locator('.hello h1')).toContainText('Alex');
  await expect(page.locator('.course-card')).toHaveCount(7);
  await expect(page.locator('.course-card', { hasText: 'AP Biology' }).locator('.cc-pct')).toContainText('86.13');
  await expect(page.locator('.sidebar .nav-item', { hasText: 'Advisory' })).toContainText('—');
});

test('a class page explains the exact grade and the rounding', async () => {
  await signIn(page, h.base);
  await openCourse('AP Biology');
  await expect(page.locator('.course-head h1')).toHaveText('AP Biology');
  await expect(page.locator('.grade-panel')).toContainText('StudentVUE shows');
  await expect(page.locator('.grade-panel')).toContainText('StudentVUE rounds it to 86.1%');
  await expect(page.locator('.cat-row')).toHaveCount(3);
  // Work hidden from the portal is never listed, even though it counts.
  await openCourse('AP World History');
  await expect(page.locator('.arow', { hasText: 'Teacher-only quiz' })).toHaveCount(0);
});

test('what-if mode recomputes the grade live and resets cleanly', async () => {
  await signIn(page, h.base);
  await openCourse('AP Biology');
  await page.keyboard.press('w');
  const banner = page.locator('.whatif-banner');
  await expect(banner).toBeVisible();
  await page.getByLabel('Score for Unit 4 Test: Cell Communication').fill('100');
  await expect(banner.locator('.wb-to')).not.toHaveText(/86\.13/);
  await expect(banner).toContainText('B → B+');
  await page.keyboard.press('Escape'); // leaves the field…
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(banner).toContainText('Edit any score');
  await page.keyboard.press('w'); // …so shortcuts work again
  await expect(banner).toHaveCount(0);
});

test('"What do I need?" solves for a target', async () => {
  await signIn(page, h.base);
  await openCourse('AP Biology');
  const solver = page.locator('.panel', { hasText: 'What do I need?' });
  // B+ starts at 87; StudentVUE rounds to one decimal, so 86.95% is enough.
  await solver.getByRole('button', { name: 'B+', exact: true }).click();
  await expect(solver.locator('.answer-text')).toContainText('to reach 86.95% (B+)');
  await solver.getByRole('button', { name: 'A-', exact: true }).click();
  await expect(solver.locator('.answer-text')).toContainText('more than the assignment is worth');
  await solver.getByRole('button', { name: 'Final exam' }).click();
  await expect(solver.locator('.answer-big')).toHaveText(/%$/);
});

test('Focus ranks missing work, and "Try it" opens it in what-if mode', async () => {
  await signIn(page, h.base);
  await page.keyboard.press('f');
  const missing = page.locator('.focus-section', { hasText: 'Turn these in' }).locator('.focus-row');
  await expect(missing).toHaveCount(3);
  await expect(missing.first()).toContainText('LEQ Draft');
  await missing.first().getByRole('button', { name: 'Try it' }).click();
  await expect(page.locator('.course-head h1')).toHaveText('AP World History: Modern');
  await expect(page.locator('.whatif-banner')).toContainText('C- → B-');
});

test('the GPA page responds to a letter override', async () => {
  await signIn(page, h.base);
  await page.keyboard.press('g');
  const weighted = page.locator('.gpa-tile', { hasText: 'Weighted' }).first().locator('.gpa-big');
  await expect(weighted).toHaveText('3.62');
  await page.getByLabel('Letter for Precalculus').selectOption('A');
  await expect(weighted).toHaveText('3.78');
  await page.getByRole('button', { name: 'Reset letters' }).click();
  await expect(weighted).toHaveText('3.62');
});

test('the command palette jumps anywhere', async () => {
  await signIn(page, h.base);
  await page.keyboard.press('Control+k');
  await page.keyboard.type('chem');
  const items = page.locator('.palette-item');
  await expect(items).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(page.locator('.course-head h1')).toHaveText('Honors Chemistry');
});

test('stealth mode blurs grades and survives a reload', async () => {
  await signIn(page, h.base);
  await page.keyboard.press('.');
  await expect(page.locator('.prism-app')).toHaveAttribute('data-stealth', 'true');
  // Prism stops the original page mid-load, so wait for the commit, not the load event.
  await page.reload({ waitUntil: 'commit' });
  await expect(page.locator('.prism-app')).toHaveAttribute('data-stealth', 'true');
  await page.keyboard.press('.');
  await expect(page.locator('.prism-app')).toHaveAttribute('data-stealth', 'false');
});

test('classic StudentVUE is one click away, and the pill comes back', async () => {
  await signIn(page, h.base);
  await page.locator('.sidebar').getByRole('button', { name: 'More in StudentVUE' }).click();
  await page.locator('.sidebar').getByRole('button', { name: 'Attendance' }).click();
  await expect(page.locator('h1')).toHaveText('Attendance');
  await page.locator('.prism-pill').click();
  await expect(page.locator('.prism-app .course-card').first()).toBeVisible();
});

test('an expired session asks the student to sign in again', async () => {
  await signIn(page, h.base);
  await page.request.get(`${h.base}/__expire`, { maxRedirects: 0 }).catch(() => {});
  await page.keyboard.press('r');
  await expect(page.locator('.banner', { hasText: 'session ended' })).toBeVisible();
});

test('siblings on one browser never see each other’s grades', async () => {
  await signIn(page, h.base); // Alex: 7 classes, now cached
  await page.goto(`${h.base}/PXP2_Logout.aspx`);
  // Record every frame Jamie's Prism renders, from the very first.
  await page.addInitScript(() => {
    const w = window as unknown as { seen: string[] };
    w.seen = [];
    const sample = () => {
      const hello = document.querySelector('.hello h1')?.textContent;
      if (hello && !w.seen.includes(hello)) w.seen.push(hello);
      requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  await page.locator('#ctl00_MainContent_username').fill('jamie.rivera');
  await page.locator('#ctl00_MainContent_password').fill('demo');
  await page.locator('#ctl00_MainContent_Submit1').click();
  await expect(page.locator('.course-card')).toHaveCount(3);
  const seen = await page.evaluate(() => (window as unknown as { seen: string[] }).seen);
  expect(seen.length).toBeGreaterThan(0);
  expect(seen.join(' ')).not.toContain('Alex');
});

test('the toolbar popup points back to the portal', async () => {
  await signIn(page, h.base);
  const id = await extensionId(h.context);
  const popup = await h.context.newPage();
  await popup.goto(`chrome-extension://${id}/popup.html`);
  await expect(popup.locator('#status-title')).toHaveText('Not on StudentVUE');
  await expect(popup.locator('#status-text')).toHaveText('127.0.0.1');
  await expect(popup.locator('#go')).toHaveText('Open my StudentVUE');
  await popup.close();
});
