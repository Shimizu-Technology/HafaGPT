import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSendCardsSeen, useUpdateProgress } from './useLearningPath';
import { useAwardXP } from './useXP';
import { useRecordLessonExposure } from './useConceptEvidence';
import { useSaveQuizResult } from './useQuizQuery';
const auth = vi.hoisted(() => ({ userId: 'a' as string | null, isSignedIn: true, getToken: vi.fn<() => Promise<string | null>>() }));
const clerk = vi.hoisted(() => ({ session: null as null | { user: { id: string }; getToken: () => Promise<string | null> } }));
vi.mock('@clerk/clerk-react', () => ({ useAuth: () => auth, useClerk: () => clerk }));
function makeWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
const cases = [
  { name: 'lesson progress', useAction: () => { const mutation = useUpdateProgress(); return () => mutation.mutateAsync({ topicId: 'greetings', action: 'quiz_completed', quizScore: 80 }); } },
  { name: 'lesson exposure', useAction: () => { const mutation = useRecordLessonExposure(); return () => mutation.mutateAsync({ topicId: 'greetings', conceptIds: ['fixture'] }); } },
  { name: 'lesson XP', useAction: () => { const mutation = useAwardXP(); return () => mutation.mutateAsync({ activity_type: 'quiz_complete', activity_id: 'greetings', deduplicate: true }); } },
  { name: 'quiz result', useAction: () => { const mutation = useSaveQuizResult(); return () => mutation.mutateAsync({ category_id: 'greetings', category_title: 'Greetings', score: 4, total: 5 }); } },
];
beforeEach(() => { auth.userId = 'a'; auth.getToken.mockReset(); });
describe('learning token ownership across pending writes', () => {
  it.each(cases)('rejects $name before posting if account changes while waiting for a token', async ({ useAction }) => {
    let finishToken!: (token: string) => void;
    auth.getToken.mockImplementationOnce(() => new Promise(resolve => { finishToken = resolve; }));
    const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock);
    const { result, rerender } = renderHook(() => useAction(), { wrapper: makeWrapper() });
    let pending!: Promise<unknown>;
    act(() => { pending = result.current(); });
    await waitFor(() => expect(finishToken).toBeDefined());
    auth.userId = 'b'; rerender();
    await act(async () => { finishToken('token-b'); await expect(pending).rejects.toThrow('Learning account changed'); });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('rejects a token that resolves after the writing component unmounts', async () => {
    let finishToken!: (token: string) => void;
    auth.getToken.mockImplementationOnce(() => new Promise(resolve => { finishToken = resolve; }));
    const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock);
    const { result, unmount } = renderHook(() => cases[2].useAction(), { wrapper: makeWrapper() });
    let pending!: Promise<unknown>;
    act(() => { pending = result.current(); });
    await waitFor(() => expect(finishToken).toBeDefined());
    unmount();
    await act(async () => { finishToken('token-a'); await expect(pending).rejects.toThrow('Learning account changed'); });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  describe('the cards seen, sent as their page closes', () => {
    const closing = (owner: string) => {
      const fetchMock = vi.fn().mockResolvedValue(new Response('{}')); vi.stubGlobal('fetch', fetchMock);
      const { result, unmount } = renderHook(() => useSendCardsSeen(), { wrapper: makeWrapper() });
      const pending = result.current(owner, 'greetings', 5); unmount();
      return { pending, fetchMock };
    };
    it('arrive with the token of the person who saw them, also when they sign out meanwhile', async () => {
      clerk.session = { user: { id: 'a' }, getToken: async () => 'token-a' };
      const { pending, fetchMock } = closing('a');
      clerk.session = { user: { id: 'b' }, getToken: async () => 'token-b' };
      await pending;
      expect(fetchMock).toHaveBeenCalledOnce();
      const [address, sent] = fetchMock.mock.calls[0];
      expect(address).toContain('/api/learning/progress/greetings?action=flashcard_viewed&flashcards_count=5');
      expect(sent).toMatchObject({ method: 'POST', headers: { Authorization: 'Bearer token-a' }, keepalive: true });
    });
    it.each([['somebody else', { user: { id: 'b' }, getToken: async () => 'token-b' }], ['nobody', null]])('are not sent when %s is signed in', async (_who, session) => {
      clerk.session = session;
      const { pending, fetchMock } = closing('a');
      await expect(pending).rejects.toThrow('Learning account changed');
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});
