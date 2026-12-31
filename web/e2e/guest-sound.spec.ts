import { expect, test, type Page } from '@playwright/test';

// A visitor hears recordings or the device's own voice. Live speech is for members.
const entry = { word_id: 'w1', chamorro: 'Fixture word', definition: 'fixture meaning', part_of_speech: 'noun', examples: [] };
const category = { id: 'animals', title: 'Animals', icon: '', description: '' };

async function prepare(page: Page) {
  const speechRequests: string[] = [];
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
  await page.route('**/api/promo/status', route => route.fulfill({ json: { active: false, theme: 'default', theme_active: false } }));
  await page.route('**/api/vocabulary/categories', route => route.fulfill({ json: { categories: [{ ...category, word_count: 1 }], total_words: 1 } }));
  await page.route('**/api/vocabulary/categories/animals?**', route => route.fulfill({ json: { category, words: [entry], total: 1, category_total: 1 } }));
  await page.route('**/api/vocabulary/words/**', route => route.fulfill({ json: entry }));
  await page.route('**/api/vocabulary/word-of-the-day', route => route.fulfill({ json: { ...entry, english: 'fixture meaning', example: null, category: 'animals', date: '2026-12-31' } }));
  // No recording can be reached: neither the list, nor any file in it.
  await page.route('**/api/audio/manifest', route => route.fulfill({ status: 503, json: {} }));
  await page.route(/amazonaws\.com|\.mp3/, route => route.abort());
  await page.route('**/api/tts', route => { speechRequests.push(route.request().url()); return route.fulfill({ status: 401, json: { detail: 'Please sign in again.' } }); });
  return speechRequests;
}

for (const path of [
  '/', '/vocabulary', '/vocabulary/animals', '/words/w1', '/stories/hafa-adai-maria',
  '/day/morning', '/day/morning/play', '/day/school', '/day/school/play', '/day/school/ready', '/day/dinner', '/day/bedtime', '/learn/greetings', '/learning/greetings', '/learning/family',
]) {
  test(`${path}: a visitor's sound button uses the device voice when no recording plays`, async ({ page }) => {
    const speechRequests = await prepare(page);
    await page.goto(path);
    // The school note shows its sound button once a word in it is opened.
    if (path === '/day/school') await page.locator('main article button').first().click();
    const listen = page.getByRole('button', { name: /^(Hear it|Hear the word|Listen)\b/ }).filter({ visible: true }).first();
    await expect(listen).toBeEnabled();
    await listen.click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { said: string[] }).said.length), { timeout: 15_000 }).toBeGreaterThan(0);
    await expect(page.getByText(/could not play|unavailable on this device|sign in again/i)).toHaveCount(0);
    expect(speechRequests).toEqual([]);
  });
}
