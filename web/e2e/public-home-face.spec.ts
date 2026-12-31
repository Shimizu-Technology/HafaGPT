import { expect, test, type Page } from '@playwright/test';

// The signed-out Home is the family's day; today's word lives on the dictionary's front page. No accounts.
const WORD = {
  word_id: 'word-1',
  chamorro: 'Nuebi',
  english: 'Nine',
  part_of_speech: '',
  example: null,
  category: 'numbers',
  date: '2026-11-04',
  trust: {
    level: 'source_backed',
    label: 'From a published source',
    summary: 'This word matches a HåfaGPT canonical entry supported by named references.',
    sources: [{ name: 'revised_and_updated_chamorro_dictionary.json' }],
    independentlyReviewed: false,
  },
};

async function mockPublicApis(page: Page, wordHandler?: Parameters<Page['route']>[1]) {
  await page.route('**/api/vocabulary/categories', route => route.fulfill({ json: { total_words: 1, categories: [{ id: 'numbers', title: 'Numbers', icon: '', description: '', word_count: 1 }] } }));
  await page.route('**/api/promo/status', route => route.fulfill({ json: { active: false, theme: 'default', theme_active: false } }));
  await page.route('**/api/audio/manifest', route => route.fulfill({ json: { words: {} } }));
  await page.route('**/api/vocabulary/word-of-the-day', wordHandler ?? (route => route.fulfill({ json: WORD })));
}

test('Home shows the day, says who checked the words, and never promises more than is free', async ({ page }) => {
  await mockPublicApis(page);
  await page.goto('/');
  await expect(page.locator('h1:visible')).toHaveText('Learn Chamorro at home');
  for (const phrase of ['Buenas dias', 'Nihi ta hånåo', "Månnge'", 'Buenas noches']) {
    const heading = page.getByRole('heading', { level: 2, name: phrase });
    await expect(heading).toHaveClass(/font-chamorro/);
    await expect(heading).toHaveAttribute('lang', 'ch');
  }
  await expect(page.getByText('No fluent speaker has checked these words yet.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Start the lesson' })).toHaveAttribute('href', '/learn/greetings');
});

test('the phone picture shows its whole roof and palm, under the words', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockPublicApis(page);
  await page.goto('/');
  for (const id of ['morning', 'school', 'dinner', 'bedtime']) {
    const gap = await page.locator(`section[data-m="${id}"]`).evaluate(section => {
      const frame = section.querySelector('.day-window')!.getBoundingClientRect();
      const shapes = [...section.querySelectorAll('.day-figures *')].filter(node => node.tagName !== 'g' && !node.classList.contains('day-lamplight') && node.getBoundingClientRect().height > 0);
      return Math.min(...shapes.map(node => node.getBoundingClientRect().top)) - frame.top;
    });
    expect(gap, id).toBeGreaterThanOrEqual(0);
  }
});

