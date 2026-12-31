import { GUIDED_DECKS } from '../data/guidedDecks';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, MemoryRouter, Route, RouterProvider, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FlashcardDeckList } from './FlashcardDeckList';
import { FlashcardViewer } from './FlashcardViewer';

const mocks = vi.hoisted(() => ({ dictionaryError: null as Error | null, userId: 'pr4-fixture-user', review: vi.fn(), refetch: vi.fn(), dictionary: {
  cards: [{ source_id: 'pr4-fixture', front: 'Fixture prompt', back: 'Fixture meaning', example: null }],
  category: { id: 'pr4-long-title', title: 'A very long family practice title that remains available to read in full on a phone' },
}, due: undefined as { total_due: number } | undefined, dueError: false, studied: { has_cards: true } as { has_cards: boolean } | undefined, progress: undefined as Record<string, { rated: number; remembered: number }> | undefined, saved: undefined as { decks: { id: string }[] } | undefined, savedError: false }));
vi.mock('@clerk/clerk-react', () => ({ useUser: () => ({ user: { id: mocks.userId } }), useAuth: () => ({ getToken: async () => 'token' }) }));
vi.mock('../hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));
vi.mock('../hooks/useFlashcardsQuery', () => ({ useDictionaryFlashcards: () => ({ data: mocks.dictionaryError ? undefined : mocks.dictionary, error: mocks.dictionaryError, isLoading: false, refetch: mocks.refetch }), useUserDecks: () => ({ data: mocks.saved, isError: mocks.savedError }) }));
vi.mock('../hooks/useVocabularyQuery', () => ({ useVocabularyCategories: () => ({ data: { categories: [], total_words: 100 } }) }));
vi.mock('../hooks/useStudyProgress', () => ({ useNextDays: () => ({ askAgain: vi.fn() }), useDeckProgress: () => mocks.progress, useLastQuizScores: () => undefined }));
vi.mock('../hooks/useSpacedRepetition', () => ({ useRecordReview: () => ({ mutateAsync: mocks.review, isPending: false }), useDueCards: () => ({ data: mocks.due, isError: mocks.dueError }), useSRSummary: (enabled = true) => ({ data: enabled ? mocks.studied : undefined, isError: enabled && !mocks.studied }) }));
vi.mock('../hooks/useSpeech', () => ({ useSpeech: () => ({ speak: vi.fn(), stop: vi.fn(), isSpeaking: false }) }));
vi.mock('./TTSDisclaimer', () => ({ TTSDisclaimer: () => null }));
vi.mock('./ContentTrustNote', () => ({ ContentTrustNote: () => null }));
function show(path: string) {
  return render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/flashcards" element={<FlashcardDeckList />} /><Route path="/flashcards/:topic" element={<FlashcardViewer />} /></Routes></MemoryRouter>);
}
const initialDictionary = mocks.dictionary;
const initialCards = initialDictionary.cards;
beforeEach(() => { vi.clearAllMocks(); sessionStorage.clear(); mocks.progress = undefined; mocks.studied = { has_cards: true }; mocks.dictionaryError = null; mocks.due = undefined; mocks.dueError = false; mocks.saved = undefined; mocks.savedError = false; mocks.userId = 'pr4-fixture-user'; mocks.dictionary = initialDictionary; mocks.dictionary.cards = initialCards; mocks.review.mockResolvedValue({}); });
afterEach(() => { vi.unstubAllGlobals(); });
it('offers Saved decks only to someone who has one', () => {
  mocks.saved = { decks: [] };
  const none = show('/flashcards');
  expect(screen.queryByRole('link', { name: 'Saved decks' })).not.toBeInTheDocument();
  none.unmount();
  mocks.saved = { decks: [{ id: 'one' }] };
  show('/flashcards');
  expect(screen.getByRole('link', { name: 'Saved decks' })).toHaveAttribute('href', '/flashcards/my-decks');
});
it('keeps the way to saved decks when nobody knows if there are any', () => {
  mocks.savedError = true;
  show('/flashcards');
  expect(screen.getByRole('link', { name: 'Saved decks' })).toBeInTheDocument();
});
it('names a deck tile with its parts apart', () => {
  show('/flashcards');
  // The words themselves need the spaces: some browsers join the parts of a name as they are written.
  expect(screen.getByRole('link', { name: /Greetings & Basics/ }).textContent?.trim()).toBe('Håfa Adai Greetings & Basics 14 cards Beginner');
});
it.each([
  [12, 'Review 12 due cards'],
  [1, 'Review 1 due card'],
])('offers the %i cards that are due', (total_due, name) => {
  mocks.due = { total_due };
  show('/flashcards');
  expect(screen.getByRole('link', { name })).toHaveAttribute('href', '/flashcards/review');
});
it('says when nothing is due, and keeps the way to reviews when the count is unknown', () => {
  mocks.due = { total_due: 0 };
  const none = show('/flashcards');
  expect(screen.getByText('No cards are due for review now.')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /Review/ })).not.toBeInTheDocument();
  none.unmount();
  mocks.due = undefined; mocks.dueError = true;
  show('/flashcards');
  expect(screen.getByRole('link', { name: 'Review due cards' })).toBeInTheDocument();
  expect(screen.queryByText(/No cards are due/)).not.toBeInTheDocument();
});
it('offers the next deck when nothing is due', () => {
  mocks.due = { total_due: 0 };
  mocks.progress = { 'curated:greetings': { rated: 14, remembered: 0 }, 'curated:numbers': { rated: 2, remembered: 2 } };
  const some = show('/flashcards');
  expect(screen.getByRole('link', { name: 'Start Family Members' })).toHaveAttribute('href', '/flashcards/family?type=curated');
  expect(screen.getByText('No cards are due now')).toBeInTheDocument();
  some.unmount();
  mocks.progress = Object.fromEntries(GUIDED_DECKS.map(deck => [`curated:${deck.topic}`, { rated: 1, remembered: 1 }]));
  show('/flashcards');
  expect(screen.queryByRole('link', { name: /^Start / })).not.toBeInTheDocument();
  expect(screen.getByText('No cards are due for review now.')).toBeInTheDocument();
});
it('gives someone who never studied a card a way to start', () => {
  mocks.due = { total_due: 0 }; mocks.studied = { has_cards: false };
  const fresh = show('/flashcards');
  expect(screen.getByRole('link', { name: 'Start with Greetings' })).toHaveAttribute('href', '/flashcards/greetings?type=curated');
  expect(screen.queryByText(/No cards are due/)).not.toBeInTheDocument();
  fresh.unmount();
  mocks.studied = undefined; // Nobody knows, so nobody is called new
  show('/flashcards');
  expect(screen.getByText('No cards are due for review now.')).toBeInTheDocument();
});
it('keeps the same random dictionary cards, and the place among them, through a reload', async () => {
  const two = [...initialCards, { source_id: 'second', front: 'Second prompt', back: 'Second meaning', example: null }];
  mocks.dictionary = { ...initialDictionary, cards: two };
  const before = show('/flashcards/pr4-long-title?type=dictionary');
  fireEvent.click(await screen.findByRole('button', { name: 'Next card' }));
  before.unmount();
  mocks.dictionary = { ...initialDictionary, cards: [{ source_id: 'other', front: 'Other prompt', back: 'Other meaning', example: null }] };
  const after = show('/flashcards/pr4-long-title?type=dictionary');
  fireEvent.click(await screen.findByRole('button', { name: 'Show the meaning of Second prompt' }));
  fireEvent.click(screen.getByRole('button', { name: 'Finish this deck' }));
  after.unmount();
  show('/flashcards/pr4-long-title?type=dictionary');
  expect(await screen.findByRole('button', { name: 'Show the meaning of Other prompt' })).toBeInTheDocument();
});
it.each(['curated', 'dictionary'])('preserves %s ratings without an ordinary create/save/manage promise', async type => {
  show(`/flashcards/greetings?type=${type}`);
  expect(screen.queryByRole('button', { name: /save.*(deck|set)/i })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Back to flashcard decks' })).toHaveAttribute('href', `/flashcards?source=${type}`);
  const prompt = type === 'curated' ? 'Håfa Adai' : 'Fixture prompt';
  fireEvent.click(await screen.findByRole('button', { name: `Show the meaning of ${prompt}` }));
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
  expect(await screen.findByRole('heading', { name: 'There are no cards here' })).toBeInTheDocument();
});

describe('the old address for sets that could grow', () => {
  function open(path: string) {
    const router = createMemoryRouter([{ path: '/flashcards/:topic', element: <FlashcardViewer /> }], { initialEntries: ['/flashcards', path], initialIndex: 1 });
    render(<RouterProvider router={router} />);
    return router;
  }

  it.each([
    ['a topic with a ready-made deck', 'greetings', 'curated', 'Håfa Adai'],
    ['a topic named like a part of every object', 'constructor', 'dictionary', 'Fixture prompt'],
    ['a topic only the dictionary has', 'pr4-long-title', 'dictionary', 'Fixture prompt'],
  ])('goes to the ordinary cards of %s', async (_, topic, type, prompt) => {
    const ask = vi.fn();
    vi.stubGlobal('fetch', ask);
    const router = open(`/flashcards/${topic}?type=custom&from=topic#card`);
    expect(await screen.findByRole('button', { name: `Show the meaning of ${prompt}` })).toBeInTheDocument();
    expect(router.state.location).toMatchObject({ pathname: `/flashcards/${topic}`, search: `?type=${type}&from=topic`, hash: '#card' });
    expect(router.state.historyAction).toBe('REPLACE'); // So Back doesn't come here again
    expect(screen.queryByRole('button', { name: /save/i })).not.toBeInTheDocument();
    for (let next; (next = screen.queryByRole('button', { name: /^(Next card|Finish this deck)$/ }));) fireEvent.click(next);
    expect(screen.getByRole('heading', { name: 'Deck finished' })).toBeInTheDocument();
    expect(ask).not.toHaveBeenCalled(); // No new cards are asked for near the end
  });
});

describe('when the dictionary does not answer', () => {
  it('uses the deck that comes with the site', async () => {
    mocks.dictionaryError = new Error('offline');
    show('/flashcards/greetings?type=dictionary');
    expect(await screen.findByText('Guided deck · Card 1 of 14')).toBeInTheDocument();
  });
  it('offers another try when the site has no deck of its own', async () => {
    mocks.dictionaryError = new Error('offline');
    show('/flashcards/nature?type=dictionary');
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(mocks.refetch).toHaveBeenCalledOnce();
  });
});

describe('asking for more dictionary cards', () => {
  it('keeps a rating that was not saved', async () => {
    mocks.review.mockRejectedValueOnce(new Error('offline'));
    mocks.refetch.mockResolvedValue({ data: { ...initialDictionary, cards: [{ source_id: 'new', front: 'New prompt', back: 'New meaning', example: null }] } });
    show('/flashcards/pr4-long-title?type=dictionary');
    fireEvent.click(await screen.findByRole('button', { name: 'Show the meaning of Fixture prompt' }));
    fireEvent.click(screen.getByRole('button', { name: /^Good/ }));
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Get new flashcards' }));
    await screen.findByRole('button', { name: 'Show the meaning of New prompt' });
    fireEvent.click(screen.getByRole('button', { name: '1 rating not saved. Save again' }));
    await waitFor(() => expect(mocks.review).toHaveBeenCalledTimes(2));
    expect(mocks.review.mock.calls[1]).toEqual(mocks.review.mock.calls[0]); // The old card, not the new one
  });
  const finish = async () => { show('/flashcards/pr4-long-title?type=dictionary'); fireEvent.click(await screen.findByRole('button', { name: 'Finish this deck' })); };
  it('starts on the new cards', async () => {
    mocks.refetch.mockResolvedValue({ data: { ...initialDictionary, cards: [{ source_id: 'new', front: 'New prompt', back: 'New meaning', example: null }] } });
    await finish();
    fireEvent.click(screen.getByRole('button', { name: 'Load more cards' }));
    expect(await screen.findByRole('button', { name: 'Show the meaning of New prompt' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Finish this deck' }));
    expect(screen.getByText('2 cards this session.')).toBeInTheDocument();
  });
  it('says so when they do not come', async () => {
    mocks.refetch.mockResolvedValue({ data: initialDictionary, isError: true });
    await finish();
    fireEvent.click(screen.getByRole('button', { name: 'Load more cards' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('More cards did not load.');
    expect(screen.getByRole('heading', { name: 'Deck finished' })).toBeInTheDocument();
  });
});
