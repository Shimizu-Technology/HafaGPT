import { expect, test, type Page } from '@playwright/test';
import { mockLongLists } from './pageHeight';

/** Every line the device voice is asked for. No recording can be reached, so each sound lands here. */
async function listen(page: Page) {
  await mockLongLists(page);
  const live: string[] = [];
  await page.route('**/api/audio/manifest', route => route.fulfill({ status: 503, json: {} }));
  await page.route(/amazonaws\.com|\.mp3/, route => route.abort());
  await page.route('**/api/tts', route => { live.push(route.request().url()); return route.fulfill({ status: 401, json: {} }); });
  await page.addInitScript(() => {
    const said: string[] = [];
    Object.assign(window, { said });
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
      cancel() {}, getVoices: () => [], addEventListener() {}, removeEventListener() {},
      speak(line: SpeechSynthesisUtterance) {
        said.push(line.text);
        line.onstart?.(new Event('start') as SpeechSynthesisEvent);
        setTimeout(() => line.onend?.(new Event('end') as SpeechSynthesisEvent), 50);
      },
    } });
  });
  return { live, said: () => page.evaluate(() => (window as unknown as { said: string[] }).said) };
}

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
