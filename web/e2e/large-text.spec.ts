import { expect, test, type Page } from '@playwright/test';
import { browserTextSize, MAC_FONT, WIDE_FONT, mockLongLists, useWideFont } from './pageHeight';

/** Text at 200%: twice the browser's normal size, the same screen. */
test.use({ viewport: { width: 390, height: 844 } });

/** Real words, chosen for their length: made-up ones have shorter parts than the ones people see. */
const WORD = { word_id: 'w1', chamorro: "Månnge'", definition: 'delicious, tasty', part_of_speech: 'adjective', examples: [] };
const WORDS = ["Månnge'", 'Primu', "Golla'i", 'Dinimalas', 'Kulót chukulåti'].map((chamorro, index) => ({ ...WORD, word_id: `w${index + 1}`, chamorro }));
const TOPICS = ['Greetings & Basics', 'Family', 'Numbers', 'Colors', 'Food & Drink', 'Animals', 'Body Parts', 'Nature & Weather', 'Places & Home', 'Time & Days', 'Common Verbs', 'Useful Phrases'];

test.beforeEach(async ({ page }) => {
  await mockLongLists(page);
  await page.route('**/api/vocabulary/**', route => {
    const url = new URL(route.request().url());
    const query = url.searchParams.get('q') ?? '';
    if (url.pathname.endsWith('/categories')) return route.fulfill({ json: { total_words: 10350, categories: TOPICS.map((title, index) => ({ id: index ? `topic${index}` : 'animals', title, icon: '', description: '', word_count: 1250 })) } });
    if (url.pathname.endsWith('/search')) { const results = /\s/.test(query) ? [] : WORDS; return route.fulfill({ json: { query, results, total: results.length } }); }
    if (url.pathname.endsWith('/word-of-the-day')) return route.fulfill({ json: { ...WORD, english: WORD.definition, example: null, category: 'animals', date: '2026-12-31' } });
    if (url.pathname.includes('/categories/')) return route.fulfill({ json: { category: { id: 'animals', title: 'Nature & Weather', icon: '', description: '' }, words: WORDS, total: 5, category_total: 5 } });
    return route.fulfill({ json: WORD });
  });
  await useWideFont(page);
});

async function openLarge(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('h1').first()).toBeAttached();
  await page.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
  await expect(page.locator('html')).toHaveAttribute('data-large-text', '');
}

