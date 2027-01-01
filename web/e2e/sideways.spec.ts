import { expect, test, type Locator, type Page } from '@playwright/test';
import { MAC_FONT, browserTextSize, mockLongLists } from './pageHeight';

/** An iPhone turned sideways, with Safari's bars. */
const SIDEWAYS = { width: 750, height: 342 };
const UPRIGHT = { width: 390, height: 844 };
test.use({ viewport: SIDEWAYS });
test.beforeEach(({ page }) => mockLongLists(page));

/** The whole of it is on the screen, clear of a footer. */
async function expectInView(page: Page, thing: Locator, name: string) {
  await expect.poll(() => thing.evaluate(element => {
    const { top, bottom } = element.getBoundingClientRect();
    const dock = document.querySelector('.lesson-dock');
    return top >= 0 && bottom <= (dock && !dock.contains(element) ? dock.getBoundingClientRect().top : innerHeight) + 1;
  }), { message: `${name} is on the first screen` }).toBe(true);
}

test('a Greetings card shows its phrase, sound and next step without scrolling', async ({ page }) => {
  await page.setViewportSize(UPRIGHT);
  await page.goto('/learn/greetings');
  await page.getByRole('button', { name: 'Start the cards' }).click();
  await page.setViewportSize(SIDEWAYS);
  for (const phrase of ['Håfa Adai', 'Håfa tatatmånu hao?', "Maolek ha' yu'"]) {
    await expectInView(page, page.getByRole('button', { name: /Show the meaning/ }).getByText(phrase, { exact: true }).first(), phrase);
    await expectInView(page, page.getByRole('button', { name: /Show the meaning/ }), 'the card');
    await expectInView(page, page.locator('.big-sound button'), 'Hear it');
    await page.getByRole('button', { name: 'Next card' }).click();
  }
});

for (const [part, thing] of [['morning', 'Water'], ['dinner', 'Fish'], ['bedtime', 'Middle star']]) {
  test(`the ${part} game shows the word, the picture and the next step without scrolling`, async ({ page }) => {
    await page.goto(`/day/${part}/play`);
    await expectInView(page, page.locator('.day-sound button'), 'the sound');
    await expectInView(page, page.getByRole('button', { name: thing, exact: true }), thing);
    await expectInView(page, page.getByRole('button', { name: /Find it in the picture|Light all five stars/ }), 'the next step');
  });
}

test('the menu is one row at 200%, and scrolls away', async ({ page }) => {
  await browserTextSize(page, 32);
  await page.goto('/vocabulary');
  await expect(page.locator('h1').first()).toBeAttached();
  const menu = page.locator('[data-app-bar]');
  await expect.poll(async () => (await menu.boundingBox())!.height).toBeLessThanOrEqual(72);
  for (const link of await menu.getByRole('link').all()) {
    const box = (await link.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(SIDEWAYS.width);
  }
  await page.locator('#root').evaluate(root => root.scrollTo(0, 200));
  await expect.poll(async () => { const box = (await menu.boundingBox())!; return box.y + box.height; }).toBeLessThanOrEqual(0);
});

test('Home keeps the chosen part of the day when the phone is turned', async ({ page }) => {
  await page.setViewportSize(UPRIGHT);
  await page.goto('/');
  const parts = page.getByRole('group', { name: 'Parts of the day' });
  for (const name of ['Bedtime', 'School', 'Morning', 'Dinner']) {
    await parts.getByRole('button', { name }).click();
    const picture = page.getByRole('region', { name: { Bedtime: 'Buenas noches', School: 'Nihi ta hånåo', Morning: 'Buenas dias', Dinner: "Månnge'" }[name]! });
    for (const size of [UPRIGHT, SIDEWAYS, UPRIGHT]) {
      await page.setViewportSize(size);
      await expect(parts.getByRole('button', { name })).toHaveAttribute('aria-current', 'true');
      await expect.poll(async () => { const box = (await picture.boundingBox())!; return box.x >= -1 && box.x + box.width <= size.width + 1; }, { message: `${name} is in view at ${size.width}` }).toBe(true);
    }
  }
  // The reader moving the strip still chooses.
  const strip = page.getByRole('group', { name: 'The day, morning to bedtime' });
  await strip.dispatchEvent('pointerdown');
  await strip.evaluate(element => element.scrollTo({ left: 0, behavior: 'instant' }));
  await expect(parts.getByRole('button', { name: 'Morning' })).toHaveAttribute('aria-current', 'true');
});

test('on a computer at 200%, the dishes follow the word directly', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/day/dinner/play');
  await expect(page.locator('h1').first()).toBeAttached();
  await browserTextSize(page, 32);
  const gap = () => page.evaluate(() => {
    const word = document.querySelector('.day-sound')!.closest('.rounded-3xl')!.getBoundingClientRect();
    return document.querySelector('svg.day-art')!.getBoundingClientRect().top - word.bottom;
  });
  await expect.poll(gap).toBeLessThan(80);
});

