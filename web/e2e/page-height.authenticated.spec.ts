import { test } from '@playwright/test';
import { checkLessonInProgress, expectNoBlankSpace, mockLongLists, openPages } from './pageHeight';

test.beforeEach(({ page }) => mockLongLists(page));

for (const path of [...openPages, '/settings', '/flashcards/review', '/flashcards/my-decks', '/quiz/greetings', '/games/memory', '/dashboard/quiz-history', '/dashboard/game-history']) {
  test(`${path} leaves no blank space under the page for a member`, async ({ page }) => {
    await page.goto(path);
    await expectNoBlankSpace(page, path);
  });
}

test('a lesson in progress leaves no blank space under the page for a member', ({ page }) => checkLessonInProgress(page));
