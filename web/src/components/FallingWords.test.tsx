import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GameTestRouter } from '../test/GameTestRouter';
import { FallingWords } from './FallingWords';

const mocks = vi.hoisted(() => ({ save: vi.fn() }));
// Synthetic words: this is about the game, not the language.
const MEANINGS: Record<string, string> = { WA: 'Apple', WB: 'River', WC: 'Window', WD: 'Cousin', WE: 'Thunder' };
vi.mock('../data/defaultFlashcards', () => ({
  DEFAULT_FLASHCARD_DECKS: { greetings: { displayName: 'Test topic', cards: [['WA', 'Apple'], ['WB', 'River'], ['WC', 'Window'], ['WD', 'Cousin'], ['WE', 'Thunder']].map(([front, back]) => ({ front, back })) } },
}));
vi.mock('../data/conceptEvidence', () => ({ getCuratedConceptId: () => undefined }));
vi.mock('@clerk/clerk-react', () => ({ useUser: () => ({ isSignedIn: true }) }));
vi.mock('../hooks/useVocabularyQuery', () => ({ useVocabularyCategories: () => ({ data: { categories: [] } }) }));
vi.mock('../hooks/useFlashcardsQuery', () => ({ useDictionaryFlashcards: () => ({ data: null, isLoading: false }) }));
vi.mock('../hooks/useSpeech', () => ({ useSpeech: () => ({ speak: vi.fn(), stop: vi.fn(), isSpeaking: false }) }));
vi.mock('../hooks/useGamesQuery', () => ({ useSaveGameResult: () => ({ mutate: mocks.save, reset: vi.fn(), isPending: false, isError: false, isSuccess: true }) }));
vi.mock('../hooks/useSubscription', () => ({ useSubscription: () => ({ canUse: () => true, usage: {}, reserveUse: async () => ({ success: true }), getCount: () => 0, getLimit: () => 10 }) }));
vi.mock('./UpgradePrompt', () => ({ UpgradePrompt: () => null }));

beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} }); mocks.save.mockReset(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

const word = () => screen.getByRole('heading', { level: 2 }).textContent!;
const choices = () => within(screen.getByRole('group', { name: /^What does/ })).getAllByRole('button');
const pick = (right: boolean) => fireEvent.click(choices().find(one => (one.textContent === MEANINGS[word()]) === right)!);
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
const play = async (fast = false) => {
  render(<GameTestRouter><FallingWords /></GameTestRouter>);
  if (fast) { fireEvent.click(screen.getByRole('button', { name: /Change/ })); fireEvent.click(screen.getByRole('button', { name: /^Fast/ })); }
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Play' })); });
};

it('says what a word means after a wrong choice, and saves the round once', async () => {
  await play();
  pick(true);
  expect(screen.getByText('Bunitu!')).toBeInTheDocument();
  for (let miss = 0; miss < 3; miss++) {
    fireEvent.click(screen.getByRole('button', { name: 'Next word' }));
    wait(1000);
    const missed = word();
    pick(false);
    expect(screen.getByRole('status')).toHaveTextContent(`Not quite. ${missed} means ${MEANINGS[missed]}.`);
    expect(screen.getByRole('img', { name: `${2 - miss} of 3 hearts left` })).toBeInTheDocument();
    pick(true); // Too late: the word has its answer
  }
  const finish = screen.getByRole('button', { name: 'Finish' });
  expect(finish).toHaveFocus();
  expect(mocks.save).not.toHaveBeenCalled();
  fireEvent.click(finish);
  expect(mocks.save).toHaveBeenCalledOnce();
  const { missed, ...saved } = mocks.save.mock.calls[0][0];
  expect(missed).toHaveLength(3);
  expect(saved).toEqual({
    client_attempt_id: expect.any(String), game_type: 'falling_words', mode: 'beginner', category_id: 'greetings', category_title: 'Test topic',
    score: 100, moves: 1, pairs: 1, time_seconds: 3, stars: 1,
  });
  expect(screen.getByRole('heading', { name: '1 of 4 right' })).toBeInTheDocument();
  expect(within(screen.getByRole('region', { name: 'Words to hear again' })).getAllByRole('listitem')).toHaveLength(3);
});

it('lets a word land after about nine and a half seconds, and forgives a tap that came just as it landed', async () => {
  await play(true);
  wait(9000);
  expect(screen.queryByRole('button', { name: 'Next word' })).not.toBeInTheDocument();
  wait(1000);
  expect(screen.getByRole('status')).toHaveTextContent('It landed.');
  const landed = word();
  const next = screen.getByRole('button', { name: 'Next word' });
  wait(500);
  fireEvent.click(next);
  expect(word()).not.toBe(landed);
  for (let time = 0; time < 12_000 && !screen.queryByText(/^It landed/, { selector: 'p:not([role])' }); time += 16) wait(16);
  const second = word();
  fireEvent.click(screen.getByRole('button', { name: 'Next word' }));
  expect(word()).toBe(second);
});

it('stops the word and the clock while paused, and gives the choices back', async () => {
  await play(true);
  wait(4000);
  fireEvent.click(screen.getByRole('button', { name: 'Pause game' }));
  expect(screen.getByRole('button', { name: 'Resume' })).toHaveFocus();
  wait(60_000);
  expect(screen.queryByRole('heading', { level: 2 })).not.toBeInTheDocument(); // Covered, so not read out either
  choices().forEach(choice => fireEvent.click(choice));
  expect(screen.queryByRole('button', { name: 'Next word' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
  wait(20);
  expect(choices()[0]).toHaveFocus();
  wait(4000);
  expect(screen.queryByRole('button', { name: 'Next word' })).not.toBeInTheDocument();
  pick(true);
  expect(screen.getByRole('button', { name: 'Next word' })).toHaveFocus();
});

it('pauses a falling word when the page is hidden', async () => {
  const hide = () => act(() => { document.dispatchEvent(new Event('visibilitychange')); });
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  await play(true);
  hide();
  expect(screen.getByText('Paused')).toBeInTheDocument();
  screen.getByRole('button', { name: 'Resume' });
});
