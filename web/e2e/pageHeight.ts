import { expect, type Page } from '@playwright/test';

const entry = { word_id: 'w1', chamorro: 'Fixture word', definition: 'fixture meaning', part_of_speech: 'noun', examples: [] };
const words = Array.from({ length: 50 }, (_, index) => ({ ...entry, word_id: `w${index + 1}`, chamorro: `Fixture word ${index + 1}` }));
const category = { id: 'animals', title: 'Animals', icon: '', description: '' };

/** Enough dictionary to make every list longer than the window. */
export async function mockLongLists(page: Page) {
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/promo/status') return route.fulfill({ json: { active: false, theme: 'default', theme_active: false } });
    if (path === '/api/audio/manifest') return route.fulfill({ json: { words: {} } });
    if (path === '/api/vocabulary/categories') return route.fulfill({ json: { categories: [{ ...category, word_count: 50 }], total_words: 50 } });
    if (path === '/api/vocabulary/search') return route.fulfill({ json: { query: 'fixture', results: words, total: 50 } });
    if (path === '/api/vocabulary/word-of-the-day') return route.fulfill({ json: { ...entry, english: 'fixture meaning', example: null, category: 'animals', date: '2026-12-31' } });
    if (path.startsWith('/api/vocabulary/categories/')) return route.fulfill({ json: { category, words, total: 50, category_total: 50 } });
    if (path.startsWith('/api/vocabulary/words/')) return route.fulfill({ json: entry });
    return route.fulfill({ status: 404, json: { detail: 'Not part of this check' } });
  });
}

/** Pages scroll inside the app, so the document itself never does. Anything taller shows as blank space under the page. */
export async function expectNoBlankSpace(page: Page, at: string) {
  await expect(page.locator('h1').first()).toBeAttached();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight), { message: `${at} is taller than the window` }).toBeLessThanOrEqual(0);
}

export const openPages = [
  '/', '/library', '/pricing', '/about', '/support', '/privacy', '/chat', '/no-such-page',
  '/learning', '/learning/greetings', '/learning/family', '/learn/greetings',
  '/day/morning', '/day/morning/play', '/day/school', '/day/school/play', '/day/school/ready', '/day/dinner', '/day/bedtime',
  '/vocabulary', '/vocabulary?q=fixture', '/vocabulary/animals', '/vocabulary/animals?q=fixture', '/words/w1',
  '/stories', '/stories/hafa-adai-maria', '/games', '/flashcards', '/quiz', '/practice', '/dashboard',
];

/** A lesson from its first screen, through its cards, to its quiz. */
export async function checkLessonInProgress(page: Page) {
  await page.goto('/learn/greetings');
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { name: 'You’ll learn to say' })).toBeVisible();
  await expectNoBlankSpace(page, 'the start of a lesson');
  await main.getByRole('button', { name: 'Start the cards' }).click();
  await expect(main.getByRole('heading', { name: 'Practice cards' })).toBeAttached();
  await expectNoBlankSpace(page, 'a lesson card');
  await main.getByRole('button', { name: /skip/i }).click();
  await expect(main.getByRole('heading', { name: 'Lesson quiz' })).toBeAttached();
  await expectNoBlankSpace(page, 'a lesson quiz');
}

/** Every device has its own letters. The widest common ones find the text that doesn't fit, on any computer. */
export const WIDE_FONT = 'Verdana, "DejaVu Sans", sans-serif';
/** Text at 200% as a browser's own setting does it, which also counts for the width a layout asks for. */
export async function browserTextSize(page: Page, size: number) {
  const browser = await page.context().newCDPSession(page);
  await browser.send('Page.setFontSizes', { fontSizes: { standard: size } });
  // Left open: letting go of it drops the size on the next page.
}

/** Close to a Mac's or an iPhone's letters, on any computer. */
export const MAC_FONT = '"Helvetica Neue", Helvetica, Arial, "Liberation Sans", sans-serif';

export async function useWideFont(page: Page) {
  await page.addInitScript(font => document.addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style');
    style.id = 'test-font';
    style.textContent = `body { font-family: ${font} !important; }`;
    document.head.append(style);
  }), WIDE_FONT);
}
