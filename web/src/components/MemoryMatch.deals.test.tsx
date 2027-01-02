import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GameTestRouter as MemoryRouter } from '../test/GameTestRouter';
import { MemoryMatch } from './MemoryMatch';

// Eight pairs can be made here, but only without the second "eighty" and the second word for "two".
const cards = [
  { front: 'ochenta', back: 'eighty' }, { front: 'gualu na fulu', back: 'Eighty' }, { front: 'dos', back: 'two' },
  { front: 'hugua', back: 'two; also a pair' }, { front: 'tres', back: 'three' }, { front: 'kuåttro', back: 'four' },
  { front: 'sinku', back: 'five' }, { front: 'sais', back: 'six' }, { front: 'sietti', back: 'seven' }, { front: 'ocho', back: 'eight' },
];

vi.mock('@clerk/clerk-react', () => ({ useUser: () => ({ isSignedIn: false, isLoaded: true, user: undefined }) }));
vi.mock('../hooks/useGamesQuery', () => ({ useSaveGameResult: () => ({ mutate: vi.fn(), reset: vi.fn() }) }));
vi.mock('../hooks/useSubscription', () => ({
  useSubscription: () => ({ canUse: () => true, tryUse: async () => true, reserveUse: async () => ({ success: true }), getCount: () => 0, getLimit: () => 10 }),
}));
vi.mock('../hooks/useVocabularyQuery', () => ({
  useVocabularyCategories: () => ({ data: { categories: [{ id: 'numbers', title: 'Numbers', word_count: 40 }] }, isLoading: false }),
}));
vi.mock('../hooks/useFlashcardsQuery', () => ({ useDictionaryFlashcards: () => ({ data: { cards }, isLoading: false }) }));

const sound = vi.hoisted(() => ({ speak: vi.fn(), speakRecorded: vi.fn(), openPlayer: vi.fn() }));
vi.mock('../hooks/useSpeech', () => ({ useSpeech: () => ({ ...sound, stop: vi.fn(), isSpeaking: false, speechError: null }) }));

beforeEach(() => vi.clearAllMocks());

describe('a dictionary matching game', () => {
  it('deals no two tiles that say the same thing', async () => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    render(<MemoryRouter initialEntries={['/games/memory']}><MemoryMatch /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: /Change/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Dictionary words' }));
    fireEvent.click(screen.getByRole('button', { name: 'Numbers' }));
    fireEvent.click(screen.getByRole('button', { name: '8 pairs' }));
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));

    const tiles = () => within(screen.getByRole('list', { name: 'Cards' })).getAllByRole('button');
    await waitFor(() => expect(tiles()).toHaveLength(16));
    const texts = Array.from({ length: 16 }, (_, at) => { fireEvent.click(tiles()[at]); return tiles()[at].getAttribute('aria-label')!.replace(', found', ''); });
    const meanings = texts.filter(text => cards.some(card => card.back === text)).map(text => text.toLowerCase().split(';')[0]);
    expect(meanings.sort()).toEqual(['eight', 'eighty', 'five', 'four', 'seven', 'six', 'three', 'two']);
  });
});

it('opens the player in the tap on a card, because a lesson starts the game without a tap', async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  render(<MemoryRouter initialEntries={['/games/memory?topic=greetings&category=greetings&source=lesson&return_to=%2Flearning']}><MemoryMatch /></MemoryRouter>);
  const tiles = await screen.findAllByRole('button', { name: /face down/ });
  expect(sound.openPlayer).not.toHaveBeenCalled();
  tiles.slice(0, 5).forEach(tile => fireEvent.click(tile)); // Of five cards, at least one is in Chamorro
  expect(sound.speakRecorded).toHaveBeenCalled();
  expect(sound.openPlayer.mock.invocationCallOrder[0]).toBeLessThan(sound.speakRecorded.mock.invocationCallOrder[0]);
  // A card asks for its recording only. Any other voice can cost money, so it takes a tap on the word.
  expect(sound.speak).not.toHaveBeenCalled();
  // Every card in turn, because the first three can all be English.
  for (const tile of tiles) if (!screen.queryByRole('button', { name: /^Hear / })) fireEvent.click(tile);
  fireEvent.click(screen.getByRole('button', { name: /^Hear / }));
  expect(sound.speak).toHaveBeenCalledOnce();
});
