import { expect, test, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const legacyRecoveryModule = readFile(
  new URL('../public/stale-build-recovery.js', import.meta.url),
  'utf8',
);
const currentBuiltHtml = readFile(new URL('../dist/index.html', import.meta.url), 'utf8');

const baselineAudioManifest = readFile(new URL('../public/audio_manifest.json', import.meta.url), 'utf8').then(JSON.parse);

const promoStatus = {
  active: false,
  end_date: null,
  message: null,
  theme: 'default',
  theme_active: false,
  theme_end_date: null,
};

async function mockPublicApi(page: Page) {
  await page.route('**/api/**', async (route) => {
    const url = new URL(route.request().url());

    if (url.pathname === '/api/audio/manifest') {
      await route.fulfill({ json: await baselineAudioManifest });
      return;
    }

    if (url.pathname === '/api/promo/status') {
      await route.fulfill({ json: promoStatus });
      return;
    }

    if (url.pathname === '/api/vocabulary/categories') {
      await route.fulfill({
        json: {
          total_words: 10_000,
          categories: [
            {
              id: 'greetings',
              title: 'Greetings',
              icon: 'G',
              description: 'Common greetings',
              word_count: 24,
            },
          ],
        },
      });
      return;
    }

    if (url.pathname === '/api/vocabulary/categories/greetings') {
      await route.fulfill({
        json: {
          category: {
            id: 'greetings',
            title: 'Greetings & Basics',
            icon: 'G',
            description: 'Common greetings',
            word_count: 1,
          },
          total: 1,
          words: [
            {
              chamorro: 'håfa adai',
              part_of_speech: 'phrase',
              definition: 'hello',
              examples: [{ chamorro: 'Håfa adai, Maria!', english: 'Hello, Maria!' }],
            },
          ],
        },
      });
      return;
    }

    if (url.pathname === '/api/vocabulary/search') {
      await route.fulfill({
        json: {
          query: url.searchParams.get('q') || '',
          total: 1,
          results: [
            {
              chamorro: 'guåhu',
              part_of_speech: 'pronoun',
              definition: 'I; me',
              examples: [],
            },
          ],
        },
      });
      return;
    }

    if (url.pathname === '/api/vocabulary/word-of-the-day') {
      await route.fulfill({
        json: {
          chamorro: 'håfa adai',
          english: 'hello',
          part_of_speech: 'phrase',
          example: null,
          category: 'greetings',
          date: '2026-08-19',
        },
      });
      return;
    }

    if (url.pathname === '/api/usage/today') {
      await route.fulfill({
        json: {
          chat_count: 0,
          game_count: 0,
          quiz_count: 0,
          chat_limit: 5,
          game_limit: 5,
          quiz_limit: 5,
          is_premium: false,
        },
      });
      return;
    }

    if (url.pathname === '/api/homepage/data') {
      await route.fulfill({
        json: {
          streak: null,
          xp: null,
          quiz_stats: null,
          game_stats: null,
          weak_areas: null,
          sr_summary: null,
          recommended: null,
          all_progress: null,
        },
      });
      return;
    }

    if (url.pathname === '/api/stories/available') {
      await route.fulfill({
        json: {
          stories: [],
          total: 0,
          by_category: {},
          availability: {
            status: 'available',
            enabled: true,
            sourceName: 'Test source',
            sourceUrl: 'https://example.com',
            message: '',
          },
        },
      });
      return;
    }

    if (url.pathname === '/api/stories/lengguahita-test') {
      await route.fulfill({
        json: {
          id: 'lengguahita-test',
          title: 'Keyboard story',
          titleEnglish: 'Keyboard test',
          titleChamorro: 'Prueba',
          author: 'Test author',
          description: 'A browser test story',
          difficulty: 'beginner',
          category: 'test',
          source: 'test',
          sourceUrl: 'https://example.com/story',
          sourceName: 'Test source',
          attribution: 'Test attribution',
          paragraphs: [{
            id: 'paragraph-1',
            chamorro: 'Håfa adai.',
            english: 'Hello.',
            words: [],
          }],
          paragraphCount: 1,
          wordCount: 2,
          readingTime: 1,
        },
      });
      return;
    }

    if (decodeURIComponent(url.pathname) === '/api/vocabulary/word/håfa') {
      await route.fulfill({
        json: {
          found: true,
          chamorro: 'håfa',
          definition: 'what',
          examples: [],
        },
      });
      return;
    }

    await route.fulfill({ status: 404, json: { detail: 'Not mocked in public browser test' } });
  });
}

function monitorRuntimeErrors(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') {
      const location = message.location().url;
      errors.push(`console: ${message.text()}${location ? ` (${location})` : ''}`);
    }
  });
  return errors;
}

