import { StrictMode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { QuizViewer } from './QuizViewer';
import { getQuizCategory } from '../data/quizData';
import { questionParts } from '../lib/quizWords';

// The real usage hook, on purpose: it returns new functions on every render,
// which is what made a failed start ask the server again without end.
vi.mock('@clerk/clerk-react', () => {
  const auth = { isLoaded: true, isSignedIn: true, userId: 'member-1', sessionId: 'session-1', getToken: async () => 'token', has: () => false };
  const session = { id: 'session-1' };
  return { useAuth: () => auth, useSession: () => ({ session }), useUser: () => ({ isLoaded: true, isSignedIn: true, user: { id: 'member-1' } }) };
});
vi.mock('../hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));

type Answer = () => Response | Promise<Response>;
const approved: Answer = () => Response.json({ success: true, new_count: 1, limit: 5, remaining: 4, is_premium: false });
const usedUp: Answer = () => Response.json({ success: false, new_count: 5, limit: 5, remaining: 0, is_premium: false });
const serverError: Answer = () => new Response('{}', { status: 500 });
const lostAnswer: Answer = () => Promise.reject(new TypeError('Failed to fetch'));

let start: Answer;
let starts: number;
let startIds: (string | null)[];
let usedToday: number;
let promo: boolean;
let premium: boolean | null;
let questions: Answer;
let kept: (sent: { score: number; total: number }) => object;
let sentResults: { score: number; total: number; time_spent_seconds?: number; category_title: string }[];
const firstQuestion = () => questionParts(getQuizCategory('greetings')!.questions[0].question).find(part => part.chamorro)!.text;
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 150)); });

function openQuiz(path = '/quiz/greetings') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <StrictMode>
      <QueryClientProvider client={client}>
        <RouterProvider router={createMemoryRouter([{ path: '/quiz/:categoryId', element: <QuizViewer /> }, { path: '/quiz', element: <p>All quizzes</p> }], { initialEntries: [path] })} />
      </QueryClientProvider>
    </StrictMode>,
  );
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  starts = 0;
  startIds = [];
  usedToday = 0;
  promo = false;
  premium = false;
  kept = sent => sent;
  sentResults = [];
  questions = () => Response.json({ category: 'Numbers', questions: [{ id: 'q1', word_id: 'w1', type: 'multiple_choice', question: 'Test question', options: ['One', 'Two'], correct_answer: 0, explanation: '' }] });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(Math, 'random').mockReturnValue(0.999);
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/api/quiz/results')) {
      const sent = JSON.parse(String(init?.body));
      sentResults.push(sent);
      return Response.json(kept(sent));
    }
    if (url.includes('/api/usage/increment/quiz')) {
      starts += 1;
      startIds.push(new URL(url, 'http://localhost').searchParams.get('logical_send_id'));
      // A loop would never let the test finish, so stop answering one.
      return starts > 20 ? new Promise<Response>(() => undefined) : start();
    }
    if (url.includes('/api/vocabulary/quiz/')) return questions();
    if (url.includes('/api/usage/today')) {
      return Response.json({ chat_count: 0, game_count: 0, quiz_count: usedToday, chat_limit: 8, game_limit: 10, quiz_limit: 5, is_premium: false });
    }
    if (url.includes('/api/promo/status')) return Response.json({ active: promo, end_date: promo ? '2099-01-01' : null, message: null, theme: 'default' });
    if (url.endsWith('/api/me')) return Response.json({ admin: false, owner: false, banned: false, premium: premium, premium_from: promo ? 'gift' : premium ? 'plan' : null, plan_name: null, gift_ends_at: null });
    return Response.json({ words: {} });
  }));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it.each([['a server error', serverError], ['a lost answer', lostAnswer]])('asks once after %s, then waits for the learner', async (_, failure) => {
  start = failure;
  openQuiz();
  expect(await screen.findByText('We could not start the quiz right now. Please try again.')).toBeInTheDocument();
  await settle();
  expect(starts).toBe(1);

  // Every tap is one request, and it can fail again without starting a loop.
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(starts).toBe(2));
  await settle();
  expect(starts).toBe(2);

  start = approved;
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText(firstQuestion())).toBeInTheDocument();
  await settle();
  expect(starts).toBe(3);
});

