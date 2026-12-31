import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

const css = readFileSync(new URL('../src/components/games/games.css', import.meta.url), 'utf8');

/** The sky of Falling Words and Word Catch, with a word that is still partly outside it. The games themselves need an account. */
test('the sky stays where it is when a word that is only just coming in gets the focus', async ({ page }) => {
  await page.setContent(`<style>${css}</style>
    <main class="fall-round fall-round--open" style="width: 340px; height: 500px">
      <div class="fall-scene" style="position: relative">
        ${['left: -90px; top: 200px', 'left: 290px; top: 100px', 'left: 100px; top: -40px', 'left: 100px; top: 480px'].map(place => `<button class="word-card" style="position: absolute; ${place}; width: 140px">word</button>`).join('')}
      </div>
    </main>`);
  const sky = page.locator('.fall-scene');
  for (const word of await page.locator('.word-card').all()) {
    await word.focus();
    await word.evaluate(element => element.scrollIntoView({ block: 'center', inline: 'center' }));
    expect(await sky.evaluate(element => [element.scrollLeft, element.scrollTop])).toEqual([0, 0]);
  }
});
