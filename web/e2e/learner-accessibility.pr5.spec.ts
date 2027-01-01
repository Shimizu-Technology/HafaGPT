import { expect, test } from '@playwright/test';

// Read-only public flows use stable manifests and no generated speech.
test.beforeEach(async ({ page }) => {
  await page.route('**/api/promo/status', route => route.fulfill({ json: { active: false, theme: 'default', theme_active: false } }));
  await page.route('**/api/audio/manifest', route => route.fulfill({ json: { words: {} } }));
});
for (const scheme of ['light', 'dark'] as const) {
  test(`200% text retains the full title and all primary destinations (${scheme})`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/stories');
    const heading = page.getByRole('heading', { level: 1 });
    await expect(heading).toBeVisible();
    await page.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
    const title = await heading.evaluate(el => ({ width: el.getBoundingClientRect().width, scroll: el.scrollWidth, client: el.clientWidth }));
    expect(title.width).toBeGreaterThan(200);
    expect(title.scroll).toBeLessThanOrEqual(title.client + 1);
    for (const name of ['My day', 'Dictionary', 'Lessons', 'Tutor']) {
      const destination = page.getByRole('navigation', { name: 'Primary', exact: true }).getByRole('link', { name, exact: true });
      const box = await destination.boundingBox();
      expect(box).toBeTruthy();
      expect(box!.x).toBeGreaterThanOrEqual(0); expect(box!.x + box!.width).toBeLessThanOrEqual(360);
      expect(box!.height).toBeGreaterThanOrEqual(44);
      await destination.focus(); await expect(destination).toBeFocused();
    }
  });
}

test('story quiz exposes selected answers and deliberate listening without autoplay', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  let speechRequests = 0;
  await page.route('**/api/tts', route => { speechRequests += 1; return route.fulfill({ status: 503, json: {} }); });
  await page.goto('/stories/hafa-adai-maria');
  await expect(page.getByRole('heading', { name: 'Håfa Adai, Maria!', exact: true })).toBeVisible();
  expect(speechRequests).toBe(0);
  const pages = Number((await page.getByRole('heading', { name: /^Page 1 of / }).innerText()).split(' ').pop());
  for (let number = 2; number <= pages; number += 1) {
    await page.getByRole('button', { name: 'Next page', exact: true }).click();
    await expect(page.getByRole('heading', { name: `Page ${number} of ${pages}`, exact: true })).toBeVisible();
  }
  const takeQuiz = page.getByRole('button', { name: 'Answer 3 questions', exact: true });
  // Check emitted CSS, not only class strings: dynamic variant names can be purged.
  // Next page and the questions button share a position; clear the previous pointer hover.
  await page.mouse.move(0, 0);
  await expect.poll(() => takeQuiz.evaluate(el => getComputedStyle(el).backgroundColor)).toBe('rgb(184, 55, 48)');
  await page.waitForTimeout(500); // A tap right after the page turns is taken for the second half of a double tap
  await takeQuiz.click();
  const question = page.locator('#story-question');
  const group = page.getByRole('group', { name: await question.innerText(), exact: true });
  const answer = group.getByRole('button', { pressed: false }).first();
  await answer.focus(); await page.keyboard.press('Enter');
  await expect(group.getByRole('button', { pressed: true })).toHaveCount(1);
  await page.getByRole('button', { name: 'Check answer' }).click();
  await expect(page.getByRole('status').filter({ hasText: /Correct\.|Incorrect\./ })).toHaveCount(1);
  await expect(page.getByRole('button', { name: /^Hear it:/ }).first()).toBeVisible();
  expect(speechRequests).toBe(0);
});

test('short words of a story keep their own width on a touch screen', async ({ page }) => {
  await page.goto('/stories/i-familia-hu');
  // Buttons are at least 44px wide there. In a sentence that would leave holes around "I" and "si".
  const word = page.getByRole('button', { name: 'Meaning of si', exact: true });
  await expect(word).toBeVisible();
  const { width, height } = (await word.boundingBox())!;
  expect(width).toBeLessThan(40);
  expect(height).toBeGreaterThan(38);
});
