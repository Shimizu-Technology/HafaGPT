import { render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { GameTestRouter } from '../test/GameTestRouter';
import { CulturalTrivia } from './CulturalTrivia';
import { FallingWords } from './FallingWords';
import { Hangman } from './Hangman';
import { MemoryMatch } from './MemoryMatch';
import { PicturePairs } from './PicturePairs';
import { SoundMatch } from './SoundMatch';
import { WordCatch } from './WordCatch';
import { WordScramble } from './WordScramble';

const mocks = vi.hoisted(() => ({ reserve: vi.fn(async () => ({ success: true })), list: { data: undefined as unknown, isLoading: false } }));
vi.mock('@clerk/clerk-react', () => ({ useUser: () => ({ isSignedIn: true, user: { id: 'learner' } }), useAuth: () => ({ isSignedIn: true, userId: 'learner', getToken: async () => null }) }));
vi.mock('../hooks/useVocabularyQuery', () => ({ useVocabularyCategories: () => mocks.list }));
vi.mock('../hooks/useFlashcardsQuery', () => ({ useDictionaryFlashcards: () => ({ data: { cards: Array.from({ length: 12 }, (_, at) => ({ front: `Word${'abcdefghijkl'[at]}`, back: `Meaning ${at}` })) }, isLoading: false }) }));
vi.mock('../hooks/useSpeech', () => ({ useSpeech: () => ({ speak: vi.fn(), stop: vi.fn(), isSpeaking: false }) }));
vi.mock('../hooks/useGamesQuery', () => ({ useSaveGameResult: () => ({ mutate: vi.fn(), reset: vi.fn() }) }));
vi.mock('../hooks/useSubscription', () => ({ useSubscription: () => ({ canUse: () => true, usage: {}, tryUse: mocks.reserve, reserveUse: mocks.reserve, getCount: () => 0, getLimit: () => 10 }) }));
beforeEach(() => { mocks.reserve.mockClear(); sessionStorage.clear(); mocks.list = { data: { categories: [{ id: 'first', title: 'First topic', word_count: 50 }, { id: 'sea', title: 'The sea', word_count: 50 }] }, isLoading: false }; });

const open = (Game: () => React.ReactNode, search: string) => render(<GameTestRouter initialEntries={[`/games/x${search}`]}><Game /></GameTestRouter>);
/** The row that says what is chosen. */
const chosen = () => screen.getByRole('button', { name: /Change/ });
const WORDS = [['Memory Match', MemoryMatch], ['Word Scramble', WordScramble], ['Word Guess', Hangman], ['Falling Words', FallingWords], ['Word Catch', WordCatch]] as const;

it.each([...WORDS.map(([name, Game]) => [name, Game, 'animals', 'Animals'] as const), ['Picture Pairs', PicturePairs, 'food', 'Food'], ['Sound Match', SoundMatch, 'food', 'Food'], ['Trivia', CulturalTrivia, 'history', 'History']] as const)(
  '%s opens at the topic of the address, and waits for Play', (_name, Game, id, topic) => {
    open(Game, `?play=${id}`);
    expect(chosen()).toHaveTextContent(topic);
    expect(screen.getByRole('button', { name: 'Play' })).toBeEnabled();
    expect(mocks.reserve).not.toHaveBeenCalled();
  });

it.each([...WORDS, ['Picture Pairs', PicturePairs], ['Sound Match', SoundMatch], ['Trivia', CulturalTrivia]] as const)('%s opens as always when it does not have the topic', (_name, Game) => {
  const usual = open(Game, '');
  const first = chosen().textContent;
  usual.unmount();
  open(Game, '?play=no-such-topic');
  expect(chosen().textContent).toBe(first);
  expect(screen.getByRole('button', { name: 'Play' })).toBeEnabled();
});

it.each(WORDS)('%s opens at a topic of the dictionary, or at its first one when that is gone', (_name, Game) => {
  const here = open(Game, '?play=sea&words=dictionary');
  expect(chosen()).toHaveTextContent(/The sea, .*dictionary/);
  here.unmount();
  open(Game, '?play=gone&words=dictionary');
  expect(chosen()).toHaveTextContent(/First topic, .*dictionary/);
});

it('waits for the topic’s name, which is saved with the result', () => {
  mocks.list = { data: undefined, isLoading: true };
  open(FallingWords, '?play=sea&words=dictionary');
  expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
  expect(screen.queryByText(/sea/)).not.toBeInTheDocument();
});
