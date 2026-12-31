import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useDeckProgress, useLastQuizScores, useNextDays } from './useStudyProgress';
const auth = vi.hoisted(() => ({ userId: 'a' as string | null, isSignedIn: true, getToken: vi.fn<() => Promise<string | null>>() }));
vi.mock('@clerk/clerk-react', () => ({ useAuth: () => auth }));
function makeWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
beforeEach(() => {
  auth.userId = 'a'; auth.isSignedIn = true;
  auth.getToken.mockReset().mockImplementation(async () => `token-${auth.userId}`);
});
describe('what the server keeps about a learner', () => {
  const wait = { ok: true, json: async () => ({ cards: { 'v1:curated:a': { 2: 1, 4: 6 } } }) };

  it('asks once for the whole deck, and again only when told', async () => {
    const fetchMock = vi.fn().mockResolvedValue(wait);
    vi.stubGlobal('fetch', fetchMock);
    const { result, rerender } = renderHook(() => useNextDays(['v1:curated:a', 'b', 'c']), { wrapper: makeWrapper() });
    expect(result.current.nextDays).toBeUndefined();
    await waitFor(() => expect(result.current.nextDays).toEqual({ 'v1:curated:a': { 2: 1, 4: 6 } }));
    rerender();
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/flashcards\/next-days\?card_id=v1%3Acurated%3Aa&card_id=b&card_id=c$/);
    act(() => result.current.askAgain());
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  });

  it.each([['refused', { ok: false }], ['from an older server', { ok: true, json: async () => ({}) }]])('knows no times when the answer is %s', async (_name, answer) => {
    const fetchMock = vi.fn().mockResolvedValue(answer);
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useNextDays(['a']), { wrapper: makeWrapper() });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    await act(async () => undefined);
    expect(result.current.nextDays?.a).toBeUndefined();
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it.each([['decks', useDeckProgress], ['quizzes', useLastQuizScores]] as const)('reads the %s of this learner only', async (field, useIt) => {
    const mine = { greetings: { rated: 3, remembered: 2, score: 5, total: 8 } };
    const fetchMock = vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ [field]: mine }) }).mockResolvedValue({ ok: false });
    vi.stubGlobal('fetch', fetchMock);
    const { result, rerender } = renderHook(() => useIt(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current).toEqual(mine));
    auth.userId = 'b'; rerender();
    expect(result.current).toBeUndefined();
  });

  it('does not ask signed out, or for a deck without cards', () => {
    const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock);
    renderHook(() => useNextDays([]), { wrapper: makeWrapper() });
    auth.isSignedIn = false;
    renderHook(() => useNextDays(['a']), { wrapper: makeWrapper() });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
