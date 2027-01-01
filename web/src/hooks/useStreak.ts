import { useQuery, type QueryClient } from '@tanstack/react-query';
import { useAuth } from '@clerk/clerk-react';
import { failsWhenOffline } from '../lib/readState';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

export interface StreakData {
  current_streak: number;
  longest_streak: number;
  is_today_active: boolean;
  today_activities: {
    chat: number;
    games: number;
    quizzes: number;
  };
  last_activity_date: string | null;
  /** Today takes something finished and saved. Before one fixed day, starting a game or a lesson was enough. */
  saved_work_counts?: boolean;
}

/** Something that may count for today is done: My day and Progress ask again when they are next on the screen. */
export function refreshDay(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: ['homepageData'] });
  void queryClient.invalidateQueries({ queryKey: ['streak'] });
}

export function useStreak() {
  const { getToken, isSignedIn, userId } = useAuth();

  const { data, isLoading, isFetching, error, refetch } = useQuery<StreakData>({
    queryKey: ['streak', userId], // One member's streak never stands in for another's
    queryFn: async () => {
      const token = await getToken();
      const response = await fetch(`${API_URL}/api/streaks/me`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch streak');
      }

      return response.json();
    },
    enabled: Boolean(isSignedIn && userId),
    ...failsWhenOffline,
    staleTime: 1000 * 60 * 5, // 5 minutes - streak doesn't change that often
    refetchOnWindowFocus: true,
  });

  return {
    streak: data,
    isLoading,
    isFetching,
    error,
    refetch,
  };
}

export default useStreak;