it('sends one request for a double tap on Try again', async () => {
  start = serverError;
  openQuiz();
  const again = await screen.findByRole('button', { name: 'Try again' });
  let answer!: (response: Response) => void;
  start = () => new Promise(resolve => { answer = resolve; });
  act(() => { again.click(); again.click(); });
  await waitFor(() => expect(starts).toBe(2));
  fireEvent.click(screen.getByRole('button', { name: 'Trying again...' }));
  await settle();
  expect(starts).toBe(2);
  answer(await approved());
  expect(await screen.findByText(firstQuestion())).toBeInTheDocument();
});

it('does not open a quiz that was never approved, even after a reload', async () => {
  start = serverError;
  const page = openQuiz();
  await screen.findByRole('button', { name: 'Try again' });
  page.unmount();
  openQuiz();
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  expect(starts).toBe(2);
  expect(screen.queryByText('Resumed your quiz on this browser.')).not.toBeInTheDocument();
});

it('still stops at the daily limit', async () => {
  start = usedUp;
  openQuiz();
  await waitFor(() => expect(starts).toBe(1));
  await settle();
  expect(starts).toBe(1);
  expect(screen.queryByText(firstQuestion())).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
});

it('asks once for a normal start', async () => {
  start = approved;
  openQuiz();
  expect(await screen.findByText(firstQuestion())).toBeInTheDocument();
  await settle();
  expect(starts).toBe(1);
});

it('uses one quiz for a restart whose questions fail to load', async () => {
  start = approved;
  openQuiz('/quiz/dict-numbers');
  fireEvent.click((await screen.findByText('One')).closest('button')!);
  fireEvent.click(screen.getByRole('button', { name: 'Check answer' }));
  fireEvent.click(screen.getByRole('button', { name: 'See results' }));
  const working = questions;
  questions = serverError;
  const restart = await screen.findByRole('button', { name: 'New questions' });
  await waitFor(() => expect(restart).toBeEnabled());
  fireEvent.click(restart);
  const again = await screen.findByRole('button', { name: 'Try again' }, { timeout: 4000 });
  expect(starts).toBe(2);

  questions = working;
  fireEvent.click(again);
  expect(await screen.findByText('Test question')).toBeInTheDocument();
  expect(starts).toBe(2);
});

const numbers = (question: string): Answer => () => Response.json({ category: 'Numbers', questions: [{ id: question, word_id: 'w1', type: 'multiple_choice', question, options: ['One', 'Two'], correct_answer: 0, explanation: '' }] });

/** Answers the only question and opens the results. */
async function finishNumbers() {
  fireEvent.click((await screen.findByText('One')).closest('button')!);
  fireEvent.click(screen.getByRole('button', { name: 'Check answer' }));
  fireEvent.click(screen.getByRole('button', { name: 'See results' }));
  const restart = await screen.findByRole('button', { name: 'New questions' });
  await waitFor(() => expect(restart).toBeEnabled());
  return restart;
}

it.each([
  ['a tap on Try again', false],
  ['a reload', true],
])('sends the same start again after a lost answer and %s', async (_, reload) => {
  start = lostAnswer;
  const page = openQuiz();
  const again = await screen.findByRole('button', { name: 'Try again' });
  // The lost answer may have been a yes that used the last quiz of the day.
  usedToday = 5;
  start = approved;
  if (reload) { page.unmount(); openQuiz(); } else fireEvent.click(again);
  expect(await screen.findByText(firstQuestion())).toBeInTheDocument();
  expect(starts).toBe(2);
  expect(startIds[0]).toMatch(/^[\w.:-]{8,200}$/);
  expect(startIds[1]).toBe(startIds[0]);
});

it('gives the next quiz its own start', async () => {
  start = approved;
  openQuiz('/quiz/dict-numbers');
  fireEvent.click(await finishNumbers());
  await waitFor(() => expect(starts).toBe(2));
  expect(startIds[0]).toBeTruthy();
  expect(startIds[1]).toBeTruthy();
  expect(startIds[1]).not.toBe(startIds[0]);
});

it('keeps an approved restart, and the finished quiz finished, when the learner leaves', async () => {
  start = approved;
  const page = openQuiz('/quiz/dict-numbers');
  const restart = await finishNumbers();
  questions = serverError;
  fireEvent.click(restart);
  await screen.findByRole('button', { name: 'Try again' }, { timeout: 4000 });
  page.unmount();

  questions = numbers('Fresh question');
  openQuiz('/quiz/dict-numbers');
  expect(await screen.findByText('Fresh question')).toBeInTheDocument();
  expect(screen.queryByText('Resumed your quiz on this browser.')).not.toBeInTheDocument();
  expect(startIds[2]).toBe(startIds[1]);
});

