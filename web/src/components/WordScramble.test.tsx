import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GameTestRouter } from '../test/GameTestRouter';
import { WordScramble } from './WordScramble';

const mocks = vi.hoisted(() => ({ save: vi.fn() }));
// Synthetic spelling fixtures exercise game mechanics, not language acceptance.
vi.mock('../data/defaultFlashcards', () => ({
  DEFAULT_FLASHCARD_DECKS: { greetings: { displayName: 'Test topic', cards: ["AB C'", 'EFG', 'HIJ', 'KLM', 'NOP', 'A PHRASE FAR TOO LONG'].map(front => ({ front, back: `Fixture ${front}` })) },
    colors: { displayName: 'Colors', cards: ['AB', 'CDE', 'FGH', 'IJK', 'LMN', 'OPQ'].map(front => ({ front, back: 'Orange' })) },
    family: { displayName: 'Glottal', cards: ["A'B", "C'D", "E'F", "G'H", "I'J"].map(front => ({ front, back: `Fixture ${front}` })) } },
}));
vi.mock('../data/conceptEvidence', () => ({ getCuratedConceptId: () => undefined }));
vi.mock('@clerk/clerk-react', () => ({ useUser: () => ({ isSignedIn: true }) }));
vi.mock('../hooks/useVocabularyQuery', () => ({ useVocabularyCategories: () => ({ data: { categories: [] } }) }));
vi.mock('../hooks/useFlashcardsQuery', () => ({ useDictionaryFlashcards: () => ({ data: null, isLoading: false }) }));
vi.mock('../hooks/useSpeech', () => ({ useSpeech: () => ({ speak: vi.fn(), stop: vi.fn(), isSpeaking: false }) }));
vi.mock('../hooks/useGamesQuery', () => ({ useSaveGameResult: () => ({ mutate: mocks.save, reset: vi.fn(), isPending: false, isError: false, isSuccess: true }) }));
vi.mock('../hooks/useSubscription', () => ({ useSubscription: () => ({ canUse: () => true, usage: {}, reserveUse: async () => ({ success: true }), getCount: () => 0, getLimit: () => 10 }) }));
vi.mock('./UpgradePrompt', () => ({ UpgradePrompt: () => null }));

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); mocks.save.mockReset(); });
afterEach(() => { vi.useRealTimers(); });

const answerNow = () => screen.getAllByRole('heading', { level: 2 })[0].textContent!.replace('Fixture ', '');
const tapLetters = (letters: string) => {
  for (const letter of letters) fireEvent.click(within(screen.getByRole('group', { name: 'Letters' })).getAllByRole('button', { name: letter === "'" ? /^Glottal stop/ : letter, pressed: false })[0]);
};

it.each([[0, 0, 1], [2, 225, 1], [5, 750, 3]])('saves %i right words as %i points, once', async (right, score, stars) => {
  render(<GameTestRouter><WordScramble /></GameTestRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  await screen.findByText('Word 1 of 5');
  vi.setSystemTime(Date.now() + 37_400);
  for (let at = 0; at < 5; at++) {
    const answer = answerNow();
    expect(answer).not.toContain('PHRASE');
    if (at < right) {
      tapLetters(answer.replace(' ', ''));
      fireEvent.click(screen.getByRole('button', { name: 'Check' }));
      expect(screen.getByText('Bunitu! You got it.')).toBeInTheDocument();
    } else if (at % 2) {
      fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
      expect(screen.getByText('The word is')).toBeInTheDocument();
    } else {
      tapLetters([...answer.replace(' ', '')].reverse().join(''));
      fireEvent.click(screen.getByRole('button', { name: 'Check' }));
      expect(screen.getByText('Not quite. The word is')).toBeInTheDocument();
    }
    const next = screen.getByRole('button', { name: at === 4 ? 'Finish' : 'Next word' });
    expect(next).toHaveFocus();
    fireEvent.click(next);
  }
  expect(screen.getByText(`${score} points, 0:37`)).toBeInTheDocument();
  expect(mocks.save).toHaveBeenCalledOnce();
  expect(mocks.save.mock.calls[0][0]).toEqual({
    client_attempt_id: expect.any(String), game_type: 'word_scramble', mode: 'beginner', category_id: 'greetings', category_title: 'Test topic', difficulty: 'medium',
    score, pairs: right, moves: 5, time_seconds: 37, stars, concept_ids: [],
  });
});

it('takes a keyboard, and gives a letter back', async () => {
  render(<GameTestRouter><WordScramble /></GameTestRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  await screen.findByText('Word 1 of 5');
  const letters = answerNow().replace(' ', '');
  for (const letter of letters.toLowerCase()) fireEvent.keyDown(window, { key: letter });
  fireEvent.click(screen.getByRole('button', { name: `Take back ${letters[0]}` }));
  fireEvent.keyDown(window, { key: 'Enter' }); // Not full: nothing is checked
  expect(screen.getByRole('button', { name: 'Skip' })).toBeVisible();
  while (screen.queryAllByRole('button', { name: /^Take back/ }).length) fireEvent.keyDown(window, { key: 'Backspace' });
  for (const letter of letters) fireEvent.keyDown(window, { key: letter });
  fireEvent.keyDown(window, { key: 'Enter' });
  expect(screen.getByText('Bunitu! You got it.')).toBeInTheDocument();
});

it('takes the curly apostrophe of a phone keyboard as the glottal stop', async () => {
  // Every word of this topic has one.
  render(<GameTestRouter initialEntries={['/games/scramble?topic=family&category=family&source=topic&return_to=%2Flearning%2Ffamily']}><WordScramble /></GameTestRouter>);
  await screen.findByText('Word 1 of 5');
  const typed = answerNow().toLowerCase().replace("'", '’');
  expect(typed).toContain('’');
  for (const letter of typed) fireEvent.keyDown(window, { key: letter });
  fireEvent.keyDown(window, { key: 'Enter' });
  expect(screen.getByText('Bunitu! You got it.')).toBeInTheDocument();
});

it('shows the color itself in Colors, not a picture of a palette', async () => {
  const { container } = render(<GameTestRouter initialEntries={['/games/scramble?topic=colors&category=colors&source=topic&return_to=%2Flearning%2Fcolors']}><WordScramble /></GameTestRouter>);
  await screen.findByText('Word 1 of 5');
  expect(container.querySelector('.word-picture rect')).toHaveAttribute('width', '76');
});