/** Everything a reader can see: no sideways scroll, no word cut in two, nothing on top of anything else. */
async function problems(page: Page) {
  return page.evaluate(async () => {
    // The page has answered the new size once two frames have been drawn.
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    const root = document.getElementById('root')!;
    const found: string[] = [];
    if (root.scrollWidth > root.clientWidth || document.documentElement.scrollWidth > innerWidth) found.push('scrolls sideways');
    const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (texts.nextNode()) {
      const node = texts.currentNode as Text;
      const parent = node.parentElement!;
      if (!node.data.trim() || parent.closest('[aria-hidden="true"], svg') || !parent.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
      // Text only a screen reader gets is one pixel wide.
      if (parent.getBoundingClientRect().width <= 1) continue;
      const kind = `${parent.tagName.toLowerCase()} "${node.data.trim().slice(0, 40)}"`;
      // An email address is one long word, and may break.
      if (!parent.closest('a[href^="mailto:"]')) for (const match of node.data.matchAll(/[^\s\u2013\u2014/-]+/g)) {
        range.setStart(node, match.index); range.setEnd(node, match.index + match[0].length);
        const lines = new Set([...range.getClientRects()].filter(box => box.width > 1).map(box => Math.round(box.top)));
        if (lines.size > 1) found.push(`"${match[0]}" is split in ${kind}`);
      }
      // The menu stays over the page while it scrolls, so only its own words are checked.
      if (parent.closest('[data-app-bar]')) continue;
      range.selectNodeContents(node);
      if (range.getBoundingClientRect().height < 2) continue;
      // The parts of the day stand side by side, to swipe through.
      parent.scrollIntoView({ block: 'center', inline: parent.closest('.day-strip') ? 'start' : 'nearest' });
      const lines = [...range.getClientRects()].filter(line => line.width > 8);
      if (lines.some(line => line.left < -1 || line.right > innerWidth + 1)) found.push(`${kind} runs off the side`);
      if (getComputedStyle(parent).pointerEvents === 'none') continue;
      // Taller than the space between the bars: its ends pass under them as it scrolls.
      const tall = range.getBoundingClientRect().height > innerHeight / 2;
      for (const line of lines) {
        const over = [line.left + 3, line.left + line.width / 2, line.right - 3]
          .map(x => document.elementFromPoint(x, line.top + line.height / 2))
          .find(top => top && !parent.contains(top) && !top.contains(parent));
        if (tall && over?.closest('[data-app-bar]')) continue;
        if (over && line.top > 0 && line.bottom < innerHeight) { found.push(`${kind} is under ${over.tagName.toLowerCase()}.${String(over.className).slice(0, 40)}`); break; }
      }
    }
    // A placeholder that is cut off says nothing.
    for (const field of root.querySelectorAll<HTMLInputElement>('input[placeholder]')) {
      if (field.value) continue;
      const style = getComputedStyle(field);
      const pen = document.createElement('canvas').getContext('2d')!;
      pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      if (pen.measureText(field.placeholder).width > field.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) + 1) found.push(`"${field.placeholder}" doesn't fit its field`);
    }
    for (const icon of root.querySelectorAll('button svg, a svg')) {
      const control = icon.closest('button, a')!;
      if (!icon.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || control.closest('[data-app-bar], [aria-hidden="true"]')) continue;
      control.scrollIntoView({ block: 'center' });
      const box = icon.getBoundingClientRect();
      const over = [box.left + 3, box.right - 3].map(x => document.elementFromPoint(x, box.top + box.height / 2)).find(top => top && !control.contains(top) && !top.contains(control));
      if (over) found.push(`the icon of "${control.getAttribute('aria-label') ?? control.textContent}" is under ${over.tagName.toLowerCase()} "${over.textContent?.slice(0, 40)}"`);
    }
    return found;
  });
}

/** The four parts: the day, the dictionary, the lessons, and the pages around them. */
const PAGES = ['/', '/day/morning', '/day/morning/play', '/day/school', '/day/school/play', '/day/school/ready', '/day/dinner', '/day/dinner/play', '/day/bedtime', '/day/bedtime/play', '/vocabulary', '/vocabulary/animals', '/vocabulary?q=where%20is%20the%20bathroom', '/words/w1', '/learning', '/learning/greetings', '/learn/greetings', '/pricing', '/support', '/privacy', '/library', '/flashcards', '/quiz', '/games', '/practice', '/stories'];

/** An iPhone turned sideways, with Safari's bars. */
const SIDEWAYS = { width: 750, height: 342 };

/** A wide screen gets its large text from the browser's setting; on a phone it is set on the page. */
async function wideText(page: Page, on: boolean) {
  await browserTextSize(page, on ? 32 : 16);
  await page.evaluate(on => { document.documentElement.style.fontSize = on ? '' : '32px'; }, on);
}

/** A page is loaded once, then read at each width and in each font. */
async function problemsEverywhere(page: Page, widths = [320, 390, 1280, SIDEWAYS.width]) {
  const found: string[] = [];
  for (const [name, font] of [['wide', WIDE_FONT], ['Mac-like', MAC_FONT]]) {
    await page.evaluate(font => { document.getElementById('test-font')!.textContent = `body { font-family: ${font} !important; }`; }, font);
    for (const width of widths) {
      await page.setViewportSize({ width, height: width === SIDEWAYS.width ? SIDEWAYS.height : 844 });
      await wideText(page, width >= 640);
      await expect.poll(() => page.evaluate(() => document.documentElement.hasAttribute('data-large-text'))).toBe(width < 576);
      found.push(...(await problems(page)).map(problem => `${width}, ${name} font: ${problem}`));
    }
  }
  return found;
}

