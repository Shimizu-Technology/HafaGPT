import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLearnerAuth } from './useLearnerAuth';
import type { QualityRating } from './useSpacedRepetition';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

/** In how many days a card comes back, for each rating. The server works it out with the function that schedules the card. */
export type NextDays = Partial<Record<QualityRating, number>>;
/** How many cards of a deck were ever rated, and how many were remembered the last time. */
export interface DeckProgress { rated: number; remembered: number }
export interface QuizScore { score: number; total: number }

/** One request asks about no more cards than this. */
const MOST_CARDS = 60;

/** What the server keeps about a learner's study, to show beside what is there anyway. Without an answer the pages leave it out, so nothing waits and nothing is tried again. */
function useProgress<T>(queryKey: string[], path: string, field: string, options: { enabled?: boolean; staleTime: number; gcTime?: number }) {
  const { getToken, isSignedIn, userId } = useLearnerAuth();
  const queryClient = useQueryClient();
  const key = [queryKey[0], userId, ...queryKey.slice(1)];
  const { data } = useQuery({
    queryKey: key,
    queryFn: async (): Promise<Record<string, T>> => {
      const token = await getToken();
      const response = await fetch(`${API_URL}${path}`, { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error('Progress could not be read');
      return (await response.json())[field] ?? {};
    },
    retry: false,
    ...options,
    enabled: (options.enabled ?? true) && isSignedIn && !!userId,
  });
  return { data, askAgain: () => { void queryClient.resetQueries({ queryKey: key, exact: true }); } };
}

/** When each card of a deck would come back, for each rating. One request for the whole deck, and one more each time it starts again. */
export function useNextDays(cardIds: string[]) {
  const asked = cardIds.slice(0, MOST_CARDS);
  const { data, askAgain } = useProgress<NextDays>(['nextDays', ...asked], `/api/flashcards/next-days?${new URLSearchParams(asked.map(id => ['card_id', id]))}`, 'cards', {
    enabled: asked.length > 0,
    staleTime: Infinity,
    gcTime: 0, // Never from an earlier visit: the cards may have been rated since
  });
  return { nextDays: data, askAgain };
}

/** By deck id, such as `curated:greetings`. */
export const useDeckProgress = () => useProgress<DeckProgress>(['deckProgress'], '/api/flashcards/stats/decks', 'decks', { staleTime: 60_000 }).data;

/** The latest score of each quiz, by its id. */
export const useLastQuizScores = () => useProgress<QuizScore>(['lastQuizScores'], '/api/quiz/stats/last-scores', 'quizzes', { staleTime: 60_000 }).data;
