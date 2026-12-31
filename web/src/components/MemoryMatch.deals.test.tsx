import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
vi.mock('../hooks/useGamesQuery', () => ({ useSaveGameResult: () => ({ mutateAsync: vi.fn() }) }));
vi.mock('../hooks/useSubscription', () => ({
  useSubscription: () => ({ canUse: () => true, tryUse: async () => true, reserveUse: async () => ({ success: true }), getCount: () => 0, getLimit: () => 10 }),
}));
vi.mock('../hooks/useVocabularyQuery', () => ({
  useVocabularyCategories: () => ({ data: { categories: [{ id: 'numbers', title: 'Numbers' }] }, isLoading: false }),
}));
vi.mock('../hooks/useFlashcardsQuery', () => ({ useDictionaryFlashcards: () => ({ data: { cards }, isLoading: false }) }));

vi.mock('../hooks/useGameTimers', () => ({ useGameTimers: () => ({ schedule: (done: () => void) => done(), clear: () => undefined }) }));

describe('a dictionary matching game', () => {
  it('deals no two tiles that say the same thing', async () => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    render(<MemoryRouter initialEntries={['/games/memory']}><MemoryMatch /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: /^Challenge Dictionary/ }));
    fireEvent.click(screen.getByRole('button', { name: /Numbers/ }));
    fireEvent.click(screen.getByRole('button', { name: /hard ?8 pairs/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));

    const tiles = () => screen.getAllByRole('button', { name: /^Reveal memory card$|card: / });
    await waitFor(() => expect(tiles()).toHaveLength(16));
    const meanings: string[] = [];
    for (let tile = 0; tile < 16; tile += 2) {
      fireEvent.click(tiles()[tile]);
      fireEvent.click(tiles()[tile + 1]);
      for (const shown of [tiles()[tile], tiles()[tile + 1]]) {
        const [, meaning] = shown.getAttribute('aria-label')!.match(/^English card: (.*?)(?:, matched)?$/) ?? [];
        if (meaning) meanings.push(meaning.toLowerCase().split(';')[0]);
      }
      const next = screen.queryByRole('button', { name: /^Next/ });
      if (next) fireEvent.click(next);
    }
    expect(meanings.sort()).toEqual(['eight', 'eighty', 'five', 'four', 'seven', 'six', 'three', 'two']);
  });
});
