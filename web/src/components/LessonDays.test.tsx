import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LessonPage } from './LessonPage';

/*
 * The server makes a day in a row of a finished deck and of a saved quiz, and of nothing else that a lesson sends.
 * So this looks at what really goes out. The server's side is in api/tests/test_streaks.py.
 */
const person = vi.hoisted(() => ({ id: 'member' }));
vi.mock('@clerk/clerk-react', () => ({
  useAuth: () => ({ userId: person.id, isSignedIn: true, getToken: async () => 'token' }),
  useUser: () => ({ user: person, isLoaded: true }),
  useClerk: () => ({ openSignUp: vi.fn(), session: { user: person, getToken: async () => 'token' } }),
}));
vi.mock('../hooks/useUserPreferences', () => ({ useUserPreferences: () => ({ preferences: { learner_mode: 'self', reading_support: 'independent' } }) }));
vi.mock('./LessonIntro', () => ({ LessonIntro: ({ onComplete }: { onComplete: () => void }) => <button onClick={onComplete}>Start cards</button> }));
vi.mock('./LessonFlashcards', async () => {
  const { useEffect } = await import('react');
  return { LessonFlashcards: ({ onComplete, onSkip, onProgress }: { onComplete: (count: number, concepts: string[]) => void; onSkip: () => void; onProgress: (index: number, viewed: number[]) => void }) => {
    useEffect(() => { onProgress(0, [0]); }, [onProgress]); // The first card is on the screen at once
    return <><button onClick={() => onComplete(3, ['a', 'b', 'c'])}>Finish cards</button><button onClick={onSkip}>Skip</button></>;
  } };
});
vi.mock('./LessonQuiz', () => ({ LessonQuiz: ({ onComplete }: { onComplete: (score: number) => void }) => <button onClick={() => onComplete(40)}>Finish quiz</button> }));

const MAKES_A_DAY = ['flashcard_viewed', 'quiz_completed'];
let client: QueryClient;
let sent: string[];
const open = () => render(
  <QueryClientProvider client={client}><MemoryRouter initialEntries={['/learn/greetings']}><Routes><Route path="/learn/:topicId" element={<LessonPage />} /></Routes></MemoryRouter></QueryClientProvider>);
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const settle = () => act(async () => { await new Promise(done => setTimeout(done, 20)); });
const days = () => sent.filter(step => MAKES_A_DAY.includes(step));

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); sent = [];
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  vi.stubGlobal('fetch', vi.fn(async (address: string, init?: RequestInit) => {
    const url = new URL(address, 'http://api.test');
    if (init?.method === 'POST' && url.pathname.startsWith('/api/learning/progress/')) sent.push(url.searchParams.get('action')!);
    return new Response(JSON.stringify(url.pathname === '/api/learning/progress' ? { topics: [] } : {}));
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('a lesson makes a day only for a finished deck or a saved quiz', () => {
  it('not when it is opened, skipped after one card, or left there', async () => {
    // Both pages that show days in a row ask again, so neither is behind the other.
    const pages = [['homepageData', 'member'], ['streak', 'member'], ['learning', 'progress', 'other']];
    for (const key of pages) client.setQueryData(key, {});
    const page = open(); await press('Start cards'); await press('Skip'); await settle();
    page.unmount(); await settle();
    expect(sent).toContain('cards_seen'); expect(days()).toEqual([]);
    expect(pages.map(key => client.getQueryState(key)?.isInvalidated)).toEqual([true, true, true]);
    localStorage.clear(); sent = [];
    const other = open(); await press('Start cards'); other.unmount(); await settle();
    expect(sent).toContain('cards_seen'); expect(days()).toEqual([]);
  });
  it('not when a quiz from another day is opened and closed again', async () => {
    const first = open(); await press('Start cards'); await press('Skip'); first.unmount(); await settle();
    sent = [];
    const again = open(); expect(screen.getByRole('button', { name: 'Finish quiz' })).toBeInTheDocument();
    await settle(); again.unmount(); await settle();
    expect(sent).toContain('start'); expect(days()).toEqual([]);
  });
  it('once for the finished deck, and then for the quiz, also one that was not passed', async () => {
    const page = open(); await press('Start cards'); await press('Finish cards');
    await waitFor(() => expect(days()).toEqual(['flashcard_viewed']));
    await settle(); expect(sent).not.toContain('cards_seen');
    await press('Finish quiz'); await waitFor(() => expect(days()).toEqual(MAKES_A_DAY));
    page.unmount(); await settle(); expect(days()).toEqual(MAKES_A_DAY);
  });
});
