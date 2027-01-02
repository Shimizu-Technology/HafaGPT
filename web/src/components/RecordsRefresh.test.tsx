import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import { VocabularyList } from './VocabularyList';
import { Dashboard } from './Dashboard';

vi.mock('@clerk/clerk-react', () => ({
  useUser: () => ({ isLoaded: true, user: { id: 'refresh-test' } }),
  useAuth: () => ({ isSignedIn: true, userId: 'refresh-test', sessionId: 'refresh-session', getToken: async () => 'test-token' }),
}));
vi.mock('../hooks/useSubscription', () => ({ usePromoStatus: () => ({}), useSubscription: () => ({}) }));
vi.mock('./LearnerPage', () => ({ WIDE: '', LearnerPageShell: ({ children }: {children: React.ReactNode}) => <div>{children}</div>, LearnerPageHeader: ({ title, below }: {title: string; below?: React.ReactNode}) => <><h1>{title}</h1>{below}</> }));
vi.mock('../hooks/useStreak', () => ({ useStreak: () => ({ streak: { current_streak: 0, longest_streak: 0, is_today_active: false, today_activities: { chat: 0, games: 0, quizzes: 0 }, last_activity_date: null } }) }));
vi.mock('../hooks/useStudyProgress', () => ({ useDeckRecord: () => ({ data: {} }) }));
afterEach(() => vi.unstubAllGlobals());
function renderPage(child: React.ReactNode, path = '/') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><MemoryRouter initialEntries={[path]}>{child}</MemoryRouter></QueryClientProvider>);
  return client;
}
it('keeps actual query-cache search results through a failed background refresh', async () => {
  let unavailable = false;
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const isSearch = url.includes('/search?');
    return { ok: !(unavailable && isSearch), json: async () => isSearch
      ? { query: 'known', total: 1, results: [{ chamorro: 'Known result', definition: 'Cached meaning', examples: [] }] }
      : { total_words: 100, categories: [] } };
  }));
  const client = renderPage(<VocabularyList />, '/vocabulary?q=known');
  await screen.findByText('Cached meaning');
  unavailable = true;
  await act(async () => { await client.invalidateQueries({ queryKey: ['vocabulary', 'search'] }); });
  expect(await screen.findByRole('alert')).toHaveTextContent(/last loaded/i);
  expect(screen.getByText('Cached meaning')).toBeInTheDocument();
  expect(screen.queryByText(/No words found/)).not.toBeInTheDocument();
});
it('keeps real cached dashboard data and healthy panels when one refetch fails', async () => {
  let unavailable = false;
  vi.stubGlobal('fetch', vi.fn(async (url: string) => ({
    ok: !(unavailable && url.endsWith('/quiz/stats')),
    json: async () => url.endsWith('/quiz/stats')
      ? { total_quizzes: 7, average_score: 80, recent_results: [] }
      : url.endsWith('/games/stats') ? { total_games: 3, average_stars: 2, recent_results: [] } : { conversations: [], topics: [] },
  })));
  const client = renderPage(<Dashboard />);
  await screen.findByText(/^7 quizzes so far/);
  await screen.findByText(/^3 games so far/);
  unavailable = true;
  await act(async () => { await client.invalidateQueries({ queryKey: ['quizStats'] }); });
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/last loaded/i));
  expect(screen.getByText(/^7 quizzes so far/)).toBeInTheDocument();
  expect(screen.getByText(/^3 games so far/)).toBeInTheDocument();
  expect(screen.queryByText('Nothing here yet')).not.toBeInTheDocument();
});
it('opened offline, says the quizzes, games and chats could not be read, and never that there are none', async () => {
  onlineManager.setOnline(false);
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
  try {
    renderPage(<Dashboard />);
    for (const title of ['Quiz progress is unavailable', 'Game progress is unavailable', 'Chat history is unavailable']) expect(await screen.findByText(title)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Try again' })).toHaveLength(3);
    expect(screen.queryByText(/Nothing here yet|No quizzes|No games|not asked the tutor/)).not.toBeInTheDocument();
  } finally { onlineManager.setOnline(true); }
});
