import { expect, test, type Page } from '@playwright/test';
import { mockLongLists, useWideFont } from './pageHeight';

test.beforeEach(async ({ page }) => { await mockLongLists(page); await useWideFont(page); });

/** Tab through the page and name every stop that the footer or the bar above it hides. */
async function hiddenStops(page: Page) {
  await page.evaluate(() => { document.getElementById('root')!.scrollTop = 0; (document.activeElement as HTMLElement | null)?.blur(); });
  return [...await tabThrough(page, 'Tab'), ...await tabThrough(page, 'Shift+Tab')];
}

async function tabThrough(page: Page, key: string) {
  const hidden: string[] = [];
  for (let stop = 0; stop < 30; stop += 1) {
    await page.keyboard.press(key);
    const seen = await page.evaluate(() => {
      const focused = document.activeElement as HTMLElement;
      if (focused === document.body) return 'end';
      const box = focused.getBoundingClientRect();
      const over = [document.querySelector('.lesson-dock'), document.querySelector('.page-bar')].some(bar => {
        if (!bar || bar.contains(focused)) return false;
        const edge = bar.getBoundingClientRect();
        return box.top < edge.bottom - 1 && box.bottom > edge.top + 1 && box.height < innerHeight / 2;
      });
      const name = focused.getAttribute('aria-label') ?? focused.innerText.slice(0, 40);
      return over || box.bottom > innerHeight + 1 || box.top < -1 && box.height < innerHeight / 2 ? `hidden: ${name}` : 'seen';
    });
    if (seen === 'end') break;
    if (seen !== 'seen') hidden.push(seen);
  }
  return hidden;
}

for (const viewport of [{ width: 390, height: 844 }, { width: 320, height: 568 }, { width: 1280, height: 720 }]) {
  test(`keyboard focus is never behind the lesson footer at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/learn/greetings');
    await expect(page.getByRole('button', { name: 'Start the cards' })).toBeVisible();
    expect(await hiddenStops(page)).toEqual([]);
    await page.getByRole('button', { name: 'Start the cards' }).click();
    await expect(page.getByRole('heading', { name: 'Practice cards' })).toBeAttached();
    expect(await hiddenStops(page)).toEqual([]);
    await page.getByRole('button', { name: /skip/i }).click();
    await expect(page.getByRole('heading', { name: 'Lesson quiz' })).toBeAttached();
    expect(await hiddenStops(page)).toEqual([]);
  });
}

test('a visitor keeps their place in Greetings after a reload, and nothing is sent', async ({ page }) => {
  const writes: string[] = [];
  page.on('request', request => { if (request.method() !== 'GET' && /\/api\//.test(request.url()) && request.url().includes(':8999')) writes.push(request.url()); });
  await page.goto('/learn/greetings');
  await page.getByRole('button', { name: 'Start the cards' }).click();
  await page.getByRole('button', { name: 'Next card' }).click();
  await page.getByRole('button', { name: 'Next card' }).click();
  await expect(page.getByText('Card 3 of 14')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Card 3 of 14')).toBeVisible();
  await page.getByRole('button', { name: /skip/i }).click();
  await expect(page.getByText('Question 1 of 5')).toBeVisible();
  const question = await page.locator('#lesson-quiz-question').innerText();
  await page.reload();
  await expect(page.locator('#lesson-quiz-question')).toHaveText(question);
  expect(writes).toEqual([]);
});
