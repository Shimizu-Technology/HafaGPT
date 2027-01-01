import { expect, spoken, test, type Page } from './quiet';
import { mockLongLists } from './pageHeight';

/** Every line the device voice is asked for. No recording can be reached, so each sound lands here. */
async function listen(page: Page) {
  await mockLongLists(page);
  const live: string[] = [];
  await page.route('**/api/audio/manifest', route => route.fulfill({ status: 503, json: {} }));
  await page.route(/amazonaws\.com|\.mp3/, route => route.abort());
  await page.route('**/api/tts', route => { live.push(route.request().url()); return route.fulfill({ status: 401, json: {} }); });
  return { live, said: async () => (await spoken(page)).map(({ text }) => text) };
}

test('no browser test can reach the real voice', async ({ page, context }) => {
  const native = () => /\[native code\]/.test(window.speechSynthesis.speak.toString());
  await page.goto('/');
  expect(await page.evaluate(native)).toBe(false);
  const other = await context.newPage();
  await other.goto('/vocabulary');
  expect(await other.evaluate(native)).toBe(false);
  await other.evaluate(() => new Promise(done => {
    const line = Object.assign(new SpeechSynthesisUtterance('Fixture word'), { lang: 'es-ES', onend: done });
    window.speechSynthesis.speak(line);
  }));
  expect(await spoken(other)).toEqual([{ text: 'Fixture word', lang: 'es-ES' }]);
});

for (const play of ['/day/dinner/play', '/day/school/play']) {
  test(`${play} opened by its address stays quiet`, async ({ page }) => {
    const { said } = await listen(page);
    await page.goto(play);
    // Asking the page anything counts as a tap to the browser, so wait first and ask once.
    await page.waitForTimeout(2500);
    expect(await said()).toEqual([]);
  });
}

test('packing the bag says its first word when a tap opens it', async ({ page }) => {
  const { live, said } = await listen(page);
  await page.goto('/day/school');
  const words = page.locator('main article button');
  await expect(words).toHaveCount(6);
  for (let index = 0; index < 6; index += 1) {
    await words.nth(index).click();
    await expect.poll(async () => (await said()).length).toBe(index + 1);
  }
  await page.getByRole('link', { name: /^Pack the bag/ }).click();
  await expect(page).toHaveURL(/\/day\/school\/play$/);
  await expect.poll(async () => (await said()).length).toBe(7);
  expect(live).toEqual([]);
});

test('the dinner game says its first word when a tap opens it, and each new word by itself', async ({ page }) => {
  const { said } = await listen(page);
  await page.goto('/day/dinner');
  await page.getByRole('link', { name: /^Play/ }).click();
  await expect.poll(async () => (await said()).at(-1)).toBe('Gollai');
  await page.getByRole('button', { name: 'Vegetables' }).click();
  await page.getByRole('button', { name: 'Next word' }).click();
  await expect.poll(async () => (await said()).at(-1)).toBe("Hineksa'");
});
