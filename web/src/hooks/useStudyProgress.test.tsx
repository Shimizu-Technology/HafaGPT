import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readNextDays } from '../lib/studyAnswers';
import { useDeckProgress, useDeckRecord, useLastQuizScores, useNextDays } from './useStudyProgress';
const auth = vi.hoisted(() => ({ userId: 'a' as string | null, isSignedIn: true, getToken: vi.fn<() => Promise<string | null>>() }));
vi.mock('@clerk/clerk-react', () => ({ useAuth: () => auth }));
function makeWrapper(client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
beforeEach(() => {
  auth.userId = 'a'; auth.isSignedIn = true;
  auth.getToken.mockReset().mockImplementation(async () => `token-${auth.userId}`);
});
describe('what the server keeps about a learner', () => {
  const wait = { ok: true, json: async () => ({ cards: { 'v1:curated:a': { 2: 1, 3: 5, 4: 6, 5: 7 } } }) };

  it('asks once for the whole deck, and again only when told', async () => {
    const fetchMock = vi.fn().mockResolvedValue(wait);
    vi.stubGlobal('fetch', fetchMock);
    const { result, rerender } = renderHook(() => useNextDays(['v1:curated:a', 'b', 'c']), { wrapper: makeWrapper() });
    expect(result.current.nextDays).toBeUndefined();
    await waitFor(() => expect(result.current.nextDays).toEqual({ 'v1:curated:a': { 2: 1, 3: 5, 4: 6, 5: 7 } }));
    rerender();
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/flashcards\/next-days\?card_id=v1%3Acurated%3Aa&card_id=b&card_id=c$/);
    act(() => result.current.askAgain());
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  const said = (body: unknown) => ({ ok: true, json: async () => body });
  it.each([['refused', { ok: false }], ['from an older server', said({})], ['empty', said(null)], ['a list', said({ cards: [] })], ['half there', said({ cards: { a: { 2: 1, 4: 6 } } })], ['nonsense', said({ cards: { a: { 2: null, 3: 'bad', 4: 0, 5: -1 } } })]])('knows no times when the answer is %s', async (_name, answer) => {
    const fetchMock = vi.fn().mockResolvedValue(answer);
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useNextDays(['a']), { wrapper: makeWrapper() });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    await act(async () => undefined);
    expect(result.current.nextDays?.a).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it.each([['decks', useDeckProgress], ['quizzes', useLastQuizScores]] as const)('reads the %s of this learner only', async (field, useIt) => {
    const mine = { greetings: field === 'decks' ? { rated: 3, remembered: 2 } : { score: 5, total: 8 } };
    const fetchMock = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ [field]: mine }) }).mockResolvedValue({ ok: false });
    vi.stubGlobal('fetch', fetchMock);
    const { result, rerender } = renderHook(() => useIt(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current).toEqual(mine));
    auth.userId = 'b'; rerender();
    expect(result.current).toBeUndefined();
  });

  it('leaves out the deck or the quiz whose numbers make no sense, and keeps the others', async () => {
    const good = { rated: 3, remembered: 2, score: 5, total: 8 };
    const bad = { a: { ...good, remembered: null, score: undefined }, b: { ...good, remembered: 'bad', total: 0 }, c: { ...good, remembered: 4, score: 9 }, d: null, e: {}, f: { ...good, remembered: 1.5, score: -1 } };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ decks: { ...bad, good }, quizzes: { ...bad, good } }) }));
    const wrapper = makeWrapper();
    const decks = renderHook(() => useDeckProgress(), { wrapper });
    const quizzes = renderHook(() => useLastQuizScores(), { wrapper });
    await waitFor(() => expect(decks.result.current).toEqual({ good: { rated: 3, remembered: 2 } }));
    await waitFor(() => expect(quizzes.result.current).toEqual({ good: { score: 5, total: 8 } }));
  });

  it('knows nothing once a later answer fails, and knows again after the next good one', async () => {
    const mine = { 'curated:greetings': { rated: 14, remembered: 14 } };
    const good = { ok: true, json: async () => ({ decks: mine }) };
    const fetchMock = vi.fn().mockResolvedValueOnce(good).mockResolvedValueOnce({ ok: false }).mockResolvedValue(good);
    vi.stubGlobal('fetch', fetchMock);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(() => useDeckProgress(), { wrapper: makeWrapper(client) });
    await waitFor(() => expect(result.current).toEqual(mine));
    await act(() => client.invalidateQueries({ queryKey: ['deckProgress'] }));
    await waitFor(() => expect(result.current).toBeUndefined());
    await act(() => client.invalidateQueries({ queryKey: ['deckProgress'] }));
    await waitFor(() => expect(result.current).toEqual(mine));
  });

  it('tells the progress page that the decks could not be read, offline too, and reads them again when asked', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ ok: true, json: async () => ({ decks: {} }) }));
    onlineManager.setOnline(false);
    try {
      const { result } = renderHook(() => useDeckRecord(), { wrapper: makeWrapper() });
      await waitFor(() => expect(result.current).toMatchObject({ data: undefined, isError: true }));
      await act(async () => { await result.current.refetch(); });
      await waitFor(() => expect(result.current).toMatchObject({ data: {}, isError: false }));
    } finally { onlineManager.setOnline(true); }
  });

  it('tells it also when the request of an earlier page is still waiting for the connection', async () => {
    vi.stubGlobal('fetch', vi.fn());
    onlineManager.setOnline(false);
    try {
      const wrapper = makeWrapper();
      renderHook(() => useDeckProgress(), { wrapper });
      const { result } = renderHook(() => useDeckRecord(), { wrapper });
      await waitFor(() => expect(result.current).toMatchObject({ data: undefined, isError: true }));
    } finally { onlineManager.setOnline(true); }
  });

  it.each([{}, { decks: null }, { decks: [] }, null])('does not take %j for a learner who has no decks yet', async body => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => body });
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useDeckProgress(), { wrapper: makeWrapper() });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    await act(async () => undefined);
    expect(result.current).toBeUndefined();
    expect(readNextDays([0, 0, 1, 2, 3, 4])).toBeUndefined();
  });

  it('does not ask signed out, or for a deck without cards', () => {
    const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock);
    renderHook(() => useNextDays([]), { wrapper: makeWrapper() });
    auth.isSignedIn = false;
    renderHook(() => useNextDays(['a']), { wrapper: makeWrapper() });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