for (const path of PAGES) {
  test(`${path} is readable with text at 200%, on a phone and on a wide screen`, async ({ page }) => {
    await openLarge(page, path);
    expect(await problemsEverywhere(page)).toEqual([]);
  });
}

test('the school note stays readable at 200% as its words are opened', async ({ page }) => {
  await openLarge(page, '/day/school');
  const widths = [320, 390, SIDEWAYS.width, 1024, 1280, 1440];
  await page.locator('main article button').first().click();
  await expect(page.getByText('1 of 6 words open').first()).toBeVisible();
  expect(await problemsEverywhere(page, widths)).toEqual([]);
  for (const word of await page.locator('main article .nk-word').all()) await word.click();
  await expect(page.getByRole('link', { name: 'Pack the bag for Friday' })).toBeVisible();
  expect(await problemsEverywhere(page, widths)).toEqual([]);
});

for (const [part, names] of [['morning', ['Water', 'Mango', 'Coffee', 'Egg']], ['dinner', null]] as const) {
  test(`the ${part} game is readable at 200% once its words are found`, async ({ page }) => {
    await openLarge(page, `/day/${part}/play`);
    const things = page.locator('.no-press[aria-label]');
    const labels = names ?? await things.evaluateAll(all => all.map(one => one.getAttribute('aria-label')!));
    for (let found = 0; found < labels.length; found += 1) {
      for (const label of labels) {
        await page.getByRole('button', { name: label, exact: true }).click({ timeout: 500 }).catch(() => {});
        if (await page.getByRole('button', { name: 'Next word' }).count()) break;
      }
      await page.getByRole('button', { name: 'Next word' }).click();
    }
    await expect(page.getByRole('heading', { name: '4 of 4 words' })).toBeVisible();
    expect(await problemsEverywhere(page)).toEqual([]);
    await page.getByRole('button', { name: 'We said it' }).click();
    expect(await problemsEverywhere(page)).toEqual([]);
  });
}

test('the note that sound cannot play is readable at 200%', async ({ page }) => {
  // A computer with no voice, and no recording to be had: the longest note there is.
  await page.addInitScript(() => { SpeechSynthesis.prototype.speak = utterance => { setTimeout(() => utterance.dispatchEvent(new Event('error'))); }; });
  await page.route('**/*.mp3', route => route.abort());
  await openLarge(page, '/day/dinner');
  // It fades after six seconds; here it stays.
  await page.addStyleTag({ content: '.sound-note { animation: none !important; }' });
  await page.locator('.day-sound button').first().click();
  await expect(page.locator('.sound-note[data-note="error"]')).toBeVisible();
  const cut = (await problemsEverywhere(page)).filter(problem => /split|off the side|sideways/.test(problem));
  expect(cut).toEqual([]);
});

test('the Greetings cards and quiz are readable with text at 200%', async ({ page }) => {
  await openLarge(page, '/learn/greetings');
  await page.getByRole('button', { name: 'Start the cards' }).click();
  await expect(page.getByRole('heading', { name: 'Practice cards' })).toBeAttached();
  expect(await problemsEverywhere(page)).toEqual([]);
  await page.getByRole('button', { name: /skip/i }).click();
  await expect(page.getByRole('heading', { name: 'Lesson quiz' })).toBeAttached();
  expect(await problemsEverywhere(page)).toEqual([]);
  for (let question = 1; question <= 5; question += 1) {
    const field = page.getByRole('textbox');
    if (await field.count()) await field.fill('my own words');
    else await page.getByRole('group').getByRole('button', { pressed: false }).first().click();
    await page.getByRole('button', { name: 'Check answer' }).click();
    if (question === 1) expect(await problemsEverywhere(page)).toEqual([]);
    await page.getByRole('button', { name: /Next question|See results/ }).press('Enter');
  }
  await expect(page.getByText(/Your result was not saved/)).toBeVisible();
  expect(await problemsEverywhere(page)).toEqual([]);
});
