import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { wordleWords } from '../lib/gameLetters';
import { GameTestRouter as MemoryRouter } from '../test/GameTestRouter';
import topics from '../test/wordleTopics.json';
import { ChamorroWordle } from './ChamorroWordle';

const storage = vi.hoisted(() => ({ get: vi.fn(() => null), set: vi.fn(), remove: vi.fn() }));
const query = vi.hoisted(() => ({ isLoading: false, fail: false }));

vi.mock('@clerk/clerk-react', () => ({ useUser: () => ({ isSignedIn: false, isLoaded: true, user: undefined }) }));
vi.mock('../hooks/useGamesQuery', () => ({ useSaveGameResult: () => ({ mutate: vi.fn(), reset: vi.fn() }) }));
vi.mock('../hooks/useSubscription', () => ({
  useSubscription: () => ({ canUse: () => true, tryUse: async () => true, reserveUse: async () => ({ success: true }), getCount: () => 0, getLimit: () => 10 }),
}));
vi.mock('../hooks/useVocabularyQuery', async () => {
  const { default: pools } = await import('../test/wordleTopics.json');
  return { useVocabularyCategories: () => ({ data: { categories: Object.keys(pools).map(id => ({ id, title: `Topic ${id}` })) } }) };
});
vi.mock('../hooks/useFlashcardsQuery', async () => {
  const { default: pools } = await import('../test/wordleTopics.json');
  const cards = Object.fromEntries(Object.entries(pools).map(([id, words]) => [id, { cards: words.map(front => ({ front, back: 'meaning' })) }]));
  return {
    useDictionaryFlashcards: (id: string, _count: number, _shuffle: boolean, enabled: boolean) => ({
      data: enabled && !query.isLoading && !query.fail ? cards[id] : undefined,
      isLoading: query.isLoading,
    }),
  };
});
vi.mock('../lib/browserStorage', () => ({ browserStorage: storage }));

const LEVELS = [['4 letters', 4], ['5 letters', 5], ['6 letters', 6]] as const;
const start = () => screen.getByRole('button', { name: 'Play' });

function open(mode: 'Everyday words' | 'Dictionary words', topic?: string) {
  const view = render(<MemoryRouter initialEntries={['/games/wordle']}><ChamorroWordle /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: /Change$/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Practice' }));
  fireEvent.click(screen.getByRole('button', { name: mode }));
  if (topic) fireEvent.click(screen.getByRole('button', { name: `Topic ${topic}` }));
  return view;
}

/** Start the offered level and win it with only the on-screen keys. */
async function playToTheEnd(length: number) {
  fireEvent.click(start());
  await waitFor(() => expect(storage.set).toHaveBeenCalled());
  const { targetWord } = JSON.parse(storage.set.mock.lastCall![1]);
  expect(targetWord.word).toHaveLength(length);
  for (const letter of targetWord.word) fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${letter}, `) }));
  fireEvent.click(screen.getByRole('button', { name: 'Submit guess' }));
  await waitFor(() => expect(screen.queryByLabelText('Type your guess')).not.toBeInTheDocument());
}

describe('every Wordle choice', () => {
  beforeEach(() => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    storage.set.mockReset();
    query.isLoading = false;
    query.fail = false;
  });

  const choices = [
    ...LEVELS.map(([level, length]) => ({ mode: 'Everyday words' as const, topic: undefined, level, length })),
    ...Object.keys(topics).flatMap(topic => LEVELS.map(([level, length]) => ({ mode: 'Dictionary words' as const, topic, level, length }))),
  ];

  it.each(choices)('$mode $topic $level can be played, or is not offered', async ({ mode, topic, level, length }) => {
    open(mode, topic);
    const button = screen.getByRole('button', { name: level });
    const words = topic ? wordleWords(topics[topic as keyof typeof topics].map(word => ({ word })), length) : undefined;
    if (words && !words.length) {
      expect(button).toBeDisabled();
      expect(button).toHaveAttribute('aria-pressed', 'false');
      return;
    }
    expect(button).toBeEnabled();
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    await playToTheEnd(length);
  }, 15_000);

  it.each(Object.keys(topics))('%s always has a level ready to start', topic => {
    open('Dictionary words', topic);
    expect(LEVELS.filter(([level]) => screen.getByRole('button', { name: level }).getAttribute('aria-pressed') === 'true')).toHaveLength(1);
    expect(start()).toBeEnabled();
  });

  it('never picks a word with a letter the keyboard lacks', () => {
    expect(wordleWords([{ word: 'miyón' }, { word: 'sinku' }, { word: 'a-b c' }], 5)).toEqual([{ word: 'sinku' }]);
  });

  it('says why it cannot start while words load or when none came', () => {
    query.isLoading = true;
    const loading = open('Dictionary words');
    expect(screen.getByText('Loading words…')).toBeInTheDocument();
    expect(start()).toBeDisabled();
    loading.unmount();
    query.isLoading = false;
    query.fail = true;
    open('Dictionary words');
    expect(screen.getByText(/no words to play for this topic/)).toBeInTheDocument();
    expect(start()).toBeDisabled();
  });

  it('goes back to the start, which says why, when a kept round ends before its words are here', async () => {
    query.fail = true;
    storage.get.mockImplementation(((key: string) => (key.includes('resume') ? JSON.stringify({
      targetWord: { word: 'TASI', meaning: 'meaning' }, guesses: [], currentGuess: 'TASI',
      gameMode: 'practice', difficulty: 'easy', wordMode: 'challenge', category: 'greetings',
    }) : null)) as never);
    render(<MemoryRouter initialEntries={['/games/wordle']}><ChamorroWordle /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: 'Submit guess' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Finish' }));
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }));
    expect(screen.getByText(/no words to play for this topic/)).toBeInTheDocument();
    storage.get.mockImplementation(() => null);
  });

  it('has a list of topics only for dictionary words', () => {
    open('Everyday words');
    expect(screen.queryByRole('list', { name: 'Topics' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Dictionary words' }));
    expect(screen.getByRole('list', { name: 'Topics' })).toBeInTheDocument();
  });
});
