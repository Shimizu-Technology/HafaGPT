import { StrictMode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { QuizViewer } from './QuizViewer';
import { getQuizCategory } from '../data/quizData';

// The real usage hook, on purpose: it returns new functions on every render,
// which is what made a failed start ask the server again without end.
vi.mock('@clerk/clerk-react', () => {
  const user = { id: 'member-1', publicMetadata: {} };
  const auth = { isLoaded: true, isSignedIn: true, userId: 'member-1', sessionId: 'session-1', getToken: async () => 'token', has: () => false };
  const session = { id: 'session-1' };
  return { useAuth: () => auth, useSession: () => ({ session }), useUser: () => ({ isLoaded: true, isSignedIn: true, user }) };
});
vi.mock('../hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));

type Answer = () => Response | Promise<Response>;
const approved: Answer = () => Response.json({ success: true, new_count: 1, limit: 5, remaining: 4, is_premium: false });
const usedUp: Answer = () => Response.json({ success: false, new_count: 5, limit: 5, remaining: 0, is_premium: false });
const serverError: Answer = () => new Response('{}', { status: 500 });
const lostAnswer: Answer = () => Promise.reject(new TypeError('Failed to fetch'));

let start: Answer;
let starts: number;
let questions: Answer;
const firstQuestion = () => getQuizCategory('greetings')!.questions[0].question;
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 150)); });

function openQuiz(path = '/quiz/greetings') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <StrictMode>
      <QueryClientProvider client={client}>
        <RouterProvider router={createMemoryRouter([{ path: '/quiz/:categoryId', element: <QuizViewer /> }], { initialEntries: [path] })} />
      </QueryClientProvider>
    </StrictMode>,
  );
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  starts = 0;
  questions = () => Response.json({ category: 'Numbers', questions: [{ id: 'q1', word_id: 'w1', type: 'multiple_choice', question: 'Test question', options: ['One', 'Two'], correct_answer: 0, explanation: '' }] });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.spyOn(Math, 'random').mockReturnValue(0.999);
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/api/usage/increment/quiz')) {
      starts += 1;
      // A loop would never let the test finish, so stop answering one.
      return starts > 20 ? new Promise<Response>(() => undefined) : start();
    }
    if (url.includes('/api/vocabulary/quiz/')) return questions();
    if (url.includes('/api/usage/today')) {
      return Response.json({ chat_count: 0, game_count: 0, quiz_count: 0, chat_limit: 8, game_limit: 10, quiz_limit: 5, is_premium: false });
    }
    if (url.includes('/api/promo/status')) return Response.json({ active: false, end_date: null, message: null, theme: 'default' });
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
  fireEvent.click(screen.getByRole('button', { name: 'See Results' }));
  const working = questions;
  questions = serverError;
  const restart = await screen.findByRole('button', { name: 'New Questions' });
  await waitFor(() => expect(restart).toBeEnabled());
  fireEvent.click(restart);
  const again = await screen.findByRole('button', { name: 'Try again' }, { timeout: 4000 });
  expect(starts).toBe(2);

  questions = working;
  fireEvent.click(again);
  expect(await screen.findByText('Test question')).toBeInTheDocument();
  expect(starts).toBe(2);
});
