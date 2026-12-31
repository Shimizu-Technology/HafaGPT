import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { useStreak } from './useStreak';

const auth = vi.hoisted(() => ({ userId: 'user_a', isSignedIn: true, getToken: async () => auth.userId }));
vi.mock('@clerk/clerk-react', () => ({ useAuth: () => ({ ...auth }) }));
afterEach(() => vi.unstubAllGlobals());

it('never shows one member another member’s streak, even when theirs fails to load', async () => {
  vi.stubGlobal('fetch', vi.fn(async (_url: string, { headers }: { headers: { Authorization: string } }) => (
    headers.Authorization === 'Bearer user_a' ? Response.json({ current_streak: 12 }) : Response.json({}, { status: 503 })
  )));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = renderHook(() => useStreak(), { wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider> });
  await waitFor(() => expect(view.result.current.streak?.current_streak).toBe(12));

  auth.userId = 'user_b';
  view.rerender();
  expect(view.result.current.streak).toBeUndefined();
  await waitFor(() => expect(view.result.current.error).toBeTruthy());
  expect(view.result.current.streak).toBeUndefined();

  auth.userId = 'user_a';
  view.rerender();
  expect(view.result.current.streak?.current_streak).toBe(12);
});
