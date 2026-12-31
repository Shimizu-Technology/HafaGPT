import { expect, test, type Page } from '@playwright/test';
import { mockLongLists, useWideFont } from './pageHeight';

/** Text at 200% on a phone: twice the browser's normal size, the same screen. */
test.use({ viewport: { width: 390, height: 844 } });
test.beforeEach(async ({ page }) => { await mockLongLists(page); await useWideFont(page); });

async function openLarge(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('h1').first()).toBeAttached();
  await page.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
  await expect(page.locator('html')).toHaveAttribute('data-large-text', '');
}

/** Everything a reader can see: no sideways scroll, no word cut in two, nothing on top of anything else. */
async function problems(page: Page) {
  return page.evaluate(async () => {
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
      for (const match of node.data.matchAll(/[^\s\u2013\u2014/-]+/g)) {
        range.setStart(node, match.index); range.setEnd(node, match.index + match[0].length);
        const lines = new Set([...range.getClientRects()].filter(box => box.width > 1).map(box => Math.round(box.top)));
        if (lines.size > 1) found.push(`"${match[0]}" is split in ${kind}`);
      }
      // The menu stays over the page while it scrolls, so only its own words are checked.
      if (parent.closest('[data-app-bar]')) continue;
      range.selectNodeContents(node);
      if (range.getBoundingClientRect().height < 2) continue;
      parent.scrollIntoView({ block: 'center' });
      const lines = [...range.getClientRects()].filter(line => line.width > 8);
      if (lines.some(line => line.left < -1 || line.right > innerWidth + 1)) found.push(`${kind} runs off the side`);
      if (getComputedStyle(parent).pointerEvents === 'none') continue;
      for (const line of lines) {
        const over = [line.left + 3, line.left + line.width / 2, line.right - 3]
          .map(x => document.elementFromPoint(x, line.top + line.height / 2))
          .find(top => top && !parent.contains(top) && !top.contains(parent));
        if (over && line.top > 0 && line.bottom < innerHeight) { found.push(`${kind} is under ${over.tagName.toLowerCase()}.${String(over.className).slice(0, 40)}`); break; }
      }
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

for (const path of ['/', '/day/morning', '/day/school', '/day/school/play', '/day/dinner', '/day/dinner/play', '/day/bedtime', '/vocabulary', '/vocabulary/animals', '/words/w1', '/learning', '/learn/greetings', '/pricing']) {
  test(`${path} is readable with text at 200%`, async ({ page }) => {
    await openLarge(page, path);
    expect(await problems(page)).toEqual([]);
  });
}

test('the school note stays readable at 200% once a word is open', async ({ page }) => {
  await openLarge(page, '/day/school');
  await page.locator('main article button').first().click();
  await expect(page.getByText('1 of 6 words open').first()).toBeVisible();
  expect(await problems(page)).toEqual([]);
});

test('the Greetings cards and quiz are readable with text at 200%', async ({ page }) => {
  await openLarge(page, '/learn/greetings');
  await page.getByRole('button', { name: 'Start the cards' }).click();
  await expect(page.getByRole('heading', { name: 'Practice cards' })).toBeAttached();
  expect(await problems(page)).toEqual([]);
  await page.getByRole('button', { name: /skip/i }).click();
  await expect(page.getByRole('heading', { name: 'Lesson quiz' })).toBeAttached();
  expect(await problems(page)).toEqual([]);
});

for (const path of ['/', '/day/dinner', '/day/dinner/play', '/vocabulary', '/learning', '/learn/greetings']) {
  test(`${path} is readable with text at 200% on a wide screen`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(path);
    await expect(page.locator('h1').first()).toBeAttached();
    await page.evaluate(() => { document.documentElement.style.fontSize = '32px'; });
    expect(await problems(page)).toEqual([]);
  });
}
