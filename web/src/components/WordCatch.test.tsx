import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { roundInWords } from '../lib/gameRecords';
import { GameTestRouter } from '../test/GameTestRouter';
import { WordCatch } from './WordCatch';

const mocks = vi.hoisted(() => ({ save: vi.fn() }));
// Synthetic words: this is about the game, not the language.
const MEANINGS: Record<string, string> = { WA: 'Apple?', WB: 'River', WC: 'Window', WD: 'Cousin', WE: 'Thunder' };
vi.mock('../data/defaultFlashcards', () => ({
  DEFAULT_FLASHCARD_DECKS: { greetings: { displayName: 'Test topic', cards: [['WA', 'Apple?'], ['WB', 'River'], ['WC', 'Window'], ['WD', 'Cousin'], ['WE', 'Thunder']].map(([front, back]) => ({ front, back })) } },
}));
vi.mock('../data/conceptEvidence', () => ({ getCuratedConceptId: () => undefined }));
vi.mock('@clerk/clerk-react', () => ({ useUser: () => ({ isSignedIn: true }) }));
vi.mock('../hooks/useVocabularyQuery', () => ({ useVocabularyCategories: () => ({ data: { categories: [] } }) }));
vi.mock('../hooks/useFlashcardsQuery', () => ({ useDictionaryFlashcards: () => ({ data: null, isLoading: false }) }));
vi.mock('../hooks/useSpeech', () => ({ useSpeech: () => ({ speak: vi.fn(), stop: vi.fn(), isSpeaking: false }) }));
vi.mock('../hooks/useGamesQuery', () => ({ useSaveGameResult: () => ({ mutate: mocks.save, reset: vi.fn(), isPending: false, isError: false, isSuccess: true }) }));
vi.mock('../hooks/useSubscription', () => ({ useSubscription: () => ({ canUse: () => true, usage: {}, reserveUse: async () => ({ success: true }), getCount: () => 0, getLimit: () => 10 }) }));
vi.mock('./UpgradePrompt', () => ({ UpgradePrompt: () => null }));

beforeEach(() => { vi.useFakeTimers(); mocks.save.mockReset(); });
afterEach(() => { vi.useRealTimers(); });

const shown = () => { const [word, meaning] = screen.getByRole('group').getAttribute('aria-label')!.split(' = '); return { word, meaning, matches: MEANINGS[word] === meaning }; };
const say = (matches: boolean) => fireEvent.click(screen.getByRole('button', { name: matches ? 'Match' : 'Not a match' }));

it('relaxed: says what the word means, takes a heart only for a wrong match, and saves once', async () => {
  render(<GameTestRouter><WordCatch /></GameTestRouter>);
  expect(screen.getByRole('button', { name: /Greetings, relaxed/ })).toBeInTheDocument();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Play' })); });
  let caught = 0, wrong = 0, streak = 0, best = 0, score = 0;
  for (let at = 0; wrong < 3; at++) {
    const { word, matches } = shown();
    // Right about most pairs, and wrong about every pair that doesn't match after the fourth.
    const answer = at < 4 ? matches : true;
    say(answer);
    say(!answer); // Too late: the pair has its answer
    const right = answer === matches;
    if (answer && right) { score += 100 + streak * 10; streak++; caught++; best = Math.max(best, streak); } else if (!right) { wrong++; streak = 0; }
    const means = `${word} means ${MEANINGS[word]}`;
    expect(screen.getByRole('status').textContent).toBe(`${right ? 'Right.' : 'Not quite.'} ${means}${means.endsWith('?') ? '' : '.'}`);
    expect(screen.getByRole('img', { name: `${3 - wrong} of 3 hearts left` })).toBeInTheDocument();
    const next = screen.getByRole('button', { name: wrong === 3 ? 'Finish' : 'Next pair' });
    expect(next).toHaveFocus();
    fireEvent.click(next);
    act(() => { vi.advanceTimersByTime(100); });
    if (wrong < 3) expect(screen.getByRole('button', { name: 'Match' })).toHaveFocus();
  }
  expect(mocks.save).toHaveBeenCalledOnce();
  const { missed, ...saved } = mocks.save.mock.calls[0][0];
  expect(missed).toHaveLength(screen.queryAllByRole('listitem').length);
  expect(saved).toEqual({
    client_attempt_id: expect.any(String), game_type: 'word_catch', mode: 'beginner', category_id: 'greetings', category_title: 'Test topic',
    score, moves: caught, pairs: best, time_seconds: expect.any(Number), stars: caught >= 20 ? 3 : caught >= 10 ? 2 : 1,
  });
  // The end page and the saved result tell the same story.
  const title = `${caught} ${caught === 1 ? 'word' : 'words'} caught`;
  expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
  expect(roundInWords(saved)).toBe(best > 1 ? `${title}, ${best} in a row at best` : title);
  if (best > 1) expect(screen.getByText(new RegExp(`${best} in a row at best`))).toBeInTheDocument();
});

