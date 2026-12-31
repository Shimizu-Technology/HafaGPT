import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLearnerAuth } from './useLearnerAuth';
import { failsWhenOffline } from '../lib/readState';
import { isFields, readDeckProgress, readEach, readNextDays, readQuizScore } from '../lib/studyAnswers';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

/** One request asks about no more cards than this. */
const MOST_CARDS = 60;

/** What the server keeps about a learner's study, to show beside what is there anyway. Without an answer the pages leave it out, so nothing waits and nothing is tried again. */
function useProgress<T>(queryKey: string[], path: string, field: string, read: (one: unknown) => T | undefined, options: { enabled?: boolean; staleTime: number; gcTime?: number; networkMode?: 'always'; refetchOnReconnect?: boolean }) {
  const { getToken, isSignedIn, userId } = useLearnerAuth();
  const queryClient = useQueryClient();
  const key = [queryKey[0], userId, ...queryKey.slice(1)];
  const { data, isError, isPaused, isFetching, refetch } = useQuery({
    queryKey: key,
    queryFn: async (): Promise<Record<string, T>> => {
      const token = await getToken();
      const response = await fetch(`${API_URL}${path}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error('Progress could not be read');
      const answer = (await response.json())?.[field];
      if (!isFields(answer)) throw new Error('Progress could not be read');
      return readEach(answer, read);
    },
    retry: false,
    ...options,
    enabled: (options.enabled ?? true) && isSignedIn && !!userId,
  });
  // An answer from before a failed one may be old by now, so nothing is known.
  return { data: isError ? undefined : data, isError: isError || (isPaused && !data), isFetching, refetch, askAgain: () => { void queryClient.resetQueries({ queryKey: key, exact: true }); } };
}

/** When each card of a deck would come back, for each rating. One request for the whole deck, and one more each time it starts again. */
export function useNextDays(cardIds: string[]) {
  const asked = cardIds.slice(0, MOST_CARDS);
  const { data, askAgain } = useProgress(['nextDays', ...asked], `/api/flashcards/next-days?${new URLSearchParams(asked.map(id => ['card_id', id]))}`, 'cards', readNextDays, {
    enabled: asked.length > 0,
    staleTime: Infinity,
    gcTime: 0, // Never from an earlier visit: the cards may have been rated since
  });
  return { nextDays: data, askAgain };
}

const useDecks = (options = {}) => useProgress(['deckProgress'], '/api/flashcards/stats/decks', 'decks', readDeckProgress, { staleTime: 60_000, ...options });

/** By deck id, such as `curated:greetings`. */
export const useDeckProgress = () => useDecks().data;

/** The same for a page that must say when it couldn't be read, also offline. */
export const useDeckRecord = () => useDecks(failsWhenOffline);

/** The latest score of each quiz, by its id. */
export const useLastQuizScores = () => useProgress(['lastQuizScores'], '/api/quiz/stats/last-scores', 'quizzes', readQuizScore, { staleTime: 60_000 }).data;
