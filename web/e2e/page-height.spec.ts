import { test } from '@playwright/test';
import { checkLessonInProgress, expectNoBlankSpace, mockLongLists, openPages } from './pageHeight';

test.beforeEach(({ page }) => mockLongLists(page));

for (const path of openPages) {
  test(`${path} leaves no blank space under the page for a visitor`, async ({ page }) => {
    await page.goto(path);
    await expectNoBlankSpace(page, path);
    await page.setViewportSize({ width: 750, height: 342 });
    await expectNoBlankSpace(page, `${path} on a phone held sideways`);
  });
}

test('a lesson in progress leaves no blank space under the page for a visitor', ({ page }) => checkLessonInProgress(page));
