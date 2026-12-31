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

describe('a dictionary matching game', () => {
  it('deals no two tiles that say the same thing', async () => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    render(<MemoryRouter initialEntries={['/games/memory']}><MemoryMatch /></MemoryRouter>);
    fireEvent.click(screen.getByRole('button', { name: /^Challenge Full/ }));
    fireEvent.click(screen.getByRole('button', { name: /Numbers/ }));
    fireEvent.click(screen.getByRole('button', { name: /hard ?8 pairs/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Start Game' }));

    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Reveal memory card' })).toHaveLength(16));
    const text = document.body.textContent!;
    expect(text.match(/eighty/gi)).toHaveLength(1);
    expect(text).not.toContain('hugua');
  });
});
