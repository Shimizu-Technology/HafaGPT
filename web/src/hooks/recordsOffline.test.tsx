import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useGameResultRecord } from './useActivityResults';
import { useGameHistory, useGameStats } from './useGamesQuery';
import { useQuizHistory, useQuizStats } from './useQuizQuery';
import { useStreak } from './useStreak';

vi.mock('@clerk/clerk-react', () => ({ useAuth: () => ({ isSignedIn: true, userId: 'learner', sessionId: 'session', getToken: async () => 'token' }) }));
beforeEach(() => { onlineManager.setOnline(false); vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline'))); });
afterEach(() => { onlineManager.setOnline(true); vi.unstubAllGlobals(); });

// A request that only waits has no data, no error and isn't loading, which a page would show as "nothing yet".
it.each([
  ['quiz stats', () => useQuizStats()], ['quiz history', () => useQuizHistory(1, 20)], ['game stats', () => useGameStats()], ['game history', () => useGameHistory(1, 20)],
  ['a game result', () => useGameResultRecord('result-1')], ['the days in a row', () => useStreak()],
] as const)('says that %s could not be read when it is opened offline', async (_name, useIt) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } });
  const { result } = renderHook<{ error: unknown }, unknown>(useIt, { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
  await waitFor(() => expect(result.current.error).toBeTruthy());
});
