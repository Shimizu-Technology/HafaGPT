import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { DEFAULT_FLASHCARD_DECKS } from '../data/defaultFlashcards';
import { GUESS_LETTERS } from '../lib/wordGuess';
import { GameTestRouter } from '../test/GameTestRouter';
import { Hangman } from './Hangman';

const mocks = vi.hoisted(() => ({ save: vi.fn() }));
vi.mock('@clerk/clerk-react', () => ({ useUser: () => ({ isSignedIn: true }) }));
vi.mock('../hooks/useSubscription', () => ({ useSubscription: () => ({ canUse: () => true, usage: {}, reserveUse: async () => ({ success: true }), getCount: () => 3, getLimit: () => 10 }) }));
vi.mock('../hooks/useVocabularyQuery', () => ({ useVocabularyCategories: () => ({ data: { categories: [{ id: 'family', title: 'Family', word_count: 40 }] } }) }));
vi.mock('../hooks/useFlashcardsQuery', () => ({ useDictionaryFlashcards: () => ({ data: { cards: [] }, isLoading: false }) }));
vi.mock('../hooks/useSpeech', () => ({ useSpeech: () => ({ speak: vi.fn(), stop: vi.fn(), isSpeaking: false }) }));
vi.mock('../hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));
vi.mock('./UpgradePrompt', () => ({ UpgradePrompt: () => null }));
vi.mock('../hooks/useGamesQuery', async () => {
  const { useState } = await import('react');
  return { useSaveGameResult: () => {
    const [done, setDone] = useState(false);
    return { mutate: (result: unknown) => { mocks.save(result); setDone(true); }, reset: () => setDone(false), isPending: false, isError: false, isSuccess: done };
  } };
});
beforeEach(() => vi.resetAllMocks());

const key = (letter: string, more = {}) => fireEvent.keyDown(window, { key: letter, ...more });
const wordNow = () => {
  const meaning = screen.getAllByRole('heading', { level: 2 })[0].textContent;
  return DEFAULT_FLASHCARD_DECKS.numbers.cards.find(card => card.back === meaning)!.front;
};

it('finds a word by keyboard, goes on after one that isn’t found, and saves the game once as before', async () => {
  render(<GameTestRouter><Hangman /></GameTestRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  await screen.findByText(/^Word 1 of/);

  const first = wordNow();
  key('q'); // Not a Chamorro letter: costs nothing
  key(first[0], { metaKey: true });
  expect(screen.getByText('6 tries left')).toBeInTheDocument();
  for (const letter of new Set(first.toLowerCase())) key(letter);
  expect(screen.getByText('Bunitu! You found it.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Next word' })).toHaveFocus();
  fireEvent.click(screen.getByRole('button', { name: 'Next word' }));

  const second = wordNow();
  for (const letter of GUESS_LETTERS.filter(sign => !second.toUpperCase().includes(sign)).slice(0, 6)) fireEvent.click(screen.getByRole('button', { name: letter === "'" ? /^Glottal stop/ : letter }));
  expect(screen.getByText('Not this time. The word is')).toBeInTheDocument();
  expect(mocks.save).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Next word' }));
  for (let at = 3; at <= 10; at += 1) {
    expect(screen.getByText(`Word ${at} of 10`)).toBeInTheDocument();
    for (const letter of new Set(wordNow().toLowerCase())) key(letter);
    fireEvent.click(screen.getByRole('button', { name: at < 10 ? 'Next word' : 'Finish' }));
  }
  expect(screen.getByRole('heading', { name: '9 of 10 words found' })).toHaveFocus();
  expect(screen.getByText('Every 2 right answers open a petal.')).toBeInTheDocument();
  // The one that wasn't found comes first among the words to hear again.
  expect(within(screen.getByRole('region', { name: 'Words to hear again' })).getAllByRole('listitem')[0]).toHaveTextContent(second);
  expect(mocks.save).toHaveBeenCalledOnce();
  expect(mocks.save.mock.calls[0][0]).toEqual({
    client_attempt_id: expect.any(String), game_type: 'hangman', mode: 'beginner', category_id: 'numbers', category_title: 'Numbers', difficulty: 'medium', score: 6300, moves: 10, pairs: 9, stars: 3, missed: [expect.objectContaining({ chamorro: second })],
  });
});

it('says why a topic can’t start', () => {
  render(<GameTestRouter><Hangman /></GameTestRouter>);
  fireEvent.click(screen.getByRole('button', { name: /Change/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Dictionary words' }));
  expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
  expect(screen.getByText('This topic has too few words for this game.')).toBeInTheDocument();
});

it('takes the curly apostrophe of a phone keyboard as the glottal stop', async () => {
  render(<GameTestRouter><Hangman /></GameTestRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  await screen.findByText(/^Word 1 of/);
  key('’');
  expect(screen.getByRole('button', { name: /^Glottal stop.*in the word/ })).toHaveAttribute('aria-disabled', 'true');
});