it('shows the new questions when a resumed quiz is restarted', async () => {
  start = approved;
  const page = openQuiz('/quiz/dict-numbers');
  await screen.findByText('Test question');
  page.unmount();
  openQuiz('/quiz/dict-numbers');
  expect(await screen.findByText('Resumed your quiz on this browser.')).toBeInTheDocument();
  const restart = await finishNumbers();
  questions = serverError;
  fireEvent.click(restart);
  const again = await screen.findByRole('button', { name: 'Try again' }, { timeout: 4000 });
  questions = numbers('Fresh question');
  fireEvent.click(again);
  expect(await screen.findByText('Fresh question')).toBeInTheDocument();
  expect(screen.queryByText('Test question')).not.toBeInTheDocument();
  expect(screen.queryByText('Resumed your quiz on this browser.')).not.toBeInTheDocument();
  expect(starts).toBe(2);
});

it('believes the server when it says no, even if a promotion looked active', async () => {
  promo = true;
  premium = true;
  start = usedUp;
  openQuiz();
  await waitFor(() => expect(starts).toBe(1));
  await settle();
  expect(screen.queryByText(firstQuestion())).not.toBeInTheDocument();
});

it('opens for a paid member, whom the server counts as free', async () => {
  premium = true;
  usedToday = 5;
  start = usedUp;
  openQuiz();
  expect(await screen.findByText(firstQuestion())).toBeInTheDocument();
});

it.each([
  ['an address with no quiz', '/quiz/no-such-quiz', 'Quiz not found', undefined],
  ['a word list that fails to load', '/quiz/dict-nothing', "We couldn't load this quiz", serverError],
  ['a word list with no questions', '/quiz/dict-empty', 'No quiz questions available', () => Response.json({ category: 'Empty', questions: [] })],
])('uses nothing up for %s', async (_, path, message, reply?: Answer) => {
  start = approved;
  if (reply) questions = reply;
  openQuiz(path);
  expect(await screen.findByText(message, undefined, { timeout: 4000 })).toBeInTheDocument();
  await settle();
  expect(starts).toBe(0);
});

it.each([
  ['a quiz with its own questions', '/quiz/greetings'],
  ['a word list', '/quiz/dict-numbers'],
])('keeps %s closed after a no, once the offer is closed', async (_, path) => {
  start = usedUp;
  const page = openQuiz(path);
  fireEvent.click(await screen.findByRole('button', { name: 'Close upgrade offer' }));
  expect(await screen.findByText('All quizzes')).toBeInTheDocument();
  page.unmount();
  openQuiz(path);
  expect(await screen.findByRole('button', { name: 'Close upgrade offer' })).toBeInTheDocument();
  expect(screen.queryByText('Resumed your quiz on this browser.')).not.toBeInTheDocument();
  expect(starts).toBe(2);
});

it("keeps one tab's unanswered start while another tab finishes the old quiz", async () => {
  start = approved;
  const first = openQuiz('/quiz/dict-numbers');
  await within(first.container).findByText('One');
  const second = openQuiz('/quiz/dict-numbers');
  await within(second.container).findByText('Resumed your quiz on this browser.');
  const finish = async (tab: ReturnType<typeof within>) => {
    fireEvent.click(tab.getByText('One').closest('button')!);
    fireEvent.click(tab.getByRole('button', { name: 'Check answer' }));
    fireEvent.click(tab.getByRole('button', { name: 'See results' }));
    const restart = await tab.findByRole('button', { name: 'New questions' });
    await waitFor(() => expect(restart).toBeEnabled());
    return restart;
  };

  start = lostAnswer;
  fireEvent.click(await finish(within(first.container)));
  await within(first.container).findByRole('button', { name: 'Try again' });
  await finish(within(second.container));
  first.unmount();
  second.unmount();

  start = approved;
  openQuiz('/quiz/dict-numbers');
  expect(await screen.findByText('Test question')).toBeInTheDocument();
  expect(starts).toBe(3);
  expect(startIds[2]).toBe(startIds[1]);
});

/** A tab whose question list hasn't arrived yet, and the function that lets it in. */
function holdQuestions(reply: Answer) {
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  questions = async () => { await held; return reply(); };
  return () => act(async () => { release(); await held; });
}
const inTab = (page: ReturnType<typeof openQuiz>) => within(page.container);
const answerOne = (page: ReturnType<typeof openQuiz>) => {
  fireEvent.click(inTab(page).getByText('One').closest('button')!);
  fireEvent.click(inTab(page).getByRole('button', { name: 'Check answer' }));
};