test.beforeEach(async ({ page }) => {
  await mockPublicApi(page);
});

test('pre-migration cached page recovers without clearing learner browser data', async ({ page }) => {
  const runtimeErrors = monitorRuntimeErrors(page);
  await page.goto('/');
  await page.evaluate(async () => {
    localStorage.setItem('hafagpt-recovery-sentinel', 'preserved');
    document.cookie = 'hafagpt-recovery-sentinel=preserved; path=/';
    const learnerCache = await caches.open('learner-data-sentinel');
    await learnerCache.put('/learner-data-sentinel', new Response('preserved'));
  });

  let legacyShellLoads = 0;
  await page.route(/\/\?legacy_profile=1/, async (route) => {
    legacyShellLoads += 1;
    if (legacyShellLoads === 1) {
      await route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<!doctype html><html><body><div id="root"></div><script type="module" src="/assets/index-retired.js"></script></body></html>',
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: await currentBuiltHtml,
    });
  });
  await page.route('**/assets/index-retired.js', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: await legacyRecoveryModule,
    });
  });

  await page.goto('/?legacy_profile=1');

  await expect(page.getByRole('heading', { name: 'Learn Chamorro at home' })).toBeVisible({ timeout: 6_000 });
  await expect(page).not.toHaveURL(/__hafagpt_recovery=/);
  expect(legacyShellLoads).toBe(2);
  await expect.poll(() => page.evaluate(async () => ({
    localStorage: localStorage.getItem('hafagpt-recovery-sentinel'),
    cookie: document.cookie.includes('hafagpt-recovery-sentinel=preserved'),
    learnerCache: (await caches.keys()).includes('learner-data-sentinel'),
    recoveryMarker: sessionStorage.getItem('hafagpt:stale-build-recovery'),
  }))).toEqual({
    localStorage: 'preserved',
    cookie: true,
    learnerCache: true,
    recoveryMarker: null,
  });
  expect(runtimeErrors).toEqual([]);
});

test('persistent pre-migration asset failure stops after one recovery attempt', async ({ page }) => {
  let legacyShellLoads = 0;
  await page.route(/\/\?legacy_profile=1/, async (route) => {
    legacyShellLoads += 1;
    await route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<!doctype html><html><body><div id="root"></div><script type="module" src="/assets/index-retired.js"></script></body></html>',
    });
  });
  await page.route('**/assets/index-retired.js', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/javascript',
      body: await legacyRecoveryModule,
    });
  });

  await page.goto('/?legacy_profile=1');

  await expect(page.getByRole('heading', { name: 'HåfaGPT could not start' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expect(page).toHaveURL(/__hafagpt_recovery=/);
  expect(legacyShellLoads).toBe(2);
});

test('stale entry asset recovers instead of leaving a blank page', async ({ page }) => {
  let simulatedMissingAsset = false;

  await page.route('**/assets/index-*.js', async (route) => {
    if (!simulatedMissingAsset) {
      simulatedMissingAsset = true;
      await route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<!doctype html><title>Stale SPA fallback</title>',
      });
      return;
    }

    await route.continue();
  });

  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Learn Chamorro at home' })).toBeVisible();
  expect(simulatedMissingAsset).toBe(true);
  await expect.poll(() => page.evaluate(() => (
    sessionStorage.getItem('hafagpt:stale-build-recovery')
  ))).toBeNull();
  await expect(page).not.toHaveURL(/__hafagpt_recovery=/);
});

test('persistent entry failure stops after one recovery attempt', async ({ page }) => {
  await page.route('**/assets/index-*.js', async (route) => {
    await route.fulfill({
      status: 404,
      contentType: 'text/plain',
      body: 'Retired application asset',
    });
  });

  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'HåfaGPT could not start' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expect(page).toHaveURL(/__hafagpt_recovery=/);
});

test('persistent initial route failure stops after one recovery attempt', async ({ page }) => {
  await page.route('**/assets/HomePage-*.js', async (route) => {
    await route.fulfill({
      status: 404,
      contentType: 'text/plain',
      body: 'Retired initial route asset',
    });
  });

  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'HåfaGPT could not start' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  await expect(page).toHaveURL(/__hafagpt_recovery=/);
});

