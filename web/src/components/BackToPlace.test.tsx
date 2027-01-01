import { act, fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const account = vi.hoisted(() => ({ decks: undefined as { decks: object[] } | undefined, asked: [] as unknown[][], failed: false }));
vi.mock('@clerk/clerk-react', () => ({ useUser: () => ({ user: { id: 'me' }, isLoaded: true }) }));
vi.mock('../hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));
vi.mock('../hooks/useUserPreferences', () => ({ useUserPreferences: () => ({ preferences: {} }) }));
vi.mock('../hooks/useFlashcardsQuery', () => ({ useUserDecks: (...args: unknown[]) => { account.asked.push(args); return { data: account.decks, isError: account.failed }; } }));

/** A fresh load of the site, as a reload gives: nothing is remembered from before. */
async function open(...visited: string[]) {
  vi.resetModules();
  const [{ useRememberPlace }, { Games }, { ConversationList }, { LibraryPage }] = await Promise.all([
    import('../lib/cameFrom'), import('./Games'), import('./ConversationList'), import('./LibraryPage'),
  ]);
  const Place = ({ place }: { place: '/' | '/learning' }) => { useRememberPlace(place); return <h1>{place === '/' ? 'My day' : 'Lessons'}</h1>; };
  const router = createMemoryRouter([
    { path: '/', element: <Place place="/" /> }, { path: '/learning', element: <Place place="/learning" /> },
    { path: '/library', element: <LibraryPage /> }, { path: '/games', element: <Games /> }, { path: '/games/:game', element: <p>A game</p> }, { path: '/practice', element: <ConversationList /> },
  ], { initialEntries: [visited[0]] });
  const view = render(<RouterProvider router={router} />);
  const go = (to: string | number) => act(async () => { await router.navigate(to as string); });
  for (const page of visited.slice(1)) await go(page);
  return { router, go, view };
}
const back = (name: string) => screen.getByRole('link', { name });

describe('Back from a list of ways to practice', () => {
  beforeEach(() => { account.decks = undefined; account.asked = []; });

  it.each([
    [['/', '/games'], 'Back to My day', '/'],
    [['/learning', '/games'], 'Back to lessons', '/learning'],
    [['/learning', '/library', '/games'], 'Back to all the tools', '/library'],
    [['/learning', '/library'], 'Back to lessons', '/learning'],
    [['/', '/library'], 'Back to My day', '/'],
    // Another stop on the way doesn't count, and neither does a game played in between.
    [['/learning', '/games', '/games/memory', '/games'], 'Back to lessons', '/learning'],
    [['/learning', '/games', '/practice'], 'Back to lessons', '/learning'],
    [['/learning', '/', '/games'], 'Back to My day', '/'],
  ])('%j: %s', async (visited, name, href) => {
    await open(...visited);
    expect(back(name)).toHaveAttribute('href', href);
  });

  it.each(['/games', '/library', '/practice'])('goes to My day from %s opened from a link, and after a reload', async path => {
    const { view } = await open('/learning', path);
    expect(back('Back to lessons')).toBeInTheDocument();
    view.unmount();
    await open(path);
    expect(back('Back to My day')).toHaveAttribute('href', '/');
  });

  it('does not bounce: after our Back, the browser’s own Back leaves the list behind', async () => {
    const { router, go } = await open('/', '/learning', '/games');
    fireEvent.click(back('Back to lessons'));
    await screen.findByRole('heading', { name: 'Lessons' });
    const seen: string[] = [];
    for (let step = 0; step < 3; step += 1) { await go(-1); seen.push(router.state.location.pathname); }
    expect(seen).not.toContain('/games');
    expect(router.state.location.pathname).toBe('/');
  });

  it('keeps the name right when the browser’s Back and Forward are used', async () => {
    const { go } = await open('/learning', '/library', '/games');
    expect(back('Back to all the tools')).toBeInTheDocument();
    await go(-1);
    expect(back('Back to lessons')).toBeInTheDocument();
    await go(-1);
    await go(1);
    expect(back('Back to lessons')).toBeInTheDocument();
    await go(1);
    expect(back('Back to all the tools')).toBeInTheDocument();
  });
});

describe('the Saved decks link in All the tools', () => {
  beforeEach(() => { account.decks = undefined; account.asked = []; account.failed = false; });
  it.each([
    ['not known yet', undefined, false, 1],
    ['known to be empty', { decks: [] }, false, 0],
    ['empty before, and the last look failed', { decks: [] }, true, 1],
    ['at least one', { decks: [{}] }, false, 1],
  ])('%s', async (_, decks, failed, links) => {
    account.decks = decks;
    account.failed = failed;
    await open('/library');
    expect(screen.queryAllByRole('link', { name: 'Saved decks' })).toHaveLength(links);
    expect(back('Quiz history')).toBeInTheDocument();
    // It only looks at what is already there.
    expect(account.asked.every(([, enabled]) => enabled === false)).toBe(true);
  });
});
