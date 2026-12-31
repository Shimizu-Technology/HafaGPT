import { queryOptions, useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@clerk/clerk-react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

// Types
export interface StatComparison {
  current: number;
  previous: number;
  change: number;
  change_percent: number | null;
}

export interface AdminStats {
  total_users: number;
  premium_users: number;
  free_users: number;
  whitelisted_users: number;
  active_today: number;
  total_conversations: number;
  total_messages: number;
  total_quiz_attempts: number;
  total_game_plays: number;
  // Weekly comparison data
  messages_this_week?: StatComparison | null;
  quizzes_this_week?: StatComparison | null;
  games_this_week?: StatComparison | null;
  new_users_this_week?: StatComparison | null;
  active_users_this_week?: StatComparison | null;
  // Engagement metrics
  avg_messages_per_user?: number | null;
  avg_quiz_score?: number | null;
  avg_games_per_user?: number | null;
  avg_quizzes_per_user?: number | null;
  users_with_messages?: number | null;
  users_with_games?: number | null;
  users_with_quizzes?: number | null;
  // Feature adoption
  chat_adoption_pct?: number | null;
  games_adoption_pct?: number | null;
  quizzes_adoption_pct?: number | null;
  learning_path_adoption_pct?: number | null;
  users_with_lessons?: number | null;
  // Top users
  top_users?: Array<{
    user_id: string;
    name: string;
    email: string | null;
    image_url: string | null;
    messages: number;
    quizzes: number;
    games: number;
    total_activity: number;
  }> | null;
  // Retention metrics
  dau?: number | null;
  wau?: number | null;
  mau?: number | null;
  dau_mau_ratio?: number | null;
  returning_users_pct?: number | null;
}

export interface AdminUser {
  user_id: string;
  email: string | null;
  first_name: string | null;
  last_name: string | null;
  image_url: string | null;
  /** Given or paid. Null when the plan can't be told. */
  is_premium: boolean | null;
  given_premium?: boolean;
  is_owner?: boolean;
  is_whitelisted: boolean;
  is_banned: boolean;
  /** False until our own records decide, and always for an owner. */
  can_change_ban?: boolean;
  role: string | null;
  plan_name: string | null;
  subscription_status: string | null;
  paid_until?: string | null;
  created_at: string | null;
  last_sign_in: string | null;
  last_activity: string | null;
  total_conversations: number;
  total_messages: number;
  total_quizzes: number;
  total_games: number;
  today_chat: number;
  today_games: number;
  today_quizzes: number;
  // Learning preferences
  skill_level: string | null;
  learning_goal: string | null;
  onboarding_completed: boolean;
}

export interface AdminUsersResponse {
  users: AdminUser[];
  total: number;
  page: number;
  per_page: number;
  total_pages: number;
}

/** Only what is sent changes. */
export interface MemberEdit {
  is_admin?: boolean;
  friends_family?: boolean;
  given_premium?: boolean;
  banned?: boolean;
}

export interface MemberChange {
  changed_at: string;
  changed_by: string;
  changed_by_name: string | null;
  member_id: string;
  member_name: string | null;
  field: string;
  new_value: boolean;
}

export interface UserUpdateResponse {
  success: boolean;
  user: AdminUser;
  message: string;
}

export interface ActivityItem {
  id: string;
  type: 'chat' | 'quiz' | 'game' | 'lesson';
  user_id: string;
  user_name: string;
  user_image: string | null;
  description: string;
  detail: string | null;
  timestamp: string;
}

class AdminError extends Error {
  constructor(message: string, readonly status?: number) { super(message); }
}

/** The server's own words when it says why, and ours when it doesn't. */
async function adminError(response: Response, fallback: string): Promise<AdminError> {
  const said = response.status < 500 || response.status === 503 ? await response.json().catch(() => null) : null;
  return new AdminError(typeof said?.error === 'string' ? said.error : fallback, response.status);
}

const UNCONFIRMED = 'We couldn’t confirm whether this was saved. Reload this person to check.';
const LONGEST_WAIT_MS = 30_000;

/**
 * Asks now or not at all: it ends when the connection goes or no answer comes, and what was not sent by then never is.
 * Needs `networkMode: 'always'`, or React Query holds it back and sends it once the connection returns.
 */
async function askNow<T>(getToken: () => Promise<string | null>, path: string, lost: string, refused: string, init: RequestInit = {}): Promise<T> {
  const ended = new AbortController();
  const end = () => ended.abort();
  const timer = window.setTimeout(end, LONGEST_WAIT_MS);
  window.addEventListener('offline', end);
  const ask = async (): Promise<T> => {
    const token = await getToken();
    if (ended.signal.aborted) throw new Error(lost);
    const response = await fetch(`${API_URL}${path}`, { ...init, signal: ended.signal,
      headers: { 'Authorization': `Bearer ${token}`, ...(init.body ? { 'Content-Type': 'application/json' } : {}) } });
    if (!response.ok) throw await adminError(response, refused);
    return response.json();
  };
  try {
    if (navigator.onLine === false) end();
    return await Promise.race([
      new Promise<never>((_, reject) => {
        if (ended.signal.aborted) reject(new Error(lost));
        else ended.signal.addEventListener('abort', () => reject(new Error(lost)));
      }),
      ended.signal.aborted ? new Promise<never>(() => {}) : ask(),
    ]);
  } catch (error) {
    throw error instanceof AdminError ? error : new Error(lost);
  } finally {
    window.clearTimeout(timer);
    window.removeEventListener('offline', end);
  }
}

// Hooks
export function useAdminActivity(limit: number = 15) {
  const { getToken } = useAuth();
  
  return useQuery<{ activities: ActivityItem[] }>({
    queryKey: ['admin', 'activity', limit],
    queryFn: async () => {
      const token = await getToken();
      const response = await fetch(`${API_URL}/api/admin/activity?limit=${limit}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      
      if (!response.ok) {
        throw await adminError(response, 'Failed to fetch activity');
      }
      
      return response.json();
    },
    refetchInterval: 30000, // Refresh every 30 seconds
  });
}

export function useAdminStats() {
  const { getToken } = useAuth();
  
  return useQuery<AdminStats>({
    queryKey: ['admin', 'stats'],
    queryFn: async () => {
      const token = await getToken();
      const response = await fetch(`${API_URL}/api/admin/stats`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      
      if (!response.ok) {
        throw await adminError(response, 'Failed to fetch admin stats');
      }
      
      return response.json();
    },
    staleTime: 1000 * 60, // 1 minute
  });
}

export function useAdminUsers(page: number = 1, perPage: number = 20, search?: string) {
  const { getToken } = useAuth();
  
  return useQuery<AdminUsersResponse>({
    queryKey: ['admin', 'users', page, perPage, search],
    queryFn: async () => {
      const token = await getToken();
      const params = new URLSearchParams({
        page: page.toString(),
        per_page: perPage.toString(),
      });
      if (search) {
        params.append('search', search);
      }
      
      const response = await fetch(`${API_URL}/api/admin/users?${params}`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });
      
      if (!response.ok) {
        throw await adminError(response, 'Failed to fetch users');
      }
      
      return response.json();
    },
    staleTime: 1000 * 30, // 30 seconds
  });
}

type GetToken = () => Promise<string | null>;

/** Null once the account is gone. */
const personQuery = (getToken: GetToken, userId: string) => queryOptions<AdminUser | null>({
  queryKey: ['admin', 'user', userId],
  queryFn: () => askNow<AdminUser>(getToken, `/api/admin/users/${encodeURIComponent(userId)}`, 'Check your connection and try again.', 'Failed to fetch user')
    .catch(error => { if (error instanceof AdminError && error.status === 404) return null; throw error; }),
  networkMode: 'always',
  refetchOnReconnect: true,
});

export function useAdminUser(userId: string) {
  const { getToken } = useAuth();
  return useQuery({ ...personQuery(getToken, userId), enabled: !!userId });
}

/** Whether this person has what was asked for. */
const has = (user: AdminUser, asked: MemberEdit): boolean => Object.entries({
  is_admin: user.role === 'admin', friends_family: !!user.is_whitelisted, given_premium: !!user.given_premium, banned: !!user.is_banned,
}).every(([field, now]) => (asked[field as keyof MemberEdit] ?? now) === now);

/** Gives, takes away or stops something. Whatever the answer, the page then shows what is saved, or doesn't say it does. */
export function useEditMember() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();

  return useMutation<void, Error, { userId: string; changes: MemberEdit }>({
    networkMode: 'always',
    mutationFn: async ({ userId, changes }) => {
      const person = personQuery(getToken, userId);
      let saved: UserUpdateResponse;
      try {
        saved = await askNow<UserUpdateResponse>(getToken, `/api/admin/members/${encodeURIComponent(userId)}`, UNCONFIRMED, UNCONFIRMED, { method: 'PATCH', body: JSON.stringify(changes) });
      } catch (error) {
        let said = (error as Error).message;
        // A read that began before the change could show what was there before it.
        await queryClient.cancelQueries({ queryKey: person.queryKey });
        if ((error as AdminError).status === 404) queryClient.setQueryData(person.queryKey, null);
        else if (await queryClient.fetchQuery({ ...person, staleTime: 0, retry: false }).then(() => true, () => false)) {
          // The page has just read this person again, so it doesn't ask for that.
          said = said.replace(/ Reload this person to (check|see it)\.$/, '');
          if (/confirm whether/.test(said)) said += ' This page shows what is saved now.';
        }
        throw new Error(said);
      }
      await queryClient.cancelQueries({ queryKey: person.queryKey });
      queryClient.setQueryData(person.queryKey, saved.user);
      if (!has(saved.user, changes)) throw new Error('That wasn’t saved as asked. This page shows what is saved now.');
    },
    onSettled: () => {
      for (const queryKey of [['admin', 'stats'], ['admin', 'users'], ['admin', 'changes'], ['me']]) void queryClient.invalidateQueries({ queryKey });
    },
  });
}

export function useMemberChanges() {
  const { getToken } = useAuth();

  return useQuery<MemberChange[], Error>({
    queryKey: ['admin', 'changes'],
    queryFn: async () => {
      const token = await getToken();
      const response = await fetch(`${API_URL}/api/admin/member-changes`, { headers: { 'Authorization': `Bearer ${token}` } });
      if (!response.ok) throw await adminError(response, 'The changes can’t be read right now. Please try again.');
      return response.json();
    },
    staleTime: 0,
  });
}

export function useResetOnboarding() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();

  return useMutation<{ success: boolean; message: string }, Error, string>({
    networkMode: 'always',
    mutationFn: userId => askNow(getToken, `/api/admin/users/${userId}/reset-onboarding`, UNCONFIRMED, 'Failed to reset onboarding', { method: 'POST' }),
    onSettled: (_data, _error, userId) => { void queryClient.invalidateQueries({ queryKey: ['admin', 'user', userId] }); },
  });
}

export function useUpdateUserPreferences() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();

  return useMutation<{ success: boolean; preferences: Record<string, unknown> }, Error, { userId: string; data: { skill_level?: string; learning_goal?: string; onboarding_completed?: boolean } }>({
    networkMode: 'always',
    mutationFn: ({ userId, data }) => askNow(getToken, `/api/admin/users/${userId}/preferences`, UNCONFIRMED, 'Failed to update preferences', { method: 'PATCH', body: JSON.stringify(data) }),
    onSettled: (_data, _error, { userId }) => { void queryClient.invalidateQueries({ queryKey: ['admin', 'user', userId] }); },
  });
}

// --- Analytics Types ---

export interface DailyUsagePoint {
  date: string;
  chat_count: number;
  game_count: number;
  quiz_count: number;
  active_users: number;
}

export interface UsageTrendsResponse {
  period: string;
  /** Last Guam day in the window (YYYY-MM-DD). */
  window_end?: string;
  data: DailyUsagePoint[];
  totals: {
    chat: number;
    games: number;
    quizzes: number;
  };
}

export interface UserGrowthPoint {
  date: string;
  total_users: number;
  new_users: number;
  premium_users: number;
}

export interface UserGrowthResponse {
  period: string;
  /** Last Guam day in the window (YYYY-MM-DD). */
  window_end?: string;
  data: UserGrowthPoint[];
}

export interface FeatureUsageResponse {
  chat_total: number;
  games_total: number;
  quizzes_total: number;
  conversations_total: number;
  game_breakdown: Record<string, number>;
  quiz_breakdown: Record<string, number>;
}

// --- Analytics Hooks ---

export function useUsageTrends(period: '7d' | '30d' | '90d' = '30d') {
  const { getToken } = useAuth();
  
  return useQuery<UsageTrendsResponse>({
    queryKey: ['admin', 'analytics', 'usage', period],
    queryFn: async () => {
      const token = await getToken();
      const response = await fetch(`${API_URL}/api/admin/analytics/usage?period=${period}`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (!response.ok) throw new Error('Failed to fetch usage trends');
      return response.json();
    },
    staleTime: 1000 * 60 * 5, // 5 minutes
  });
}

export function useUserGrowth(period: '7d' | '30d' | '90d' = '30d') {
  const { getToken } = useAuth();
  
  return useQuery<UserGrowthResponse>({
    queryKey: ['admin', 'analytics', 'growth', period],
    queryFn: async () => {
      const token = await getToken();
      const response = await fetch(`${API_URL}/api/admin/analytics/growth?period=${period}`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (!response.ok) throw new Error('Failed to fetch user growth');
      return response.json();
    },
    staleTime: 1000 * 60 * 5,
  });
}

export function useFeatureUsage() {
  const { getToken } = useAuth();
  
  return useQuery<FeatureUsageResponse>({
    queryKey: ['admin', 'analytics', 'features'],
    queryFn: async () => {
      const token = await getToken();
      const response = await fetch(`${API_URL}/api/admin/analytics/features`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (!response.ok) throw new Error('Failed to fetch feature usage');
      return response.json();
    },
    staleTime: 1000 * 60 * 5,
  });
}

// Advanced Analytics Types
export interface QuizPassRate {
  category: string;
  attempts: number;
  avg_score: number;
  pass_rate: number;
}

export interface LearningPathProgress {
  topic_id: string;
  topic_name: string;
  started: number;
  completed: number;
  completion_rate: number;
}

export interface UserFunnel {
  total_users: number;
  chatted: number;
  played_game: number;
  took_quiz: number;
  returned: number;
}

export interface AdvancedAnalyticsResponse {
  quiz_pass_rates: QuizPassRate[];
  learning_path_progress: LearningPathProgress[];
  peak_hours: number[][];  // 7x24 grid
  peak_hours_max: number;
  user_funnel: UserFunnel;
}

export function useAdvancedAnalytics(period: string = '30d') {
  const { getToken } = useAuth();
  
  return useQuery<AdvancedAnalyticsResponse>({
    queryKey: ['admin', 'analytics', 'advanced', period],
    queryFn: async () => {
      const token = await getToken();
      const response = await fetch(`${API_URL}/api/admin/analytics/advanced?period=${period}`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (!response.ok) throw new Error('Failed to fetch advanced analytics');
      return response.json();
    },
    staleTime: 1000 * 60 * 5,
  });
}

// Site Settings Types
export interface SiteSetting {
  value: string;
  description: string | null;
  updated_at: string | null;
  updated_by: string | null;
}

export interface SiteSettings {
  [key: string]: SiteSetting;
}

export interface SiteSettingsResponse {
  settings: SiteSettings;
}

// Site Settings Hooks
export function useAdminSettings() {
  const { getToken } = useAuth();
  
  return useQuery<SiteSettingsResponse>({
    queryKey: ['admin', 'settings'],
    queryFn: async () => {
      const token = await getToken();
      const response = await fetch(`${API_URL}/api/admin/settings`, {
        headers: { 'Authorization': `Bearer ${token}` },
      });
      if (!response.ok) {
        throw await adminError(response, 'Failed to fetch settings');
      }
      return response.json();
    },
    staleTime: 1000 * 60, // 1 minute
  });
}

export function useUpdateAdminSettings() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    networkMode: 'always',
    mutationFn: (updates: Record<string, string>) => askNow(getToken, '/api/admin/settings', 'We couldn’t confirm whether this was saved. Reload this page to check.', 'Failed to update settings', { method: 'PATCH', body: JSON.stringify(updates) }),
    onSuccess: () => {
      // Invalidate settings and promo status queries
      queryClient.invalidateQueries({ queryKey: ['admin', 'settings'] });
      queryClient.invalidateQueries({ queryKey: ['promo-status'] });
    },
  });
}
