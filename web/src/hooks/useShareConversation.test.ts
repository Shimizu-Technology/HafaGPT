import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { STOP_LIMIT_MS, useShareConversation } from './useShareConversation';

const clerk = vi.hoisted(() => ({ session: null as null | { getToken: () => Promise<string | null> } }));
vi.mock('@clerk/clerk-react', () => ({
  useSession: () => ({ session: clerk.session }),
  // Like the real one: whoever is signed in at the moment it is asked.
  useAuth: () => ({ getToken: async () => clerk.session?.getToken() ?? null }),
}));
beforeEach(() => { clerk.session = { getToken: async () => 'token-a' }; });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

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

// The server, with the chat's owner: another account's "stop" gets the same answer as a link that is gone.
function server(owner: string) {
  const held = { link: 'share-1' as string | null, made: 1 };
  const fetch = vi.fn(async (_url: string, init: RequestInit) => {
    const mine = (init.headers as Record<string, string>).Authorization === `Bearer ${owner}`;
    if (init.method === 'DELETE') {
      if (!mine || !held.link) return answer(404, "Share not found or you don't own it");
      held.link = null;
      return answer(200);
    }
    if (!mine) return answer(403, "You don't own this conversation");
    held.link ??= `share-${held.made += 1}`;
    return { ok: true, status: 200, json: async () => ({ share_id: held.link }) };
  });
  vi.stubGlobal('fetch', fetch);
  return { held, fetch };
}

it('never counts a link as stopped when another account signed in since the window was opened', async () => {
  const { held, fetch } = server('token-a');
  const first = clerk.session!;
  const { result, rerender } = renderHook(() => useShareConversation());
  clerk.session = { getToken: async () => 'token-b' };
  rerender();
  // The first sign-in is over, so Clerk has no token for it.
  first.getToken = async () => null;
  let stopped: boolean | undefined;
  await act(async () => { stopped = await result.current.revokeShare('conv-a'); });
  expect(stopped).toBe(false);
  expect(held.link).toBe('share-1');
  expect(fetch).not.toHaveBeenCalled();
});

it('stops the link for the account that opened the window while its sign-in still works', async () => {
  const { held } = server('token-a');
  const { result, rerender } = renderHook(() => useShareConversation());
  clerk.session = { getToken: async () => 'token-b' };
  rerender();
  let stopped: boolean | undefined;
  await act(async () => { stopped = await result.current.revokeShare('conv-a'); });
  expect(stopped).toBe(true);
  expect(held.link).toBeNull();
});

it('makes a new link only after a stop for the same chat has its answer', async () => {
  const { held, fetch } = server('token-a');
  let release!: () => void;
  const inner = fetch.getMockImplementation()!;
  fetch.mockImplementation(async (url, init) => {
    if (init.method === 'DELETE') await new Promise<void>(resolve => { release = resolve; });
    return inner(url, init);
  });
  const before = renderHook(() => useShareConversation());
  const after = renderHook(() => useShareConversation());
  let stop!: Promise<boolean>; let make!: ReturnType<typeof after.result.current.createShare>;
  await act(async () => { stop = before.result.current.revokeShare('conv-a'); });
  before.unmount();
  await act(async () => { make = after.result.current.createShare('conv-a'); });
  expect(fetch).toHaveBeenCalledOnce();
  await act(async () => { release(); await stop; await make; });
  expect((await make)?.share_id).toBe('share-2');
  expect(held.link).toBe('share-2');
});

it('makes no link for a window that was closed while it waited for the stop', async () => {
  const { held, fetch } = server('token-a');
  let release!: () => void;
  const inner = fetch.getMockImplementation()!;
  fetch.mockImplementation(async (url, init) => {
    if (init.method === 'DELETE') await new Promise<void>(resolve => { release = resolve; });
    return inner(url, init);
  });
  const { result } = renderHook(() => useShareConversation());
  let open = true;
  let stop!: Promise<boolean>; let make!: ReturnType<typeof result.current.createShare>;
  await act(async () => { stop = result.current.revokeShare('conv-a'); make = result.current.createShare('conv-a', () => open); });
  open = false;
  await act(async () => { release(); await stop; await make; });
  expect(await stop).toBe(true);
  expect(await make).toBeNull();
  expect(held.link).toBeNull();
  expect(fetch).toHaveBeenCalledOnce();
});

it.each(['the server', 'the sign-in'])('gives up on a stop when %s never answers, and then sends nothing more', async silent => {
  vi.useFakeTimers();
  const { held, fetch } = server('token-a');
  let token!: (token: string) => void;
  let signal: AbortSignal | undefined;
  if (silent === 'the sign-in') clerk.session = { getToken: () => new Promise(resolve => { token = resolve; }) };
  else fetch.mockImplementation((_url, init) => { signal = init.signal ?? undefined; return new Promise(() => {}); });
  const { result } = renderHook(() => useShareConversation());
  let stop!: Promise<boolean>;
  await act(async () => { stop = result.current.revokeShare('conv-a'); await vi.advanceTimersByTimeAsync(STOP_LIMIT_MS); });
  expect(await stop).toBe(false);
  expect(held.link).toBe('share-1');
  if (silent === 'the server') return expect(signal?.aborted).toBe(true);
  await act(async () => { token('token-a'); await vi.advanceTimersByTimeAsync(0); });
  expect(fetch).not.toHaveBeenCalled();
});