test('the part of the day fits the smallest phones, with its button above the menu', async ({ page }) => {
  // With letters as wide as a phone's the page title takes one line. Linux's own are wider.
  await page.addInitScript(font => document.addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'), { textContent: `body { font-family: ${font} !important; }` }))), MAC_FONT);
  for (const [width, size] of [[320, '30px'], [339, '30px'], [340, '34px'], [379, '34px'], [380, '40px']] as const) {
    await page.setViewportSize({ width, height: 640 });
    await page.goto('/');
    await page.getByRole('group', { name: 'Parts of the day' }).getByRole('button', { name: 'School' }).click();
    await expect(page.getByRole('heading', { name: 'Nihi ta hånåo', exact: true }), `the phrase at ${width}`).toHaveCSS('font-size', size);
    if (width > 320) continue;
    const next = (await page.getByRole('link', { name: 'Read the school note' }).boundingBox())!;
    expect(next.y + next.height, 'the button ends above the menu').toBeLessThanOrEqual((await page.locator('[data-app-bar]').boundingBox())!.y);
  }
});

test('the tutor options open as on a phone wherever the page has its phone layout', async ({ page }) => {
  await browserTextSize(page, 32);
  for (const [width, look] of [[1279, 'sheet'], [1280, 'dialog']] as const) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/chat');
    await page.getByRole('button', { name: 'Tutor options' }).click();
    await expect(page.getByRole('dialog', { name: 'Tutor options' })).toHaveAttribute('data-variant', look);
    await expect(page.getByRole('link', { name: 'HåfaGPT home', includeHidden: true })).toBeVisible({ visible: look === 'dialog' });
  }
});

for (const [width, height, text] of [[568, 320, 16], [568, 320, 32], [750, 342, 20], [750, 342, 32], [844, 390, 24], [844, 390, 32], [640, 720, 32], [1024, 768, 32], [1280, 500, 32], [1280, 440, 32]] as const) {
  test(`the tutor leaves the menu free at ${width}x${height} with text at ${text / 16 * 100}%`, async ({ page }) => {
    await browserTextSize(page, text);
    await page.setViewportSize({ width, height });
    await page.goto('/chat');
    await expect(page.getByRole('heading', { level: 1 })).toBeAttached();
    const menu = page.getByRole('navigation', { name: 'Primary' });
    await expect(menu).toHaveCount(1);
    for (const link of await menu.getByRole('link').all()) await link.click({ trial: true, timeout: 2000 });
    expect((await page.getByTestId('chat-messages').boundingBox())!.height, 'room for the messages').toBeGreaterThanOrEqual(64);
    for (const part of [page.getByLabel('Message input'), page.getByRole('button', { name: 'Send message' })]) {
      // A low computer window scrolls to its box.
      await expect.poll(async () => {
        if (width > 1024) await part.evaluate(element => element.scrollIntoView({ block: 'nearest' }));
        const box = (await part.boundingBox())!;
        return box.y >= 0 && box.y + box.height <= height;
      }).toBe(true);
    }
  });
}

test('pages know the room the menu takes, also when the text size changes while they are open', async ({ page }) => {
  const room = () => page.evaluate(() => {
    const style = getComputedStyle(document.documentElement);
    const bar = document.querySelector('[data-app-bar]')!.getBoundingClientRect();
    return { top: Math.round(parseFloat(style.getPropertyValue('--top-menu')) - (bar.top < 9 ? bar.height : 0)), bottom: Math.round(parseFloat(style.getPropertyValue('--tab-bar')) - (bar.top < 9 ? 0 : bar.height)), atTop: bar.top < 9 };
  });
  await page.goto('/vocabulary');
  for (const [width, height, text, atTop] of [[390, 844, 16, false], [750, 342, 16, true], [750, 342, 32, true], [1279, 800, 32, false], [1279, 800, 16, true], [1280, 800, 32, true]] as const) {
    await page.setViewportSize({ width, height });
    await browserTextSize(page, text);
    await expect.poll(room, { message: `${width}x${height}, text ${text}` }).toEqual({ top: 0, bottom: 0, atTop });
  }
});

test('in a low computer window with text at 200%, a story\'s buttons are not docked over its words', async ({ page }) => {
  await browserTextSize(page, 32);
  for (const [height, place] of [[500, 'static'], [800, 'sticky']] as const) {
    await page.setViewportSize({ width: 1280, height });
    await page.goto('/stories/hafa-adai-maria');
    await expect(page.locator('.lesson-dock')).toHaveCSS('position', place);
  }
});
