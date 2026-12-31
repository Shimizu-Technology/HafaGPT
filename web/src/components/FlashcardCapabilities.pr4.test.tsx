import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, MemoryRouter, Route, RouterProvider, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FlashcardDeckList } from './FlashcardDeckList';
import { FlashcardViewer } from './FlashcardViewer';

const mocks = vi.hoisted(() => ({ dictionaryError: null as Error | null, userId: 'pr4-fixture-user', review: vi.fn(), refetch: vi.fn(), dictionary: {
  cards: [{ source_id: 'pr4-fixture', front: 'Fixture prompt', back: 'Fixture meaning', example: null }],
  category: { id: 'pr4-long-title', title: 'A very long family practice title that remains available to read in full on a phone' },
} }));
vi.mock('@clerk/clerk-react', () => ({ useUser: () => ({ user: { id: mocks.userId } }), useAuth: () => ({ getToken: async () => 'token' }) }));
vi.mock('../hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));
vi.mock('../hooks/useFlashcardsQuery', () => ({ useDictionaryFlashcards: () => ({ data: mocks.dictionary, error: mocks.dictionaryError, isLoading: false, refetch: mocks.refetch }) }));
vi.mock('../hooks/useVocabularyQuery', () => ({ useVocabularyCategories: () => ({ data: { categories: [], total_words: 100 } }) }));
vi.mock('../hooks/useSpacedRepetition', () => ({ useRecordReview: () => ({ mutateAsync: mocks.review, isPending: false }) }));
vi.mock('./TTSDisclaimer', () => ({ TTSDisclaimer: () => null }));
vi.mock('./ContentTrustNote', () => ({ ContentTrustNote: () => null }));
vi.mock('./Flashcard', () => ({ Flashcard: ({ front, onFlip }: {front: string; onFlip: (value: boolean) => void}) => <button onClick={() => onFlip(true)}>{front}</button> }));
function show(path: string) {
  return render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/flashcards" element={<FlashcardDeckList />} /><Route path="/flashcards/:topic" element={<FlashcardViewer />} /></Routes></MemoryRouter>);
}
const initialDictionary = mocks.dictionary;
const initialCards = initialDictionary.cards;
beforeEach(() => { vi.clearAllMocks(); mocks.dictionaryError = null; mocks.userId = 'pr4-fixture-user'; mocks.dictionary = initialDictionary; mocks.dictionary.cards = initialCards; mocks.review.mockResolvedValue({}); });
afterEach(() => { vi.unstubAllGlobals(); });
it('offers a visibly named Saved decks destination outside the cramped header', () => {
  show('/flashcards');
  const link = screen.getByRole('link', { name: 'Saved decks' });
  expect(link).toHaveAttribute('href', '/flashcards/my-decks');
  expect(link.closest('header')).toBeNull();
  expect(link).not.toHaveClass('hidden');
  expect(screen.getByText('Open decks already saved to your account.')).toBeInTheDocument();
});
it.each(['curated', 'dictionary'])('preserves %s ratings without an ordinary create/save/manage promise', async type => {
  show(`/flashcards/greetings?type=${type}`);
  expect(screen.queryByRole('button', { name: /save.*(deck|set)/i })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Back to flashcard decks' })).toHaveAttribute('href', `/flashcards?source=${type}`);
  const prompt = type === 'curated' ? /Håfa Adai/i : 'Fixture prompt';
  fireEvent.click(await screen.findByRole('button', { name: prompt }));
  fireEvent.click(screen.getByRole('button', { name: 'Good I remembered' }));
  await waitFor(() => expect(mocks.review).toHaveBeenCalledOnce());
});
it('provides the full dictionary title once, in the wrapping page heading', async () => {
  show('/flashcards/pr4-long-title?type=dictionary');
  const title = await screen.findByRole('heading', { level: 1, name: mocks.dictionary.category.title });
  expect(screen.getAllByRole('heading', { name: mocks.dictionary.category.title })).toHaveLength(1);
  expect(title).toHaveClass('break-words');
  expect(title).not.toHaveClass('truncate');
});

it('says there are no cards for a topic named like a part of every object', async () => {
  show('/flashcards/constructor?type=curated');
  expect(await screen.findByText(/No curated cards found/)).toBeInTheDocument();
});

describe('the old address for sets that could grow', () => {
  function open(path: string) {
    const router = createMemoryRouter([{ path: '/flashcards/:topic', element: <FlashcardViewer /> }], { initialEntries: ['/flashcards', path], initialIndex: 1 });
    render(<RouterProvider router={router} />);
    return router;
  }

  it.each([
    ['a topic with a ready-made deck', 'greetings', 'curated', /Håfa Adai/i],
    ['a topic named like a part of every object', 'constructor', 'dictionary', 'Fixture prompt'],
    ['a topic only the dictionary has', 'pr4-long-title', 'dictionary', 'Fixture prompt'],
  ])('goes to the ordinary cards of %s', async (_, topic, type, prompt) => {
    const ask = vi.fn();
    vi.stubGlobal('fetch', ask);
    const router = open(`/flashcards/${topic}?type=custom&from=topic#card`);
    expect(await screen.findByRole('button', { name: prompt })).toBeInTheDocument();
    expect(router.state.location).toMatchObject({ pathname: `/flashcards/${topic}`, search: `?type=${type}&from=topic`, hash: '#card' });
    expect(router.state.historyAction).toBe('REPLACE'); // So Back doesn't come here again
    expect(screen.queryByRole('button', { name: /save/i })).not.toBeInTheDocument();
    for (let next = screen.getByRole('button', { name: 'Next flashcard' }); !next.hasAttribute('disabled');) fireEvent.click(next);
    expect(ask).not.toHaveBeenCalled(); // No new cards are asked for near the end
  });
});
