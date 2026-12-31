import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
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

vi.mock('../hooks/useSpeech', () => ({ useSpeech: () => ({ speak: vi.fn(), openPlayer: vi.fn(), stop: vi.fn(), preload: vi.fn(), isSpeaking: false, speechError: null }) }));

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
