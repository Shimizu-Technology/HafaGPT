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

test('a visitor\'s typed answer survives a reload, is not there for the next person, and a finished lesson leaves nothing', async ({ page, context }) => {
  const kept = (target: Page) => target.evaluate(() => [localStorage, sessionStorage].map(store => Object.entries(store).filter(([key]) => key.startsWith('hafagpt')).map(([key, value]) => `${key} ${value}`).join('\n')));
  await page.goto('/learn/greetings');
  await page.getByRole('button', { name: 'Start the cards' }).click();
  await page.getByRole('button', { name: /skip/i }).click();
  let typed = 0;
  for (let question = 1; question <= 5; question += 1) {
    await expect(page.getByText(`Question ${question} of 5`)).toBeVisible();
    const field = page.getByRole('textbox');
    if (await field.count()) {
      typed += 1;
      await field.fill('my own words');
      await field.press('Enter');
      const next = page.getByRole('button', { name: /Next question|See results/ });
      await expect(next).toBeFocused();
      await expect(page.getByText(`Question ${question} of 5`)).toBeVisible();
      await page.reload();
      await page.getByRole('button', { name: 'Continue Where I Left Off' }).or(field).first().waitFor();
      if (await page.getByRole('button', { name: 'Continue Where I Left Off' }).count()) await page.getByRole('button', { name: 'Continue Where I Left Off' }).click();
      await expect(field).toHaveValue('my own words');
      const [browser, tab] = await kept(page);
      expect(browser).toBe('');
      expect(tab).toContain('my own words');
      const nextPerson = await context.newPage();
      await mockLongLists(nextPerson);
      await nextPerson.goto('/learn/greetings');
      await expect(nextPerson.getByRole('button', { name: 'Start the cards' })).toBeVisible();
      expect((await kept(nextPerson)).join('')).not.toContain('my own words');
      await nextPerson.close();
    } else {
      await page.getByRole('group').getByRole('button', { pressed: false }).first().click();
      await page.getByRole('button', { name: 'Check answer' }).click();
    }
    await page.getByRole('button', { name: /Next question|See results/ }).press('Enter');
  }
  expect(typed).toBeGreaterThan(0);
  await expect(page.getByText(/Your result was not saved/)).toBeVisible();
  expect(await kept(page)).toEqual(['', '']);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Start the cards' })).toBeVisible();
});

test('a double tap on Check answer still shows the answer', async ({ page }) => {
  await page.goto('/learn/greetings');
  await page.getByRole('button', { name: 'Start the cards' }).click();
  await page.getByRole('button', { name: /skip/i }).click();
  await expect(page.getByText('Question 1 of 5')).toBeVisible();
  const field = page.getByRole('textbox');
  if (await field.count()) await field.fill('my own words');
  else await page.getByRole('group').getByRole('button', { pressed: false }).first().click();
  await page.getByRole('button', { name: 'Check answer' }).dblclick({ delay: 40 });
  const next = page.getByRole('button', { name: 'Next question' });
  await expect(next).toBeVisible();
  await expect(page.getByText('Question 1 of 5')).toBeVisible();
  await page.waitForTimeout(550);
  await next.click();
  await expect(page.getByText('Question 2 of 5')).toBeVisible();
});
