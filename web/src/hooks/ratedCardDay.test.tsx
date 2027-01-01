import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useReviewCard } from './useFlashcardsQuery';
import { useRecordReview } from './useSpacedRepetition';

vi.mock('@clerk/clerk-react', () => ({ useAuth: () => ({ userId: 'a', isSignedIn: true, getToken: async () => 'token' }) }));

type Rate = () => () => Promise<unknown>;
const useOneOfOurs: Rate = () => { const rating = useRecordReview(); return () => rating.mutateAsync({ cardId: 'card', deckId: 'curated:greetings', quality: 4, ratingId: 'one' }); };
const useASavedOne: Rate = () => { const rating = useReviewCard('deck'); return () => rating.mutateAsync({ user_id: 'a', flashcard_id: 'card', confidence: 2, rating_id: 'one' }); };

it.each([['one of our cards', useOneOfOurs], ['a saved card', useASavedOne]] as const)('asks for the days in a row again once %s is rated, and not when it failed', async (_name, useRate) => {
  const client = new QueryClient();
  const days = [['homepageData', 'a'], ['streak', 'a']];
  for (const key of days) client.setQueryData(key, { current_streak: 0 });
  const stale = () => days.map(key => client.getQueryState(key)?.isInvalidated);
  const fetchMock = vi.fn().mockResolvedValueOnce({ ok: false }).mockResolvedValue({ ok: true, json: async () => ({}) });
  vi.stubGlobal('fetch', fetchMock);
  const { result } = renderHook(useRate, { wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
  await act(async () => { await expect(result.current()).rejects.toThrow(); });
  expect(stale()).toEqual([false, false]);
  await act(async () => { await result.current(); });
  expect(stale()).toEqual([true, true]);
});
