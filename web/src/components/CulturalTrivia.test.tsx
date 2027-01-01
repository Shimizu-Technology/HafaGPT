import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { TRIVIA_QUESTIONS } from '../data/triviaQuestions';
import { roundInWords, roundLevel } from '../lib/gameRecords';
import { GameTestRouter } from '../test/GameTestRouter';
import { CulturalTrivia } from './CulturalTrivia';

const mocks = vi.hoisted(() => ({ save: vi.fn() }));
vi.mock('@clerk/clerk-react', () => ({ useUser: () => ({ isSignedIn: true }) }));
vi.mock('../hooks/useGamesQuery', () => ({ useSaveGameResult: () => ({ mutate: mocks.save, reset: vi.fn(), isPending: false, isError: false, isSuccess: true }) }));
vi.mock('../hooks/useSubscription', () => ({ useSubscription: () => ({ canUse: () => true, usage: {}, reserveUse: async () => ({ success: true }), getCount: () => 0, getLimit: () => 10 }) }));
vi.mock('./UpgradePrompt', () => ({ UpgradePrompt: () => null }));

beforeEach(() => { vi.useFakeTimers(); mocks.save.mockReset(); });
afterEach(() => { vi.useRealTimers(); });

const answers = () => within(screen.getByRole('group')).getAllByRole('button');
/** The question on the screen, as it is kept in the data. */
const asked = () => {
  const options = answers().map(button => button.textContent);
  const found = TRIVIA_QUESTIONS.filter(item => item.options.length === options.length && item.options.every((option, index) => option.replace(/['"]/g, '') === options[index]?.replace(/['"‘’“”]/g, '')));
  expect(found).toHaveLength(1);
  return found[0];
};
const choose = (right: boolean) => { const { correctIndex } = asked(); fireEvent.click(answers()[right ? correctIndex : (correctIndex + 1) % 4]); };
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const wait = (seconds: number) => { for (let at = 0; at < seconds; at++) act(() => { vi.advanceTimersByTime(1000); }); };
const play = async (...setup: (string | RegExp)[]) => {
  render(<GameTestRouter initialEntries={['/games/trivia']}><CulturalTrivia /></GameTestRouter>);
  if (setup.length) press(/Change/);
  setup.forEach(press);
  await act(async () => { press('Play'); });
};

it('asks ten questions without a time limit, says why, and saves the round once', async () => {
  await play();
  expect(screen.queryByRole('timer')).not.toBeInTheDocument();
  const missed: { question: string; said: string }[] = [];
  const rights = [true, true, true, false, true, true, true, true, true, false];
  rights.forEach((right, index) => {
    expect(screen.getByText(`${index + 1} of 10`)).toBeInTheDocument();
    const { question, options, correctIndex } = asked();
    if (!right) missed.push({ question, said: options[(correctIndex + 1) % 4] });
    expect(screen.getByRole('button', { name: 'Check answer' })).toBeDisabled();
    choose(right);
    expect(screen.getByRole('status')).toBeEmptyDOMElement(); // Nothing is told before Check
    press('Check answer');
    expect(screen.getByRole('status').textContent).toMatch(right ? /^Correct\.$/ : /^Incorrect\. Correct answer: /);
    expect(answers()[correctIndex]).toBeDisabled();
    expect(options).toHaveLength(4);
    vi.setSystemTime(Date.now() + 1000);
    act(() => { vi.advanceTimersByTime(600); });
    press(index === 9 ? 'See results' : 'Next question');
  });
  expect(mocks.save).toHaveBeenCalledOnce();
  const saved = mocks.save.mock.calls[0][0];
  // 100 for each right one, and 10 more for each in a row before it: 0+10+20, then 0+10+20+30+40.
  expect(saved).toEqual({
    client_attempt_id: expect.any(String), game_type: 'cultural_trivia', mode: 'practice', category_id: 'all', category_title: 'All Categories', difficulty: 'medium', score: 930, moves: 10, pairs: 8, stars: 3, missed_questions: missed,
  });
  expect(screen.getByRole('heading', { name: '8 of 10 right' })).toBeInTheDocument();
  expect(screen.getByText(/930 points, 5 in a row at best/)).toBeInTheDocument();
  expect(within(screen.getByRole('heading', { name: 'Look at these again' }).parentElement!).getAllByRole('listitem')).toHaveLength(2);
  expect(roundInWords(saved)).toBe('8 answers right');
  expect(roundLevel(saved)).toBe(''); // Nobody chose a level
});

it('with a time limit: gives points for the seconds left, and saves the level', async () => {
  await play(/^Hard/, /^Geography/);
  expect(screen.getByRole('timer', { name: '10 seconds left' })).toBeInTheDocument();
  wait(4);
  expect(screen.getByRole('timer', { name: '6 seconds left' })).toBeInTheDocument();
  choose(true); press('Check answer');
  wait(3);
  expect(screen.getByRole('timer', { name: '6 seconds left' })).toBeInTheDocument(); // It rests while the answer is read
  const total = Math.min(10, TRIVIA_QUESTIONS.filter(item => item.category === 'geography').length);
  for (let index = 1; index < total; index++) {
    press('Next question');
    wait(1);
    choose(false); press('Check answer');
    act(() => { vi.advanceTimersByTime(600); });
  }
  press('See results');
  expect(mocks.save.mock.calls[0][0]).toMatchObject({ mode: 'challenge', difficulty: 'hard', category_id: 'geography', category_title: 'Geography', score: 130, pairs: 1, stars: 1 });
  expect(roundLevel(mocks.save.mock.calls[0][0])).toBe('Hard');
});

it('when the time runs out: takes the chosen answer, or says the right one', async () => {
  await play(/^Hard/);
  const { options, correctIndex } = asked();
  wait(10);
  expect(screen.getByRole('status').textContent).toMatch(/^Time’s up\. The answer is /);
  expect(screen.getByRole('status').textContent?.replace(/['"‘’“”]/g, '')).toContain(options[correctIndex].replace(/['"]/g, ''));
  expect(screen.getByRole('button', { name: 'Next question' })).toHaveFocus();
  act(() => { vi.advanceTimersByTime(600); });
  press('Next question');
  choose(true);
  wait(10);
  expect(screen.getByRole('status')).toHaveTextContent('Correct.');
});

it('says on the last page that the time ran out, not that they gave an answer', async () => {
  await play(/^Hard/, /^Food/);
  wait(10);
  act(() => { vi.advanceTimersByTime(600); });
  press('Next question');
  choose(false); press('Check answer');
  act(() => { vi.advanceTimersByTime(600); });
  press('See results');
  const [first, second] = within(screen.getByRole('heading', { name: 'Look at these again' }).parentElement!).getAllByRole('listitem');
  expect(first).toHaveTextContent('Time ran out');
  expect(first).not.toHaveTextContent(/You said|don.t know/);
  expect(second).toHaveTextContent('You said: ');
  expect(second).not.toHaveTextContent('Time ran out');
});

it('pauses when the page is hidden, and goes on from the same second with the same answer', async () => {
  let hidden = false;
  const page = vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
  await play(/^Hard/);
  wait(4);
  choose(true);
  const { question } = asked();
  hidden = true; fireEvent(document, new Event('visibilitychange'));
  wait(60);
  hidden = false; fireEvent(document, new Event('visibilitychange'));
  wait(60);
  expect(screen.getByRole('timer', { name: '6 seconds left' })).toBeInTheDocument();
  expect(screen.queryByRole('group')).not.toBeInTheDocument(); // No extra time to read it
  expect(screen.getByRole('button', { name: 'Resume' })).toHaveFocus();
  press('Resume');
  act(() => { vi.advanceTimersByTime(20); });
  expect(asked().question).toBe(question);
  expect(screen.getByRole('heading', { level: 2 })).toHaveFocus();
  wait(1);
  expect(screen.getByRole('timer', { name: '5 seconds left' })).toBeInTheDocument();
  press('Check answer');
  expect(screen.getByRole('status')).toHaveTextContent('Correct.');
  // The answer stays to be read: there is no clock to stop.
  hidden = true; fireEvent(document, new Event('visibilitychange'));
  expect(screen.queryByRole('button', { name: 'Resume' })).not.toBeInTheDocument();
  page.mockRestore();
});

it('has nothing to pause without a time limit', async () => {
  const page = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  await play();
  fireEvent(document, new Event('visibilitychange'));
  expect(screen.queryByRole('button', { name: 'Resume' })).not.toBeInTheDocument();
  page.mockRestore();
});

it('stands still while it asks about leaving, and goes on after', async () => {
  await play(/^Easy/);
  wait(2);
  fireEvent.click(screen.getByRole('link', { name: 'Back to games' }));
  expect(screen.getByRole('dialog')).toHaveTextContent('Leave this round?');
  wait(5);
  expect(screen.getByLabelText('28 seconds left')).toBeInTheDocument();
  // It rests already, so a hidden page adds no second cover that would take the focus from the question.
  const focused = document.activeElement;
  const page = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  fireEvent(document, new Event('visibilitychange'));
  page.mockRestore();
  expect(screen.queryByText('Paused')).not.toBeInTheDocument();
  expect(screen.getByRole('dialog')).toContainElement(focused as HTMLElement);
  expect(focused).toHaveFocus();
  press('Keep playing');
  wait(1);
  expect(screen.getByLabelText('27 seconds left')).toBeInTheDocument();
});

it('has no sound: no button for it, and nothing about the voice', async () => {
  await play();
  choose(true); press('Check answer');
  expect(screen.queryByRole('button', { name: /hear/i })).not.toBeInTheDocument();
  expect(screen.queryByText(/voice/i)).not.toBeInTheDocument();
});

it('every question has four answers, one of them right, and a reason', () => {
  expect(TRIVIA_QUESTIONS).toHaveLength(new Set(TRIVIA_QUESTIONS.map(item => item.question)).size);
  for (const { options, correctIndex, explanation } of TRIVIA_QUESTIONS) {
    expect(new Set(options).size).toBe(4);
    expect(options[correctIndex]).toBeTruthy();
    expect(explanation).toBeTruthy();
  }
});