test('a visitor finishes the first lesson without an account, a paid voice or a write', async ({ page }) => {
  const calls: string[] = [];
  page.on('request', request => {
    if (request.method() !== 'GET' && /\/api\//.test(request.url())) calls.push(`${request.method()} ${request.url()}`);
    if (/\/api\/tts/.test(request.url())) calls.push(request.url());
  });
  await mockPublicApis(page);
  await page.goto('/learn/greetings');
  await page.getByRole('button', { name: 'Start the cards' }).click();
  await page.getByRole('button', { name: /^Hear it/ }).first().click();
  const quiz = page.getByRole('button', { name: 'Continue to quiz' });
  while (!(await quiz.isVisible())) await page.getByRole('button', { name: 'Next card' }).click();
  await quiz.click();
  for (let question = 1; question <= 5; question += 1) {
    await expect(page.getByText(`Question ${question} of 5`)).toBeVisible();
    const typed = page.locator('main').getByRole('textbox');
    if (await typed.count()) await typed.fill('a guess');
    else await page.locator('main button.selectable').first().click();
    await page.getByRole('button', { name: 'Check answer' }).click();
    await page.getByRole('button', { name: /Next|See|Finish/ }).press('Enter');
  }
  await expect(page.getByText(/Your result was not saved/)).toBeVisible();
  expect(calls).toEqual([]);
});

test('audio starts only when Hear it is tapped, and no account dialog opens', async ({ page }) => {
  const mediaRequests: string[] = [];
  page.on('request', request => {
    if (/\.mp3(\?|$)|\/api\/tts/.test(request.url())) mediaRequests.push(request.url());
  });
  await mockPublicApis(page);
  await page.goto('/vocabulary');
  const card = page.getByRole('region', { name: "Today's word" });
  await expect(card.getByText('Nuebi')).toBeVisible();
  await page.waitForTimeout(500);
  expect(mediaRequests).toEqual([]);

  await card.getByRole('button', { name: 'Hear it: Nuebi' }).click();
  await expect(card.getByRole('button', { name: /Nuebi/ }).first()).toBeVisible();
  await expect(page.locator('.cl-modalContent, [role="dialog"]')).toHaveCount(0);
});

test('the page below the word card stays put while an ordinary word loads', async ({ page }) => {
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  await mockPublicApis(page, async route => {
    await held;
    await route.fulfill({ json: WORD });
  });
  await page.goto('/vocabulary');
  const card = page.getByRole('region', { name: "Today's word" });
  await expect(card).toHaveAttribute('aria-busy', 'true');
  const below = page.getByRole('heading', { name: 'Browse by topic' });
  await expect(below).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const before = (await below.boundingBox())!.y;
  release();
  await expect(card.getByText('Nuebi')).toBeVisible();
  await expect(card).toHaveAttribute('aria-busy', 'false');
  await page.evaluate(() => document.fonts.ready);
  expect((await below.boundingBox())!.y).toBe(before);
});

test('a long word with an example moves the page below by no more than the accepted growth', async ({ page }) => {
  const long = {
    ...WORD,
    chamorro: "Na'fåna i addeng-mu!",
    english: 'A long meaning that needs a second line on a narrow card to fit its whole text',
    example: { chamorro: "Na'fåna i addeng-mu!", english: 'A short example sentence for the card' },
  };
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  await mockPublicApis(page, async route => {
    await held;
    await route.fulfill({ json: long });
  });
  await page.goto('/vocabulary');
  const below = page.getByRole('heading', { name: 'Browse by topic' });
  await expect(below).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const before = (await below.boundingBox())!.y;
  release();
  const card = page.getByRole('region', { name: "Today's word" });
  await expect(card).toHaveAttribute('aria-busy', 'false');
  await page.evaluate(() => document.fonts.ready);
  const after = (await below.boundingBox())!.y;
  // Measured: 68.5px wide, 213.5px on a phone, where the card ends the first screen.
  expect(after - before).toBeLessThanOrEqual(240);
});

test('an unavailable word leaves a retry and the dictionary instead of a blank card', async ({ page }) => {
  await mockPublicApis(page, route => route.fulfill({ status: 500, body: 'unavailable' }));
  await page.goto('/vocabulary');
  const card = page.getByRole('region', { name: "Today's word" });
  await expect(card.getByText("Today's word is not loading right now.")).toBeVisible();
  await expect(card.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expect(card.getByRole('link', { name: /open the dictionary/i })).toHaveAttribute('href', '/vocabulary');
});

test('the dictionary front page does not scroll sideways on a narrow phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await mockPublicApis(page, route => route.fulfill({ json: { ...WORD, chamorro: "Na'fåna i addeng-mu!", english: 'Show your foot!' } }));
  await page.goto('/vocabulary');
  await expect(page.getByText("Na'fåna i addeng-mu!")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

for (const width of [320, 360]) test(`Home does not scroll sideways at ${width}px`, async ({ page }) => {
  await page.setViewportSize({ width, height: 740 });
  await mockPublicApis(page);
  await page.goto('/');
  await expect(page.locator('h1:visible')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