it('asks for a new start when another tab has already used this one', async () => {
  start = lostAnswer;
  const first = openQuiz('/quiz/dict-numbers');
  const again = await inTab(first).findByRole('button', { name: 'Try again' });
  start = approved;
  const second = openQuiz('/quiz/dict-numbers');
  await inTab(second).findByText('One');
  answerOne(second);
  fireEvent.click(inTab(second).getByRole('button', { name: 'See results' }));
  await inTab(second).findByRole('button', { name: 'New questions' });

  fireEvent.click(again);
  await inTab(first).findByText('One');
  expect(startIds[1]).toBe(startIds[0]);
  expect(startIds).toHaveLength(3);
  expect(startIds[2]).not.toBe(startIds[0]);
});

it.each([
  ['is still open', false],
  ['is already finished', true],
])('counts two tabs that start at the same moment fairly when the first quiz %s', async (_, finished) => {
  const answers: (() => void)[] = [];
  start = () => new Promise(resolve => { answers.push(() => { void Promise.resolve(approved()).then(resolve); }); });
  const first = openQuiz('/quiz/dict-numbers');
  await waitFor(() => expect(starts).toBe(1));
  const second = openQuiz('/quiz/dict-numbers');
  await waitFor(() => expect(starts).toBe(2));
  expect(startIds[1]).toBe(startIds[0]);

  answers[0]();
  await inTab(first).findByText('One');
  if (finished) {
    answerOne(first);
    fireEvent.click(inTab(first).getByRole('button', { name: 'See results' }));
    await waitFor(() => expect(inTab(first).getByRole('button', { name: 'New questions' })).toBeEnabled());
    start = approved;
  }
  answers[1]();
  await inTab(second).findByText('One');
  // One use is one quiz: the second tab joins the open quiz, or asks for its own.
  if (finished) expect(startIds[2]).not.toBe(startIds[0]);
  else expect(inTab(second).getByText('Resumed your quiz on this browser.')).toBeInTheDocument();
  expect(starts).toBe(finished ? 3 : 2);
});

it('joins a quiz another tab opened while the questions were loading', async () => {
  start = lostAnswer;
  const first = openQuiz('/quiz/dict-numbers');
  const again = await inTab(first).findByRole('button', { name: 'Try again' });
  const letIn = holdQuestions(numbers('Slow question'));
  const second = openQuiz('/quiz/dict-numbers');
  start = approved;
  fireEvent.click(again);
  await inTab(first).findByText('Test question');
  await letIn();
  expect(await inTab(second).findByText('Test question')).toBeInTheDocument();
  expect(starts).toBe(2);
});

it("leaves another tab's answers alone when a retry fails again", async () => {
  start = approved;
  const first = openQuiz('/quiz/dict-numbers');
  await inTab(first).findByText('One');
  answerOne(first);
  fireEvent.click(inTab(first).getByRole('button', { name: 'See results' }));
  const restart = await inTab(first).findByRole('button', { name: 'New questions' });
  await waitFor(() => expect(restart).toBeEnabled());
  start = lostAnswer;
  fireEvent.click(restart);
  const again = await inTab(first).findByRole('button', { name: 'Try again' });

  start = approved;
  const second = openQuiz('/quiz/dict-numbers');
  await inTab(second).findByText('One');
  answerOne(second);
  start = lostAnswer;
  fireEvent.click(again);
  await waitFor(() => expect(starts).toBe(4));
  second.unmount();
  const reopened = openQuiz('/quiz/dict-numbers');
  expect(await inTab(reopened).findByText('Resumed your quiz on this browser.')).toBeInTheDocument();
  expect(inTab(reopened).getByRole('button', { name: 'See results' })).toBeInTheDocument();
});

