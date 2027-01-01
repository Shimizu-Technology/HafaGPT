import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_FLASHCARD_DECKS } from '../data/defaultFlashcards';
import { LessonPage } from './LessonPage';
const mocks = vi.hoisted(() => ({ mutate: vi.fn(), update: vi.fn(), exposure: vi.fn(), xp: vi.fn(), completeStep: vi.fn(), owner: 'lesson-learner', mode: 'self', seen: [] as number[], count: vi.fn() }));
vi.mock('@clerk/clerk-react', () => ({ useClerk: () => ({ openSignUp: vi.fn() }), useUser: () => ({ user: mocks.owner ? { id: mocks.owner } : null }) }));
vi.mock('../hooks/useLearningPath', () => ({ useUpdateProgress: () => ({ mutate: mocks.mutate, mutateAsync: mocks.update }), useSendCardsSeen: () => mocks.count, useAllProgress: () => ({ data: { topics: [] } }) }));
vi.mock('../hooks/useConceptEvidence', () => ({ useRecordLessonExposure: () => ({ mutateAsync: mocks.exposure, isPending: false }) }));
vi.mock('../hooks/useXP', () => ({ useAwardXP: () => ({ mutateAsync: mocks.xp }) }));
vi.mock('../hooks/useTodaySession', () => ({ useTodaySessionProgress: () => ({ completeStep: mocks.completeStep }) }));
vi.mock('../hooks/useUserPreferences', () => ({ useUserPreferences: () => ({ preferences: { learner_mode: mocks.mode, reading_support: 'independent' } }) }));
vi.mock('./LessonIntro', () => ({ LessonIntro: ({ onComplete }: { onComplete: () => void }) => <button onClick={onComplete}>Start cards</button> }));
vi.mock('./LessonFlashcards', () => ({ LessonFlashcards: ({ onComplete, onSkip, onProgress }: { onComplete: (count: number, concepts: string[]) => void; onSkip: () => void; onProgress: (index: number, viewed: number[]) => void }) => <><button onClick={() => onProgress(1, [0, 1])}>See two cards</button><button onClick={() => onComplete(1, mocks.seen.length ? mocks.seen.map(String) : ['fixture-concept'])}>Finish cards</button><button onClick={() => onProgress(mocks.seen[mocks.seen.length - 1], mocks.seen)}>See cards</button><button onClick={onSkip}>Skip</button></> }));
vi.mock('./LessonQuiz', () => ({ LessonQuiz: ({ onComplete, onProgress }: { onComplete: (score: number) => void; onProgress: (done: number) => void }) => <><button onClick={() => onProgress(0.5)}>Answer half</button><button onClick={() => onComplete(80)}>Finish quiz</button><button onClick={() => onComplete(0)}>Fail quiz</button></> }));
const tree = () => (<MemoryRouter initialEntries={['/learn/greetings?topic=greetings&category=greetings&source=today&return_to=%2F']}><Routes><Route path="/learn/:topicId" element={<LessonPage />} /></Routes></MemoryRouter>);
const view = () => render(tree());
beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); vi.clearAllMocks(); mocks.owner = 'lesson-learner'; mocks.mode = 'self'; mocks.seen = []; mocks.count.mockResolvedValue(undefined);
  mocks.update.mockResolvedValue({}); mocks.exposure.mockResolvedValue({}); mocks.xp.mockResolvedValue({ xp_earned: 10 });
});
describe('lesson continuity and save recovery', () => {
  it('focuses the new step heading after card and quiz transitions', async () => {
    const user = userEvent.setup(); view();
    await user.click(screen.getByRole('button', { name: 'Start cards' }));
    expect(screen.getByRole('heading', { name: 'Practice cards' })).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'Finish cards' }));
    expect(screen.getByRole('heading', { name: 'Lesson quiz' })).toHaveFocus();
  });
  it('does not show a departed learner XP notification or continue their awards', async () => {
    const user = userEvent.setup();
    let finishXP!: (value: { xp_earned: number }) => void;
    mocks.xp.mockImplementation(({ activity_type }: { activity_type: string }) => activity_type === 'quiz_complete'
      ? new Promise(resolve => { finishXP = resolve; }) : Promise.resolve({ xp_earned: 0 }));
    const mounted = view();
    await user.click(screen.getByRole('button', { name: 'Start cards' }));
    await user.click(screen.getByRole('button', { name: 'Finish cards' }));
    await user.click(screen.getByRole('button', { name: 'Finish quiz' }));
    await waitFor(() => expect(finishXP).toBeTypeOf('function'));
    mocks.owner = 'another-learner'; mounted.rerender(tree());
    await act(async () => { finishXP({ xp_earned: 10 }); });
    expect(screen.queryByText(/XP$/)).not.toBeInTheDocument();
    expect(mocks.xp.mock.calls.filter(([payload]) => payload.activity_type === 'topic_complete')).toHaveLength(0);
  });
  it('opens the cards again after a quiz that was not passed, and still shows its result after a reload', async () => {
    const user = userEvent.setup(); const first = view();
    await user.click(screen.getByRole('button', { name: 'Start cards' })); await user.click(screen.getByRole('button', { name: 'Finish cards' })); await user.click(screen.getByRole('button', { name: 'Fail quiz' }));
    expect(await screen.findByText('Saved. Score 70% to finish this lesson.')).toBeInTheDocument();
    expect(screen.queryByText(/XP/)).toBeNull();
    first.unmount();
    const second = view(); expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument(); second.unmount();
    render(<MemoryRouter><Routes><Route path="/" element={<Link to="/learn/greetings?source=today&return_to=%2F">Continue today</Link>} /><Route path="/learn/:topicId" element={<LessonPage />} /></Routes></MemoryRouter>);
    await user.click(screen.getByRole('link', { name: 'Continue today' }));
    expect(screen.getByRole('button', { name: 'Finish cards' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });
  it('moves its bar with every card and question, and goes on from there after a reload', async () => {
    const user = userEvent.setup();
    const bar = () => Number(screen.getByRole('progressbar', { name: 'Lesson progress' }).getAttribute('aria-valuenow'));
    const afterTwo = Math.round(10 + 40 * 2 / DEFAULT_FLASHCARD_DECKS.greetings.cards.length);
    const first = view(); expect(bar()).toBe(5);
    await user.click(screen.getByRole('button', { name: 'Start cards' })); const cards = bar();
    await user.click(screen.getByRole('button', { name: 'See two cards' }));
    expect(bar()).toBeGreaterThan(cards); expect(Math.round(bar())).toBe(afterTwo);
    first.unmount(); view(); expect(Math.round(bar())).toBe(afterTwo);
    await user.click(screen.getByRole('button', { name: 'Finish cards' })); expect(bar()).toBe(50);
    await user.click(screen.getByRole('button', { name: 'Answer half' })); expect(bar()).toBeGreaterThan(70); expect(bar()).toBeLessThan(75);
    await user.click(screen.getByRole('button', { name: 'Finish quiz' })); expect(bar()).toBe(100);
  });
  it('offers a child the words that had no card yet, and starts there', async () => {
    mocks.mode = 'with_child';
    const user = userEvent.setup(); const first = view();
    const bar = () => Math.round(Number(screen.getByRole('progressbar', { name: 'Lesson progress' }).getAttribute('aria-valuenow')));
    await user.click(screen.getByRole('button', { name: 'Start cards' })); await user.click(screen.getByRole('button', { name: 'See two cards' }));
    expect(bar()).toBe(Math.round(10 + 40 * 2 / 7));
    await user.click(screen.getByRole('button', { name: 'Finish cards' })); await user.click(screen.getByRole('button', { name: 'Finish quiz' }));
    await user.click(await screen.findByRole('button', { name: 'See the other 12 words' }));
    expect(screen.getByRole('heading', { name: 'Practice cards' })).toHaveFocus();
    expect(JSON.parse(localStorage.getItem('hafagpt_lesson_resume_v1_lesson-learner_greetings')!)).toMatchObject({ step: 'flashcards', cardIndex: 2, viewed: [0, 1, 2] });
    first.unmount(); mocks.mode = 'self'; localStorage.clear(); view();
    await user.click(screen.getByRole('button', { name: 'Start cards' })); await user.click(screen.getByRole('button', { name: 'Finish cards' })); await user.click(screen.getByRole('button', { name: 'Finish quiz' }));
    expect(screen.queryByRole('button', { name: /See the other/ })).toBeNull();
  });
  describe('the cards seen', () => {
    const counts = () => mocks.count.mock.calls.map(call => call[2]);
    const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
    const see = async (count: number) => { mocks.seen = Array.from({ length: count }, (_, index) => index); await press('See cards'); };

    it('count when the rest is skipped, and give nothing for a finished deck', async () => {
      const page = view(); await press('Start cards'); await see(5); await press('Skip');
      expect(counts()).toEqual([5]);
      expect(mocks.exposure).not.toHaveBeenCalled(); expect(mocks.xp).not.toHaveBeenCalled();
      await press('Finish quiz'); page.unmount();
      expect(counts()).toEqual([5]);
    });
    it('count when the lesson is left halfway, by a link or by closing the page', async () => {
      const page = view(); expect(counts()).toEqual([]);
      await press('Start cards'); await see(5); page.unmount();
      expect(counts()).toEqual([5]);
      view(); await see(8);
      const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
      fireEvent(document, new Event('visibilitychange')); fireEvent(window, new Event('pagehide')); hidden.mockRestore();
      expect(counts()).toEqual([5, 8]);
    });
    it('send no smaller number when the lesson is done again', async () => {
      const page = view(); await press('Start cards'); await see(5); await press('Skip'); await press('Fail quiz');
      await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
      await press('Start cards'); await see(2); await press('Skip');
      expect(counts()).toEqual([5]);
      page.unmount(); expect(counts()).toEqual([5]);
    });
    it('add up over a child’s two sets', async () => {
      mocks.mode = 'with_child';
      view(); await press('Start cards'); await see(7); await press('Finish cards'); await press('Finish quiz');
      await userEvent.click(await screen.findByRole('button', { name: 'See the other 7 words' }));
      await see(14); await press('Finish cards');
      const saved = () => mocks.update.mock.calls.filter(([sent]) => sent.action === 'flashcard_viewed').map(([sent]) => sent.flashcardsCount);
      await waitFor(() => expect(saved()).toEqual([7, 14]));
      expect(counts()).toEqual([]);
    });
    it('are sent again when that failed', async () => {
      mocks.count.mockRejectedValueOnce(new Error('offline'));
      const page = view(); await press('Start cards'); await see(5); await press('Skip'); page.unmount();
      expect(counts()).toEqual([5, 5]);
    });
    it('stay with the person who saw them when somebody else signs in', async () => {
      const page = view(); await press('Start cards'); await see(5);
      mocks.owner = 'another-learner'; page.rerender(tree());
      expect(mocks.count.mock.calls).toEqual([['lesson-learner', 'greetings', 5]]);
    });
  });
  it('resumes the actual stage instead of repeating the introduction', async () => {
    const user = userEvent.setup();
    const first = view(); await user.click(screen.getByRole('button', { name: 'Start cards' })); first.unmount();
    view(); expect(screen.getByRole('button', { name: 'Finish cards' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start cards' })).not.toBeInTheDocument();
  });
  it('retains an unsaved completion across reload and marks Today only after retry succeeds', async () => {
    const user = userEvent.setup();
    mocks.update.mockImplementation(async (payload: { action: string }) => { if (payload.action === 'quiz_completed') throw new Error('offline'); return {}; });
    const first = view(); await user.click(screen.getByRole('button', { name: 'Start cards' })); await user.click(screen.getByRole('button', { name: 'Finish cards' })); await user.click(screen.getByRole('button', { name: 'Finish quiz' }));
    expect(await screen.findByRole('button', { name: 'Retry saving lesson' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Quiz finished' })).toBeInTheDocument();
    expect(mocks.completeStep).not.toHaveBeenCalled();
    first.unmount(); view();
    expect(screen.getByRole('button', { name: 'Retry saving lesson' })).toBeInTheDocument();
    mocks.update.mockResolvedValue({}); await user.click(screen.getByRole('button', { name: 'Retry saving lesson' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Lesson complete' })).toBeInTheDocument());
    expect(mocks.completeStep).toHaveBeenCalledWith('learn');
    expect(screen.getByRole('link', { name: 'Continue my day' })).toHaveAttribute('href', '/');
  });
  it('does not start another progress write when exposure resolves after an account switch', async () => {
    const user = userEvent.setup();
    let finishExposure!: () => void;
    mocks.exposure.mockImplementationOnce(() => new Promise<void>(resolve => { finishExposure = resolve; }));
    const mounted = view();
    await user.click(screen.getByRole('button', { name: 'Start cards' }));
    await user.click(screen.getByRole('button', { name: 'Finish cards' }));
    mocks.owner = 'another-learner'; mounted.rerender(tree());
    await act(async () => { finishExposure(); });
    expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.xp).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Start cards' })).toBeInTheDocument();
  });
  it('keeps a failed XP award retryable after course progress saved and the page reloads', async () => {
    const user = userEvent.setup();
    let failed = false;
    mocks.xp.mockImplementation(async ({ activity_type }: { activity_type: string }) => {
      if (activity_type === 'quiz_complete' && !failed) { failed = true; throw new Error('XP unavailable'); }
      return { xp_earned: 0 };
    });
    const first = view();
    await user.click(screen.getByRole('button', { name: 'Start cards' }));
    await user.click(screen.getByRole('button', { name: 'Finish cards' }));
    await user.click(screen.getByRole('button', { name: 'Finish quiz' }));
    expect(await screen.findByRole('button', { name: 'Retry saving lesson' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Lesson complete' })).toBeInTheDocument();
    first.unmount(); view();
    await user.click(screen.getByRole('button', { name: 'Retry saving lesson' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Retry saving lesson' })).not.toBeInTheDocument());
    expect(mocks.xp.mock.calls.filter(([payload]) => payload.activity_type === 'quiz_complete')).toHaveLength(2);
    expect(mocks.xp.mock.calls.filter(([payload]) => payload.activity_type === 'topic_complete')).toHaveLength(1);
  });

  it('lets a visitor finish the lesson, sends nothing, and keeps the place in this tab until the lesson is done', async () => {
    mocks.owner = '';
    const user = userEvent.setup();
    const first = view();
    await user.click(screen.getByRole('button', { name: 'Start cards' }));
    first.unmount();
    const second = view();
    await user.click(screen.getByRole('button', { name: 'Finish cards' }));
    second.unmount();
    const third = view();
    await user.click(screen.getByRole('button', { name: 'Finish quiz' }));
    expect(await screen.findByText(/Your result was not saved/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create a free account' })).toBeInTheDocument();
    third.unmount();
    for (const write of [mocks.mutate, mocks.update, mocks.exposure, mocks.xp]) expect(write).not.toHaveBeenCalled();
    for (const store of [localStorage, sessionStorage]) expect(Object.keys(store).filter(key => key.startsWith('hafagpt'))).toEqual([]);
    view();
    expect(screen.getByRole('button', { name: 'Start cards' })).toBeInTheDocument();
  });
});
