import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { useReviewCard } from './useFlashcardsQuery';
import { useSaveGameResult } from './useGamesQuery';
import { useUpdateProgress } from './useLearningPath';
import { useSaveQuizResult } from './useQuizQuery';
import { useRecordReview } from './useSpacedRepetition';

vi.mock('@clerk/clerk-react', () => ({ useAuth: () => ({ userId: 'a', isSignedIn: true, getToken: async () => 'token' }) }));

type Save = () => () => Promise<unknown>;
const useOneOfOurs: Save = () => { const rating = useRecordReview(); return () => rating.mutateAsync({ cardId: 'card', deckId: 'curated:greetings', quality: 4, ratingId: 'one' }); };
const useASavedOne: Save = () => { const rating = useReviewCard('deck'); return () => rating.mutateAsync({ user_id: 'a', flashcard_id: 'card', confidence: 2, rating_id: 'one' }); };
const useAGame: Save = () => { const save = useSaveGameResult(); return () => save.mutateAsync({ game_type: 'sound_match', category_id: 'animals', score: 10 }); };
const useAQuiz: Save = () => { const save = useSaveQuizResult(); return () => save.mutateAsync({ category_id: 'greetings', category_title: 'Greetings', score: 4, total: 5, answers: [] }); };
const useALesson: Save = () => { const save = useUpdateProgress(); return () => save.mutateAsync({ topicId: 'greetings', action: 'quiz_completed', quizScore: 80 }); };

it.each([['one of our cards', useOneOfOurs], ['a saved card', useASavedOne], ['a game', useAGame], ['a quiz', useAQuiz], ['a lesson', useALesson]] as const)('asks for the days in a row again once %s is saved, and not when it failed', async (_name, useSave) => {
  const client = new QueryClient();
  const days = [['homepageData', 'a'], ['streak', 'a']];
  for (const key of days) client.setQueryData(key, { current_streak: 0 });
  const stale = () => days.map(key => client.getQueryState(key)?.isInvalidated);
  const fetchMock = vi.fn().mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}), text: async () => '' }).mockResolvedValue({ ok: true, json: async () => ({}) });
  vi.stubGlobal('fetch', fetchMock);
  const { result } = renderHook(useSave, { wrapper: ({ children }) => <QueryClientProvider client={client}><MemoryRouter>{children}</MemoryRouter></QueryClientProvider> });
  await act(async () => { await expect(result.current()).rejects.toThrow(); });
  expect(stale()).toEqual([false, false]);
  await act(async () => { await result.current(); });
  expect(stale()).toEqual([true, true]);
});