it('counts New questions separately when another tab used its start first', async () => {
  start = approved;
  const first = openQuiz('/quiz/dict-numbers');
  await inTab(first).findByText('One');
  answerOne(first);
  fireEvent.click(inTab(first).getByRole('button', { name: 'See results' }));
  const restart = await inTab(first).findByRole('button', { name: 'New questions' });
  await waitFor(() => expect(restart).toBeEnabled());
  let answer!: () => void;
  start = () => new Promise(resolve => { answer = () => { void Promise.resolve(approved()).then(resolve); }; });
  fireEvent.click(restart);
  await waitFor(() => expect(starts).toBe(2));

  start = approved;
  const second = openQuiz('/quiz/dict-numbers');
  await inTab(second).findByText('One');
  answer();
  await inTab(first).findByText('One');
  expect(startIds[2]).toBe(startIds[1]);
  expect(startIds).toHaveLength(4);
  expect(startIds[3]).not.toBe(startIds[1]);
});

const onScreen = (state: 'visible' | 'hidden') => act(() => {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  document.dispatchEvent(new Event('visibilitychange'));
});

it('counts the time a quiz is on the screen, over two visits, and not the time in between', async () => {
  let now = 1_000_000;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  const later = (minutes: number) => { now += minutes * 60_000; };
  start = approved;
  const page = openQuiz('/quiz/dict-numbers');
  await screen.findByText('Test question');
  later(1);
  onScreen('hidden');
  later(120);
  onScreen('visible');
  later(2);
  answerOne(page);
  page.unmount();
  later(600);
  openQuiz('/quiz/dict-numbers');
  const last = await screen.findByRole('button', { name: 'See results' });
  later(1);
  fireEvent.click(last);
  await screen.findByText('Your result is saved.');
  expect(sentResults).toHaveLength(1);
  expect(sentResults[0].time_spent_seconds).toBe(4 * 60);
});

it.each([
  ['is reloaded', (page: ReturnType<typeof openQuiz>) => { fireEvent(window, new Event('pagehide')); page.unmount(); }],
  ['is left inside the site', (page: ReturnType<typeof openQuiz>) => page.unmount()],
])('keeps the time since the last answer when the quiz %s', async (_, leave) => {
  let now = 1_000_000;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  start = approved;
  const page = openQuiz('/quiz/dict-numbers');
  await screen.findByText('Test question');
  now += 3 * 60_000;
  leave(page);
  now += 60 * 60_000;
  const again = openQuiz('/quiz/dict-numbers');
  await screen.findByText('Test question');
  answerOne(again);
  fireEvent.click(await screen.findByRole('button', { name: 'See results' }));
  await screen.findByText('Your result is saved.');
  expect(sentResults[0].time_spent_seconds).toBe(3 * 60);
  // The finished quiz doesn't come back when its page is left.
  now += 60_000;
  again.unmount();
  expect(Object.keys(localStorage).filter(key => key.startsWith('hafagpt_standalone_quiz_v1_'))).toEqual([]);
});

it("sends no time for a quiz that was started before the page kept it", async () => {
  start = approved;
  const page = openQuiz('/quiz/dict-numbers');
  await screen.findByText('Test question');
  page.unmount();
  const [name] = Object.keys(localStorage).filter(key => key.startsWith('hafagpt_standalone_quiz_v1_'));
  const { spentMs, ...older } = JSON.parse(localStorage.getItem(name)!);
  expect(spentMs).toEqual(expect.any(Number));
  localStorage.setItem(name, JSON.stringify({ ...older, startedAt: Date.now() - 2 * 3600_000 }));
  openQuiz('/quiz/dict-numbers');
  await finishNumbers();
  await screen.findByText('Your result is saved.');
  expect(sentResults[0]).not.toHaveProperty('time_spent_seconds');
});

it('says which score was kept when another tab finished the same quiz first', async () => {
  start = approved;
  kept = () => ({ id: 'r1', score: 0, total: 1 });
  openQuiz('/quiz/dict-numbers');
  await finishNumbers();
  expect(await screen.findByText('Another tab saved 0 out of 1 first.')).toBeInTheDocument();
  expect(screen.queryByText('Your result is saved.')).not.toBeInTheDocument();
});

it('keeps the full name of a dictionary quiz after a reload', async () => {
  start = approved;
  questions = () => Response.json({ category: 'Body Parts', questions: [{ id: 'q1', word_id: 'w1', type: 'multiple_choice', question: 'Test question', options: ['One', 'Two'], correct_answer: 0, explanation: '' }] });
  const page = openQuiz('/quiz/dict-body');
  await screen.findByText('Test question');
  page.unmount();
  openQuiz('/quiz/dict-body');
  expect(await screen.findByRole('heading', { name: 'Body Parts' })).toBeInTheDocument();
  await finishNumbers();
  await waitFor(() => expect(sentResults[0].category_title).toBe('Body Parts'));
});
