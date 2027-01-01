import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProtectedRoute } from './ProtectedRoute';
import { LearningPathPage } from './LearningPathPage';
import { games } from '../data/gameCatalog';

const auth = vi.hoisted(() => ({ isLoaded: true, isSignedIn: false }));

// Only the hooks and buttons a signed-out page may use exist here, so reaching for a
// session token or any other account API throws and fails the test.
vi.mock('@clerk/clerk-react', () => ({
  useUser: () => ({ isLoaded: auth.isLoaded, isSignedIn: auth.isSignedIn }),
  // The public lesson list shares hooks with the member's page, so it may read who is signed in, but never a token.
  useAuth: () => ({ isLoaded: auth.isLoaded, isSignedIn: auth.isSignedIn, userId: null, getToken: () => { throw new Error('a guest page asked for a session token'); } }),
  SignUpButton: ({ children, forceRedirectUrl, signInForceRedirectUrl }: { children: ReactNode; forceRedirectUrl?: string; signInForceRedirectUrl?: string }) => (
    <span data-testid="sign-up" data-return-to={forceRedirectUrl} data-switch-return-to={signInForceRedirectUrl}>{children}</span>
  ),
  SignInButton: ({ children, forceRedirectUrl, signUpForceRedirectUrl }: { children: ReactNode; forceRedirectUrl?: string; signUpForceRedirectUrl?: string }) => (
    <span data-testid="sign-in" data-return-to={forceRedirectUrl} data-switch-return-to={signUpForceRedirectUrl}>{children}</span>
  ),
}));

vi.mock('../hooks/useTheme', () => ({
  useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }),
}));

const fetchMock = vi.fn();

