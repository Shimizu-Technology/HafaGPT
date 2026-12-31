import { expect, test } from '@playwright/test';

test('Saved decks is readable on phones and practice keeps its source on return', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/flashcards');
  await page.getByRole('button', { name: 'Dictionary', exact: true }).click();
  await expect(page).toHaveURL(/source=dictionary/);
  await page.getByRole('link', { name: /Greetings/ }).click();
  await expect(page).toHaveURL(/type=dictionary/);
  await expect(page.getByRole('button', { name: /Save this (set|deck)/ })).toHaveCount(0);
  await page.getByRole('link', { name: 'Back to flashcard decks', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Dictionary', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.route('**/api/flashcards/decks?*', route => route.fulfill({ json: { decks: [{ id: 'one', topic: 'greetings', title: 'Greetings', card_type: 'default', total_cards: 2, cards_reviewed: 0, cards_due: 0, created_at: '2026-01-01T00:00:00Z' }] } }));
  await page.reload();
  const saved = page.getByRole('link', { name: 'Saved decks', exact: true });
  await expect(saved).toBeVisible();
  expect((await saved.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await saved.click();
  await expect(page).toHaveURL(/\/flashcards\/my-decks$/);
});

test('concurrent deck requests reconcile once and reject changed payloads for the same key', async ({ page }) => {
  let apiOrigin = '';
  page.on('request', request => { if (request.url().includes('/api/flashcards/decks?')) apiOrigin = new URL(request.url()).origin; });
  await page.goto('/flashcards/my-decks');
  await expect.poll(() => apiOrigin).not.toBe('');
  const result = await page.evaluate(async api => {
    const clerk = (window as unknown as { Clerk: { user: { id: string }; session: { getToken(): Promise<string> } } }).Clerk;
    const headers = { Authorization: `Bearer ${await clerk.session.getToken()}`, 'Content-Type': 'application/json', 'Idempotency-Key': crypto.randomUUID() };
    const body = { user_id: clerk.user.id, topic: 'pr4-concurrent', title: 'Concurrent save fixture', card_type: 'custom', cards: [{ front: 'Concurrent prompt', back: 'Concurrent meaning' }] };
    const save = async (payload = body) => {
      const response = await fetch(`${api}/api/flashcards/decks`, { method: 'POST', headers, body: JSON.stringify(payload) });
      return { status: response.status, data: await response.json() };
    };
    const concurrent = await Promise.all([save(), save()]);
    const changed = await save({ ...body, title: 'Different set with a reused key' });
    const response = await fetch(`${api}/api/flashcards/decks/${concurrent[0].data.deck_id}/cards`, { headers });
    const stored = await response.json();
    return { concurrent, changed, stored };
  }, apiOrigin);
  expect(result.concurrent.map(response => response.status)).toEqual([200, 200]);
  expect(result.concurrent[0].data.deck_id).toBe(result.concurrent[1].data.deck_id);
  expect(result.changed.status).toBe(409);
  expect(result.stored.cards).toHaveLength(1);
  expect(result.stored.title).toBe('Concurrent save fixture');
});