it('fast: ends with the third heart, with the words that went wrong to hear again', async () => {
  render(<GameTestRouter><WordCatch /></GameTestRouter>);
  fireEvent.click(screen.getByRole('button', { name: /Change/ }));
  expect(screen.getByText('Three hearts. A wrong match costs one.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /^Fast/ }));
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Play' })); });
  vi.stubGlobal('requestAnimationFrame', () => 0); // Nothing flies away
  const random = vi.spyOn(Math, 'random').mockReturnValue(0.99); // No pair matches
  for (let wrong = 1; wrong <= 3; wrong++) {
    for (let time = 0; time < 40 && !screen.queryByRole('button', { name: /=/ }); time++) act(() => { vi.advanceTimersByTime(100); });
    fireEvent.click(screen.getAllByRole('button', { name: /=/ })[0]);
    if (wrong < 3) expect(screen.getByRole('status')).toHaveTextContent(/^Not quite\. W/);
  }
  random.mockRestore();
  vi.unstubAllGlobals();
  expect(mocks.save).toHaveBeenCalledOnce();
  expect(mocks.save.mock.calls[0][0]).toMatchObject({ score: 0, moves: 0, pairs: 0 });
  expect(screen.getByRole('heading', { name: '0 words caught' })).toBeInTheDocument();
  expect(within(screen.getByRole('region', { name: 'Words to hear again' })).getAllByRole('listitem').length).toBeGreaterThan(0);
});

it('fast: stops the clock and the pairs while paused', async () => {
  render(<GameTestRouter><WordCatch /></GameTestRouter>);
  fireEvent.click(screen.getByRole('button', { name: /Change/ }));
  fireEvent.click(screen.getByRole('button', { name: /^Fast/ }));
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Play' })); });
  for (let second = 0; second < 5; second++) act(() => { vi.advanceTimersByTime(1000); });
  expect(screen.getByText('55 seconds left')).toBeInTheDocument();
  const count = screen.getAllByRole('button', { name: /=/ }).length;
  fireEvent.click(screen.getByRole('button', { name: 'Pause game' }));
  expect(screen.getByRole('button', { name: 'Resume' })).toHaveFocus();
  act(() => { vi.advanceTimersByTime(90_000); });
  expect(screen.getByText('55 seconds left')).toBeInTheDocument();
  // The pairs behind the cover aren't read out, and can't be reached with a key.
  expect(screen.queryByRole('button', { name: /=/ })).not.toBeInTheDocument();
  const covered = screen.getAllByRole('button', { name: /=/, hidden: true });
  expect(covered).toHaveLength(count);
  for (const pair of covered) { expect(pair).toBeDisabled(); fireEvent.click(pair); }
  expect(screen.getByRole('status')).toBeEmptyDOMElement();
  expect(screen.getByRole('img', { name: '3 of 3 hearts left' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
  fireEvent.click(screen.getAllByRole('button', { name: /=/ })[0]);
  expect(screen.getByRole('status')).not.toBeEmptyDOMElement();
});