beforeEach(() => {
  auth.isLoaded = true;
  auth.isSignedIn = false;
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({ ok: false, json: async () => ({}) });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function Guarded({ label = 'Signed-in content' }: { label?: string }) {
  return <ProtectedRoute><p>{label}</p></ProtectedRoute>;
}

function renderAt(initialEntry: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = () => (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/learning" element={<Guarded />} />
          <Route path="/learning/:topicId" element={<Guarded />} />
          <Route path="/learn/:topicId" element={<Guarded />} />
          <Route path="/games" element={<Guarded />} />
          <Route path="/games/:gameId" element={<Guarded />} />
          <Route path="/flashcards" element={<Guarded />} />
          <Route path="/quiz" element={<Guarded />} />
          <Route path="/dashboard" element={<Guarded />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
  const view = render(tree());
  // A fresh element, so React re-renders the guard after the mocked account state changes.
  return { ...view, rerenderTree: () => view.rerender(tree()) };
}

describe('ProtectedRoute sign-in gate', () => {
  it('previews every game for a guest', async () => {
    renderAt('/games');

    expect(await screen.findByRole('heading', { level: 1, name: 'Games' })).toBeInTheDocument();
    expect(games).toHaveLength(12);
    for (const game of games) {
      expect(screen.getByRole('link', { name: new RegExp(game.title) })).toHaveAttribute('href', game.to);
    }
    expect(screen.queryByText('Signed-in content')).not.toBeInTheDocument();
  });

  it('offers one primary account action and a quiet sign-in, with no benefit list or repeated free claim', async () => {
    renderAt('/games');
    await screen.findByRole('heading', { level: 1, name: 'Games' });

    expect(within(screen.getByRole('main')).getAllByRole('button')).toHaveLength(2);
    const create = screen.getByRole('button', { name: 'Create a free account' });
    expect(create).toHaveClass('action-primary');
    const signIn = screen.getByRole('button', { name: 'Sign in' });
    expect(signIn).not.toHaveClass('action-primary');
    expect(screen.queryByText(/100% free/)).not.toBeInTheDocument();
    expect(screen.queryByText(/credit card/i)).not.toBeInTheDocument();
    expect(screen.getAllByText(/no card needed/i)).toHaveLength(1);
    // The mark is the hibiscus, and no tinted icon tile sits beside the title.
    expect(document.querySelector('svg[viewBox="0 0 48 48"]')).toBeInTheDocument();
    expect(document.querySelector('.page-sky [class*="bg-coral-100"]')).not.toBeInTheDocument();
    // Every game, with the pictures a member sees.
    const games = within(screen.getByRole('main')).getAllByRole('link');
    expect(games).toHaveLength(12);
    for (const game of games) expect(game.querySelector('svg.spot')).toBeInTheDocument();
  });

  it('shows the first phrases of a chosen topic, and carries a guest through sign-up back to it', async () => {
    const { rerenderTree } = renderAt('/learning/family');

    expect(await screen.findByRole('heading', { level: 1, name: 'Family Members' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'You’ll learn to say' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Greetings & Basics' })).toHaveAttribute('href', '/learn/greetings');
    for (const [url, init] of fetchMock.mock.calls) {
      expect(String(url)).toMatch(/\/api\/promo\/status$|\/api\/audio\/manifest$|audio_manifest\.json/);
      expect(JSON.stringify(init ?? {})).not.toMatch(/authorization/i);
    }
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Back to all lessons' })).toHaveAttribute('href', '/learning');
    expect(screen.getByRole('link', { name: 'See all lessons' })).toHaveAttribute('href', '/learning');
    // Both ways in come back to this topic, including the switch between sign-up and sign-in.
    expect(screen.getByTestId('sign-up')).toHaveAttribute('data-return-to', '/learning/family');
    expect(screen.getByTestId('sign-up')).toHaveAttribute('data-switch-return-to', '/learning/family');
    expect(screen.getByTestId('sign-in')).toHaveAttribute('data-return-to', '/learning/family');
    expect(screen.getByTestId('sign-in')).toHaveAttribute('data-switch-return-to', '/learning/family');
    expect(screen.queryByText('Signed-in content')).not.toBeInTheDocument();

    // Clerk finishes sign-up on that address; the same route now opens the topic.
    auth.isSignedIn = true;
    rerenderTree();
    expect(await screen.findByText('Signed-in content')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create a free account' })).not.toBeInTheDocument();
  });

  it('carries a guest from a chosen game back to that game, keeping its query and hash', async () => {
    renderAt('/games');
    fireEvent.click(await screen.findByRole('link', { name: /Sound Match/ }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Sound Match' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to all games' })).toHaveAttribute('href', '/games');
    expect(screen.getByRole('link', { name: 'See all games' })).toHaveAttribute('href', '/games');
    expect(screen.getByTestId('sign-up')).toHaveAttribute('data-return-to', '/games/sound-match');
    expect(screen.getByTestId('sign-in')).toHaveAttribute('data-return-to', '/games/sound-match');
  });

  it('returns to the exact address, including search and hash', async () => {
    renderAt('/games/memory?group=words#library');

    expect(await screen.findByRole('heading', { level: 1, name: 'Memory Match' })).toBeInTheDocument();
    expect(screen.getByTestId('sign-up')).toHaveAttribute('data-return-to', '/games/memory?group=words#library');
  });

  it('names a topic opened from the lesson route', async () => {
    renderAt('/learn/family');

    expect(await screen.findByRole('heading', { level: 1, name: 'Family Members' })).toBeInTheDocument();
    expect(screen.getByTestId('sign-up')).toHaveAttribute('data-return-to', '/learn/family');
  });

  it('falls back to the plain gate for a topic that does not exist', async () => {
    renderAt('/learning/not-a-topic');

    expect(await screen.findByRole('heading', { level: 1, name: 'Lessons' })).toBeInTheDocument();
    expect(screen.queryAllByRole('link', { name: /Greetings/ })).toHaveLength(0);
    expect(screen.getByTestId('sign-up')).toHaveAttribute('data-return-to', '/learning/not-a-topic');
  });

  it.each([
    ['/flashcards', 'Flashcards', '/flashcards/greetings?type=curated', 8],
    ['/quiz', 'Quizzes', '/quiz/greetings', 20],
  ])('shows a visitor the real list on %s, above the account box, and asks nothing for it', async (path, title, link, atLeast) => {
    renderAt(path);

    expect(await screen.findByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    const main = screen.getByRole('main');
    const first = (await within(main).findAllByRole('listitem'))[0];
    expect(within(main).getAllByRole('listitem').length).toBeGreaterThanOrEqual(atLeast);
    expect(within(main).getAllByRole('link').map(item => item.getAttribute('href'))).toContain(link);
    expect(first.compareDocumentPosition(within(main).getByRole('button', { name: 'Create a free account' }))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(screen.getByTestId('sign-up')).toHaveAttribute('data-return-to', path);
    expect(fetchMock.mock.calls.filter(([url]) => /flashcards|quiz|vocabulary/.test(String(url)))).toEqual([]);
  });

  it('keeps routes with nothing to preview short, honest, and pointed at free content', async () => {
    renderAt('/dashboard');

    expect(await screen.findByRole('heading', { level: 1, name: 'Your progress' })).toBeInTheDocument();
    const main = screen.getByRole('main');
    expect(within(main).getByRole('button', { name: 'Create a free account' })).toBeInTheDocument();
    expect(within(main).getByRole('link', { name: /Explore free content/ })).toHaveAttribute('href', '/vocabulary');
    expect(within(main).queryAllByRole('listitem')).toHaveLength(0);
  });

  it('shows a guest the lesson list without asking the server for anything about an account', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><MemoryRouter initialEntries={['/learning']}><LearningPathPage /></MemoryRouter></QueryClientProvider>);

    expect(await screen.findByRole('heading', { level: 1, name: 'Lessons' })).toBeInTheDocument();
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 20)); });
    for (const [url, init] of fetchMock.mock.calls) {
      expect(String(url)).toMatch(/\/api\/promo\/status$|\/api\/audio\/manifest$|audio_manifest\.json/);
      expect(JSON.stringify(init ?? {})).not.toMatch(/authorization/i);
    }
  });

  it('leaves signed-in learners on the real page', () => {
    auth.isSignedIn = true;
    renderAt('/learning');

    expect(screen.getByText('Signed-in content')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create a free account' })).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('waits while the account state loads', () => {
    auth.isLoaded = false;
    renderAt('/learning');

    expect(screen.getByText('Loading…')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Create a free account' })).not.toBeInTheDocument();
  });
});
