import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameHistory } from './GameHistory';
import { GameResultDetail } from './GameResultDetail';
import { QuizHistory } from './QuizHistory';
import { QuizReview } from './QuizReview';

vi.mock('@clerk/clerk-react', () => ({
  useAuth: () => ({ isSignedIn: true, userId: 'learner', sessionId: 'session', getToken: async () => 'token' }),
  useUser: () => ({ isSignedIn: true, isLoaded: true, user: { id: 'learner' } }),
}));
vi.mock('./LearnerPage', () => ({ WIDE: '', LearnerPageShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div>, LearnerPageHeader: ({ title, subtitle }: { title: string; subtitle?: string }) => <><h1>{title}</h1><p>{subtitle}</p></> }));

const pages = (page: number) => ({ page, per_page: 20, total_count: 21, total_pages: 2, has_next: page < 2, has_prev: page > 1 });
const row = { category_id: 'greetings', created_at: '2026-08-28T00:00:00Z', score: 9 };
/** What the server has: each page and each game filter with a title of its own. */
function answer(url: string) {
  const { pathname, searchParams } = new URL(url, 'http://test');
  const page = Number(searchParams.get('page')), type = searchParams.get('game_type');
  if (pathname === '/api/quiz/history') return { results: [{ ...row, id: `quiz-${page}`, category_title: `Quiz of page ${page}`, total: 10, percentage: 90 }], pagination: pages(page) };
  if (pathname === '/api/games/history') return { results: [{ ...row, id: `game-${page}`, game_type: type ?? 'memory_match', category_title: `${type ?? 'Any game'}, page ${page}` }], pagination: pages(page) };
  if (pathname.startsWith('/api/quiz/results/')) return { ...row, id: 'quiz-1', category_title: 'One quiz', total: 10, percentage: 90, answers: [] };
  return { ...row, id: 'result-1', game_type: 'memory_match', category_title: 'One round', score: 375, concept_ids: [] };
}
let server: 'on' | 'offline' | 'missing';
beforeEach(() => {
  server = 'on';
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (server === 'offline') throw new TypeError('offline');
    return { ok: server === 'on', status: server === 'on' ? 200 : 404, json: async () => answer(url) };
  }));
});
afterEach(() => vi.unstubAllGlobals());

function open(at: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } });
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[at]}><Routes>
    <Route path="/dashboard/quiz-history" element={<QuizHistory />} />
    <Route path="/dashboard/game-history" element={<GameHistory />} />
    <Route path="/quiz/review/:resultId" element={<QuizReview />} />
    <Route path="/games/results/:resultId" element={<GameResultDetail />} />
  </Routes></MemoryRouter></QueryClientProvider>);
  return client;
}

describe.each([
  ['quiz history', '/dashboard/quiz-history', /Quiz of page 1/, 'Quiz history did not load'],
  ['game history', '/dashboard/game-history', /Any game, page 1/, 'Game history did not load'],
  ['a game result', '/games/results/result-1', '375 points', 'This game did not load'],
])('%s', (_name, at, kept, failed) => {
  it('keeps what it has when it can’t be read again, says so, and tries again', async () => {
    const client = open(at);
    await screen.findByText(kept);
    server = 'offline';
    await act(async () => { await client.invalidateQueries(); });
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not be refreshed.*Showing the last loaded information/);
    expect(screen.getByText(kept)).toBeInTheDocument();
    expect(screen.queryByText(failed)).not.toBeInTheDocument();
    server = 'on';
    fireEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(screen.getByText(kept)).toBeInTheDocument();
  });
  it('says it did not load when it has nothing to show', async () => {
    server = 'offline';
    open(at);
    expect(await screen.findByRole('heading', { name: failed })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(/still saved/);
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByText(/another account|No quizzes|No games|0 (quizzes|games)/)).not.toBeInTheDocument();
  });
});

it.each([
  ['page of quizzes', '/dashboard/quiz-history', /Quiz of page 1/, () => fireEvent.click(screen.getByRole('button', { name: 'Next' }))],
  ['page of games', '/dashboard/game-history', /Any game, page 1/, () => fireEvent.click(screen.getByRole('button', { name: 'Next' }))],
  ['filter', '/dashboard/game-history', /Any game, page 1/, () => fireEvent.change(screen.getByRole('combobox', { name: 'Show' }), { target: { value: 'hangman' } })],
])('a %s that was never loaded does not show the rows of the one before', async (_name, at, before, go) => {
  open(at);
  await screen.findByText(before);
  server = 'offline';
  go();
  expect(await screen.findByRole('heading', { name: /history did not load/ })).toBeInTheDocument();
  expect(screen.queryByText(before)).not.toBeInTheDocument();
  expect(screen.queryByText(/21 .*finished/)).not.toBeInTheDocument();
});

it('does not trust an old empty list that could not be read again', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => { if (server === 'offline') throw new TypeError('offline'); return { ok: true, status: 200, json: async () => ({ results: [], pagination: { ...pages(1), total_count: 0, total_pages: 0 } }) }; }));
  const client = open('/dashboard/quiz-history');
  await screen.findByText('No quizzes yet');
  server = 'offline';
  await act(async () => { await client.invalidateQueries(); });
  expect(await screen.findByRole('heading', { name: 'Quiz history did not load' })).toBeInTheDocument();
  expect(screen.queryByText(/No quizzes yet|0 quizzes/)).not.toBeInTheDocument();
});

it('keeps the review of a quiz too', async () => {
  const client = open('/quiz/review/quiz-1');
  await screen.findByRole('heading', { name: '9 out of 10 correct' });
  server = 'offline';
  await act(async () => { await client.invalidateQueries(); });
  expect(await screen.findByRole('alert')).toHaveTextContent('This review could not be refreshed');
  expect(screen.getByRole('heading', { name: '9 out of 10 correct' })).toBeInTheDocument();
});

it('speaks of another account only when the server says the game isn’t there', async () => {
  server = 'missing';
  open('/games/results/result-1');
  expect(await screen.findByRole('heading', { name: 'This game was not found' })).toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent('It may belong to another account.');
  expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Back to game history' })).toBeInTheDocument();
});