for (const blockedStorage of [false, true]) {
  test(`persistent post-boot asset failure stops after one recovery (storage blocked: ${blockedStorage})`, async ({ page }) => {
    let documentLoads = 0;
    page.on('request', (request) => {
      if (request.isNavigationRequest() && request.frame() === page.mainFrame()) documentLoads += 1;
    });
    await page.route('**/assets/retired-after-boot.js', async (route) => {
      await route.fulfill({ contentType: 'application/javascript', body: await legacyRecoveryModule });
    });
    await page.addInitScript(({ blockedStorage }) => {
      if (blockedStorage) {
        Object.defineProperty(window, 'sessionStorage', {
          get() { throw new DOMException('Storage unavailable', 'SecurityError'); },
        });
      }
      const observer = new MutationObserver(() => {
        if (document.documentElement.dataset.hafagptBooted !== 'true') return;
        observer.disconnect();
        // Simulate an asset that fails on every visit, after React has rendered.
        const script = document.createElement('script');
        script.type = 'module';
        script.src = '/assets/retired-after-boot.js';
        document.body.append(script);
      });
      observer.observe(document, { subtree: true, attributes: true });
    }, { blockedStorage });

    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'HåfaGPT could not start' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
    // A late success callback must not hide the recovery error either.
    await page.evaluate(() => window.__hafagptMarkBootSuccessful?.());
    await expect(page.getByRole('heading', { name: 'HåfaGPT could not start' })).toBeVisible();
    expect(documentLoads).toBe(2);
  });
}

test('an optional preload failure does not reload a working page', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Learn Chamorro at home' })).toBeVisible();
  const result = await page.evaluate(() => {
    const event = new Event('vite:preloadError', { cancelable: true });
    window.dispatchEvent(event);
    return {
      defaultPrevented: event.defaultPrevented,
      recoveryVisible: Boolean(document.querySelector('[data-hafagpt-startup-status]')),
    };
  });
  // Let the optional import reject into its own catch instead of global recovery.
  expect(result).toEqual({ defaultPrevented: false, recoveryVisible: false });
  await expect(page.getByRole('heading', { name: 'Learn Chamorro at home' })).toBeVisible();
});

test('returning profile still starts when persistent browser storage is unavailable', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new DOMException('Simulated unavailable profile storage', 'SecurityError');
      },
    });
  });

  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Learn Chamorro at home' })).toBeVisible({ timeout: 6_000 });
  await expect(page.locator('[data-hafagpt-startup-status]')).toHaveCount(0);
  await expect(page.locator('html')).toHaveAttribute('data-hafagpt-booted', 'true');

  await page.goto('/games');
  await expect(page.getByRole('heading', { name: 'We could not check your sign-in' })).toBeVisible({ timeout: 6_000 });
  await expect(page.getByRole('link', { name: 'Return home' })).toBeVisible();
});

