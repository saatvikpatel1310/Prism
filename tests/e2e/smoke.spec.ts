import { expect, test } from '@playwright/test';
import { launch, signIn, type Harness } from './harness';

let h: Harness;
test.beforeAll(async () => (h = await launch()));
test.afterAll(async () => h?.close());

test('signs in and renders the overview', async () => {
  const page = await h.context.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await signIn(page, h.base);
  await expect(page.locator('.hello h1')).toContainText('Alex');
  await expect(page.locator('.course-card')).toHaveCount(7);
  await page.screenshot({ path: 'test-results/smoke-overview.png' });
  expect(errors).toEqual([]);
});
