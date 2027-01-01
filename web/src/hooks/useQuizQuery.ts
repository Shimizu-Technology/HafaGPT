import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useLearnerAuth } from './useLearnerAuth';
import { failsWhenOffline } from '../lib/readState';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

// Types
export interface QuizAnswer {
  id: string;
  question_id: string;
  question_text: string;
  question_type: string;
  user_answer: string;
  correct_answer: string;
  is_correct: boolean;
  /** Close, so not scored. Quizzes saved before this was noted don't say. */
  is_close?: boolean | null;
  explanation: string | null;
  concept_id: string | null;
}

export interface QuizResult {
  id: string;
  category_id: string;
  category_title: string | null;
  score: number;
  total: number;
  percentage: number;
  time_spent_seconds: number | null;
  created_at: string;
  learning_topic_id: string | null;
  learning_source: 'lesson' | 'today' | 'topic' | null;
  assessment_id: string | null;
}

export interface QuizResultDetail extends QuizResult {
  answers: QuizAnswer[];
}

export interface QuizStats {
  total_quizzes: number;
  average_score: number;
  best_category: string | null;
  best_category_title: string | null;
  best_category_percentage: number | null;
  recent_results: QuizResult[];
}

export interface QuizAnswerInput {
  question_id: string;
  question_text: string;
  question_type: string;
  user_answer: string;
  correct_answer: string;
  is_correct: boolean;
  /** Close answers are kept to look back at. They are not in the score or the total. */
  is_close?: true;
  explanation?: string;
  concept_id?: string;
}

export interface SaveQuizResultParams {
  category_id: string;
  category_title: string;
  score: number;
  total: number;
  time_spent_seconds?: number;
  answers?: QuizAnswerInput[];
  client_attempt_id?: string;
  learning_context?: {
    topic_id: string;
    source: 'lesson' | 'today' | 'topic';
    assessment_id?: string;
  };
}

export interface QuizHistoryPagination {
  page: number;
  per_page: number;
  total_count: number;
  total_pages: number;
  has_next: boolean;
  has_prev: boolean;
}

export interface QuizHistoryResponse {
  results: QuizResult[];
  pagination: QuizHistoryPagination;
}

// Hook to get quiz stats
export function useQuizStats() {
  const { getToken, isSignedIn, userId } = useLearnerAuth();

  return useQuery({
    queryKey: ['quizStats', userId],
    queryFn: async (): Promise<QuizStats> => {
      const token = await getToken();
      
      const response = await fetch(`${API_URL}/api/quiz/stats`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch quiz stats');
      }

      return response.json();
    },
    enabled: !!isSignedIn,
    ...failsWhenOffline,
    staleTime: 1000 * 60 * 5, // 5 minutes
  });
}

// Hook to get quiz result detail with answers
export function useQuizResultDetail(resultId: string | undefined) {
  const { getToken, isSignedIn, userId } = useLearnerAuth();

  return useQuery({
    queryKey: ['quizResult', userId, resultId],
    queryFn: async (): Promise<QuizResultDetail> => {
      const token = await getToken();
      
      const response = await fetch(`${API_URL}/api/quiz/results/${resultId}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch quiz result');
      }

      return response.json();
    },
    enabled: !!isSignedIn && !!resultId,
    ...failsWhenOffline,
  });
}

// Hook to save quiz result
export function useSaveQuizResult() {
  const { getToken } = useLearnerAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (params: SaveQuizResultParams): Promise<QuizResult> => {
      const token = await getToken();
      
      const send = (result: SaveQuizResultParams) => fetch(`${API_URL}/api/quiz/results`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(result),
      });
      let response = await send(params);
      // A server from before close answers were kept refuses the whole result. Then it gets only the scored ones, as before.
      if (response.status === 422 && params.answers?.some(answer => answer.is_close)) {
        response = await send({ ...params, answers: params.answers.filter(answer => !answer.is_close) });
      }

      if (!response.ok) {
        throw new Error('Failed to save quiz result');
      }

      return response.json();
    },
    onSuccess: () => {
      // Invalidate quiz stats and history to trigger refetch
      queryClient.invalidateQueries({ queryKey: ['quizStats'] });
      queryClient.invalidateQueries({ queryKey: ['quizHistory'] });
      queryClient.invalidateQueries({ queryKey: ['lastQuizScores'] });
      queryClient.invalidateQueries({ queryKey: ['homepageData'] });
      queryClient.invalidateQueries({ queryKey: ['streak'] });
      queryClient.invalidateQueries({ queryKey: ['activity-results'] });
    },
  });
}

// Hook to get paginated quiz history
export function useQuizHistory(page: number = 1, perPage: number = 20) {
  const { getToken, isSignedIn, userId } = useLearnerAuth();

  return useQuery({
    queryKey: ['quizHistory', userId, page, perPage],
    queryFn: async (): Promise<QuizHistoryResponse> => {
      const token = await getToken();
      
      const response = await fetch(
        `${API_URL}/api/quiz/history?page=${page}&per_page=${perPage}`,
        {
          headers: {
            'Authorization': `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) {
        throw new Error('Failed to fetch quiz history');
      }

      return response.json();
    },
    enabled: !!isSignedIn,
    ...failsWhenOffline,
    staleTime: 1000 * 60 * 5, // 5 minutes
  });
}

// Types for weak areas
export interface WeakArea {
  category_id: string;
  category_title: string;
  avg_score: number;
  attempt_count: number;
  last_attempt: string;
  priority: 'high' | 'medium';
}

export interface WeakAreasResponse {
  weak_areas: WeakArea[];
  has_weak_areas: boolean;
  recommendation: WeakArea | null;
}

// Hook to get weak areas (categories where user struggles)
export function useWeakAreas() {
  const { getToken, isSignedIn, userId } = useLearnerAuth();

  return useQuery({
    queryKey: ['weakAreas', userId],
    queryFn: async (): Promise<WeakAreasResponse> => {
      const token = await getToken();
      
      const response = await fetch(`${API_URL}/api/quiz/weak-areas`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch weak areas');
      }

      return response.json();
    },
    enabled: !!isSignedIn,
    staleTime: 1000 * 60 * 10, // 10 minutes
  });
}
