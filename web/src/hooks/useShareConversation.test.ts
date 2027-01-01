import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useShareConversation } from './useShareConversation';

vi.mock('@clerk/clerk-react', () => ({ useAuth: () => ({ getToken: async () => 'token' }) }));
afterEach(() => vi.unstubAllGlobals());

const answer = (status: number, detail?: string) => ({ ok: status < 400, status, json: async () => ({ detail }) });

it.each([
  ['the server removed it', answer(200), true],
  ['it was already gone', answer(404, "Share not found or you don't own it"), true],
  ['something else was not found', answer(404, 'Not Found'), false],
  ['the server failed', answer(500, 'boom'), false],
])('counts sharing as stopped only when the link is gone: %s', async (_case, response, expected) => {
  const fetch = vi.fn().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetch);
  const { result } = renderHook(() => useShareConversation());
  let stopped: boolean | undefined;
  await act(async () => { stopped = await result.current.revokeShare('conv-b'); });
  expect(stopped).toBe(expected);
  expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/api\/conversations\/conv-b\/share$/), expect.objectContaining({ method: 'DELETE' }));
});

it('does not count a lost connection as stopped', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
  const { result } = renderHook(() => useShareConversation());
  let stopped: boolean | undefined;
  await act(async () => { stopped = await result.current.revokeShare('conv-b'); });
  expect(stopped).toBe(false);
});