test('public learner can reach the dictionary and search it', async ({ page }) => {
  const errors = monitorRuntimeErrors(page);

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Learn Chamorro at home' })).toBeVisible();

  await page.getByRole('searchbox', { name: /Look up a word/ }).fill('guåhu');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/vocabulary\?q=/);
  await expect(page.getByRole('heading', { name: 'Dictionary', exact: true })).toBeVisible();

  await expect(page.getByRole('textbox', { name: 'Search all Chamorro words' })).toHaveValue('guåhu');
  await expect(page.getByText('guåhu', { exact: true })).toBeVisible();
  await expect(page.getByText('I; me', { exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'Back to My day' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'Learn Chamorro at home' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('translation shortcut selects translation intent without sending a message', async ({ page }) => {
  const errors = monitorRuntimeErrors(page);

  await page.goto('/chat?intent=translate');
  await expect(page).toHaveURL(/\/chat\?intent=translate$/);
  const translateTask = page.getByRole('group', { name: 'Tutor task' }).getByRole('button', { name: 'Translate', exact: true });
  await expect(translateTask).toBeVisible();
  await expect(translateTask).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByPlaceholder('Paste a phrase, message, or notice…')).toBeVisible();
  // Nothing to send yet; a guest is asked to sign in only when sending.
  await expect(page.getByRole('button', { name: /Send message/i })).toBeDisabled();
  expect(errors).toEqual([]);
});

test('chat empty state and composer remain readable on a narrow phone', async ({ page }) => {
  const errors = monitorRuntimeErrors(page);

  await page.goto('/chat?intent=translate');
  await expect(page.getByText('Paste a phrase or notice, or try a short translation.')).toBeVisible();
  const translateTask = page.getByRole('group', { name: 'Tutor task' }).getByRole('button', { name: 'Translate', exact: true });
  await expect(translateTask).toBeVisible();
  await expect(translateTask).toHaveAttribute('aria-expanded', 'true');

  const composer = page.getByLabel('Message input');
  await expect(composer).toHaveAttribute('placeholder', 'Paste a phrase, message, or notice…');
  await expect(composer).toHaveCSS('font-size', '16px');
  await expect.poll(async () => page.locator('html').evaluate((element) => element.scrollWidth <= window.innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('chat keeps its header gutter outside the scrollable messages viewport', async ({ page }) => {
  const errors = monitorRuntimeErrors(page);

  await page.goto('/chat');
  const spacing = await page.getByTestId('chat-messages-viewport').evaluate((viewport) => {
    const scroller = viewport.querySelector<HTMLElement>('[data-testid="chat-messages"]');
    if (!scroller) throw new Error('Messages scroller is missing');

    const viewportRect = viewport.getBoundingClientRect();
    const scrollerRect = scroller.getBoundingClientRect();
    return {
      gutter: scrollerRect.top - viewportRect.top,
      viewportPaddingTop: Number.parseFloat(getComputedStyle(viewport).paddingTop),
      scrollerPaddingTop: Number.parseFloat(getComputedStyle(scroller).paddingTop),
    };
  });

  // Compact phones retain a real gutter; it belongs to the viewport, not the scroller.
  expect(spacing.gutter).toBeGreaterThanOrEqual(12);
  expect(spacing.gutter).toBeCloseTo(spacing.viewportPaddingTop, 0);
  expect(spacing.scrollerPaddingTop).toBe(0);
  expect(errors).toEqual([]);
});

test('public learner can open stories and protected games fail closed', async ({ page }) => {
  const errors = monitorRuntimeErrors(page);

  await page.goto('/stories');
  await expect(page.getByRole('heading', { name: 'Chamorro stories' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Our stories' })).toHaveAttribute('aria-pressed', 'true');

  await page.goto('/games');
  await expect(page.getByRole('heading', { level: 1, name: 'Games' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Sound Match/ })).toBeVisible();
  await expect(page.getByRole('main').getByRole('button', { name: 'Create a free account' })).toBeVisible();
  await expect(page.getByRole('main').getByRole('button', { name: 'Sign in' })).toBeVisible();

  await page.goto('/learning');
  await expect(page.getByRole('heading', { level: 1, name: 'Lessons' })).toBeVisible();
  await expect(page.locator('main ol > li')).toHaveCount(21);
  await expect(page.getByRole('main').getByRole('link', { name: /Greetings & Basics/ })).toContainText('Free, no account');
  await page.getByRole('link', { name: /Family Members/ }).click();
  await expect(page).toHaveURL(/\/learning\/family$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Family Members' })).toBeVisible();
  await expect(page.getByRole('main').getByRole('button', { name: 'Create a free account' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('dictionary category and story reader keep detail interactions accessible', async ({ page }) => {
  const errors = monitorRuntimeErrors(page);

  await page.goto('/vocabulary/greetings');
  await expect(page.getByRole('heading', { name: 'Greetings & Basics' })).toBeVisible();
  // Under 16px, an iPhone zooms the page on focus.
  const search = page.getByLabel('Search in Greetings & Basics');
  expect(await search.evaluate(element => parseFloat(getComputedStyle(element).fontSize))).toBeGreaterThanOrEqual(16);
  await page.getByRole('button', { name: /håfa adai phrase hello/ }).click();
  await expect(page.getByText('Håfa adai, Maria!')).toBeVisible();

  await page.goto('/stories/hafa-adai-maria');
  await expect(page.getByRole('heading', { name: 'Håfa Adai, Maria!' })).toBeVisible();
  await page.getByRole('button', { name: 'Meaning of Håfa', exact: true }).click();
  await expect(page.locator('.story-word-popover').filter({ visible: true })).toContainText('what');

  await expect.poll(async () => page.locator('html').evaluate((element) => element.scrollWidth <= window.innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('external story word dialog traps and restores keyboard focus', async ({ page }) => {
  const errors = monitorRuntimeErrors(page);

  await page.goto('/stories/lengguahita/lengguahita-test');
  await expect(page.getByRole('heading', { name: 'Keyboard story' })).toBeVisible();

  const wordButton = page.getByRole('button', { name: 'Håfa', exact: true });
  await wordButton.focus();
  await page.keyboard.press('Enter');

  const dialog = page.getByRole('dialog', { name: 'håfa' });
  const closeButton = page.getByRole('button', { name: 'Close word details' });
  await expect(dialog).toBeVisible();
  await expect(closeButton).toBeFocused();

  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: 'Listen: håfa' })).toBeFocused();
  await page.keyboard.press('Escape');

  await expect(dialog).toBeHidden();
  await expect(wordButton).toBeFocused();
  expect(errors).toEqual([]);
});

test('critical pages fit the viewport without horizontal overflow', async ({ page }) => {
  const errors = monitorRuntimeErrors(page);

  for (const path of [
    '/',
    '/vocabulary',
    '/vocabulary/greetings',
    '/stories',
    '/stories/hafa-adai-maria',
    '/chat?intent=translate',
    '/about',
    '/support',
    '/privacy',
    '/pricing',
    '/share/not-found',
  ]) {
    await page.goto(path);
    await expect(page.locator('body')).toBeVisible();
    await expect.poll(async () => {
      try {
        return await page.locator('html').evaluate((element) => element.scrollWidth <= window.innerWidth);
      } catch {
        return false;
      }
    }).toBe(true);
  }

  expect(errors.filter((error) => !error.includes('/api/share/not-found'))).toEqual([]);
});

test('public information and shared-link recovery stay clear without authentication', async ({ page }) => {
  const errors = monitorRuntimeErrors(page);

  await page.goto('/about');
  await expect(page.getByRole('heading', { name: 'Why I built HåfaGPT' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ask HåfaGPT' })).toBeVisible();

  await page.goto('/support');
  await expect(page.getByRole('heading', { name: 'How can we help?' })).toBeVisible();
  await page.getByText('How accurate is the AI tutor?').click();
  await expect(page.getByText(/retrieves from governed Chamorro references/i)).toBeVisible();

  await page.goto('/privacy');
  await expect(page.getByRole('heading', { name: 'Privacy policy' })).toBeVisible();
  await expect(page.getByRole('heading', { name: "Children's Privacy" })).toBeVisible();

  await page.goto('/pricing');
  await expect(page.getByRole('heading', { name: 'Plans and prices' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Free', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Premium', exact: true })).toBeVisible();

  await page.goto('/share/not-found');
  await expect(page.getByRole('alert')).toContainText(/not found/i);
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Go to HåfaGPT', exact: true })).toBeVisible();

  expect(errors.filter((error) => !error.includes('/api/share/not-found'))).toEqual([]);
});

test('shared navigation and reduced-motion behavior follow accessibility preferences', async ({ page }) => {
  const errors = monitorRuntimeErrors(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');

  const animationDuration = await page.evaluate(() => {
    const probe = document.createElement('div');
    probe.className = 'animate-bounce';
    document.body.appendChild(probe);
    const duration = getComputedStyle(probe).animationDuration;
    probe.remove();
    return duration;
  });
  expect(animationDuration).toBe('0.001s');

  const primaryNavigation = page.getByRole('navigation', { name: 'Primary' });
  await expect(primaryNavigation).toBeVisible();
  await expect(primaryNavigation.getByRole('link', { name: 'My day' })).toHaveAttribute('aria-current', 'page');
  await primaryNavigation.getByRole('link', { name: 'Dictionary' }).click();
  await expect(page.getByRole('heading', { name: 'Dictionary', exact: true })).toBeVisible();
  await expect(primaryNavigation.getByRole('link', { name: 'Dictionary' })).toHaveAttribute('aria-current', 'page');

  expect(errors).toEqual([]);
});

test('Back from a list names the page it was opened from, and My day after a reload', async ({ page }) => {
  await page.goto('/learning');
  await page.getByRole('main').getByRole('link', { name: /^Stories/ }).click();
  const toLessons = page.getByRole('link', { name: 'Back to lessons', exact: true });
  await expect(toLessons).toBeVisible();
  await toLessons.click();
  await expect(page).toHaveURL(/\/learning$/);
  // The browser's own Back doesn't return to the list we left.
  await page.getByRole('main').getByRole('link', { name: 'All the tools', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'All the tools' })).toBeVisible();
  await page.getByRole('main').getByRole('link', { name: /^Stories/ }).click();
  await page.getByRole('link', { name: 'Back to all the tools', exact: true }).click();
  await expect(page).toHaveURL(/\/library$/);
  await expect(toLessons).toBeVisible();
  await toLessons.click();
  await expect(page).toHaveURL(/\/learning$/);
  for (let step = 0; step < 3; step += 1) {
    await page.goBack();
    await expect(page).not.toHaveURL(/\/stories$/);
  }
  await page.goto('/learning');
  await page.getByRole('main').getByRole('link', { name: /^Stories/ }).click();
  await expect(toLessons).toBeVisible();
  await page.reload();
  await expect(page.getByRole('link', { name: 'Back to My day', exact: true })).toBeVisible();
});
