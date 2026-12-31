import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotFoundError } from '../lib/readState';
import { MyDecks } from './MyDecks';
import { SavedDeckViewer } from './SavedDeckViewer';

const accountMocks = vi.hoisted(() => ({
  decksError: false,
  deckError: false as boolean | Error,
  dueError: false,
  refetchDecks: vi.fn(),
  refetchDeck: vi.fn(),
  reviewCard: vi.fn(),
  due: undefined as { due_cards: { deck_id: string }[]; total_due: number } | undefined,
}));

vi.mock('@clerk/clerk-react', () => ({
  useUser: () => ({ user: { id: 'user-1' }, isLoaded: true }),
}));

vi.mock('../hooks/useTheme', () => ({
  useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }),
}));

vi.mock('../hooks/useFlashcardsQuery', () => ({
  useUserDecks: () => ({
    data: accountMocks.decksError ? undefined : {
      decks: [
        {
          id: 'deck-1',
          title: 'Family words',
          topic: 'family-words',
          card_type: 'custom',
          total_cards: 10,
          cards_reviewed: 6,
          cards_due: 3,
          created_at: '2026-08-01T00:00:00Z',
        },
      ],
    },
    isLoading: false,
    isError: accountMocks.decksError,
    refetch: accountMocks.refetchDecks,
  }),
  useDeckCards: (deckId: string) => {
    const isSecondDeck = deckId === 'deck-2';
    return {
      data: accountMocks.deckError ? undefined : {
        deck_id: deckId,
        title: isSecondDeck ? 'Greetings' : 'Family words',
        topic: isSecondDeck ? 'greetings' : 'family-words',
        cards: isSecondDeck
          ? [
            {
              id: 'card-3',
              front: 'Håfa adai',
              back: 'Hello',
              pronunciation: null,
              example: null,
              progress: null,
            },
          ]
          : [
            {
              id: 'card-1',
              front: 'nåna',
              back: 'mother',
              pronunciation: null,
              example: null,
              progress: { times_reviewed: 2, last_reviewed: '2026-08-19T00:00:00Z' },
            },
            {
              id: 'card-2',
              front: 'tåta',
              back: 'father',
              pronunciation: null,
              example: null,
              progress: null,
            },
          ],
      },
      isLoading: false,
      isError: Boolean(accountMocks.deckError),
      error: accountMocks.deckError || null,
      refetch: accountMocks.refetchDeck,
    };
  },
  useReviewCard: () => ({
    isPending: false,
    mutateAsync: accountMocks.reviewCard,
  }),
}));

// What /flashcards and the review page count from
vi.mock('../hooks/useStudyProgress', () => ({ useNextDays: () => ({ askAgain: vi.fn() }), useDeckProgress: () => undefined, useLastQuizScores: () => undefined }));
vi.mock('../hooks/useSpacedRepetition', () => ({ useDueCards: () => ({ data: accountMocks.due, isError: accountMocks.dueError }) }));

vi.mock('../hooks/useSpeech', () => ({ useSpeech: () => ({ speak: vi.fn(), stop: vi.fn(), isSpeaking: false }) }));

function DeckRouteHarness() {
  const navigate = useNavigate();
  return (
    <>
      <button type="button" onClick={() => navigate('/flashcards/my-deck/deck-2')}>Open another deck</button>
      <SavedDeckViewer />
    </>
  );
}

describe('saved decks and account utility pages', () => {
  beforeEach(() => {
    accountMocks.decksError = false;
    accountMocks.deckError = false;
    accountMocks.dueError = false;
    accountMocks.due = { due_cards: [{ deck_id: 'saved:deck-1' }, { deck_id: 'saved:deck-1' }, { deck_id: 'curated:greetings' }], total_due: 3 };
    accountMocks.refetchDecks.mockReset();
    accountMocks.refetchDeck.mockReset();
    accountMocks.reviewCard.mockReset();
    accountMocks.reviewCard.mockResolvedValue({ days_until_next: 30 });
  });

  it('summarizes saved deck progress and keeps the study route available', () => {
    render(<MemoryRouter><MyDecks /></MemoryRouter>);

    expect(screen.getByRole('heading', { name: 'Saved decks' })).toBeInTheDocument();
    expect(screen.getByText('6 of 10 reviewed')).toBeInTheDocument();
    expect(screen.getByText('1 deck, 2 cards due')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /family words 6 of 10 reviewed 2 due/i })).toHaveAttribute(
      'href',
      '/flashcards/my-deck/deck-1',
    );
  });

  it.each([
    ['did not load', undefined],
    ['is only part of the list', { due_cards: [], total_due: 130 }],
  ])('says nothing about what is due when the count %s', (_, due) => {
    accountMocks.due = due;
    render(<MemoryRouter><MyDecks /></MemoryRouter>);
    expect(screen.getByText('1 deck')).toBeInTheDocument();
    expect(screen.queryByText(/due/i)).not.toBeInTheDocument();
  });

  it('says nothing about what is due when the count could not be refreshed', () => {
    accountMocks.dueError = true;
    render(<MemoryRouter><MyDecks /></MemoryRouter>);
    expect(screen.getByText('1 deck')).toBeInTheDocument();
    expect(screen.queryByText(/due/i)).not.toBeInTheDocument();
  });

  it('says a deleted deck is gone, and leads back', () => {
    accountMocks.deckError = new NotFoundError();
    render(<MemoryRouter initialEntries={['/flashcards/my-deck/deck-1']}><Routes><Route path="/flashcards/my-deck/:deckId" element={<SavedDeckViewer />} /></Routes></MemoryRouter>);
    expect(screen.getByRole('heading', { name: 'This deck is gone' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /try again/i })).not.toBeInTheDocument();
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Back to saved decks' })).toHaveAttribute('href', '/flashcards/my-decks');
  });

  it('agrees with the review page that nothing is due', () => {
    accountMocks.due = { due_cards: [], total_due: 0 };
    render(<MemoryRouter><MyDecks /></MemoryRouter>);
    expect(screen.getByText('1 deck, nothing due')).toBeInTheDocument();
  });

  it('offers a safe retry when saved decks cannot load', () => {
    accountMocks.decksError = true;
    render(<MemoryRouter><MyDecks /></MemoryRouter>);

    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(accountMocks.refetchDecks).toHaveBeenCalledOnce();
    expect(screen.getByText(/have not been changed/i)).toBeInTheDocument();
  });

  it('reviews every saved card and confirms completion without losing navigation', async () => {
    render(
      <MemoryRouter initialEntries={['/flashcards/my-deck/deck-1']}>
        <Routes>
          <Route path="/flashcards/my-deck/:deckId" element={<SavedDeckViewer />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText('Saved deck · Card 1 of 2')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: /deck progress/i })).toHaveAttribute('aria-valuenow', '50');
    fireEvent.click(screen.getByRole('button', { name: 'Show the meaning of nåna' }));
    fireEvent.click(screen.getByRole('button', { name: /^easy/i }));
    expect(await screen.findByRole('button', { name: 'Show the meaning of tåta' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Show the meaning of tåta' }));
    fireEvent.click(screen.getByRole('button', { name: /^easy/i }));
    expect(await screen.findByRole('heading', { name: 'Deck finished' })).toBeInTheDocument();
    expect(accountMocks.reviewCard).toHaveBeenCalledTimes(2);
    const [first, second] = accountMocks.reviewCard.mock.calls.map(([rating]) => rating.rating_id);
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    expect(second).not.toBe(first);
  });

  it.each([
    ['the days the server scheduled, not the old fixed ones', { days_until_next: 30, interval_days: 6 }, 6],
    ['no days when an older server leaves them out', { days_until_next: 30 }, undefined],
    ['no days when the server did not keep them for that rating', { days_until_next: 30, interval_days: null }, undefined],
  ])('tells after a rating %s', async (_, answer, days) => {
    accountMocks.reviewCard.mockResolvedValue(answer);
    render(<MemoryRouter initialEntries={['/flashcards/my-deck/deck-1']}><Routes><Route path="/flashcards/my-deck/:deckId" element={<SavedDeckViewer />} /></Routes></MemoryRouter>);
    for (const word of ['nåna', 'tåta']) {
      fireEvent.click(await screen.findByRole('button', { name: `Show the meaning of ${word}` }));
      fireEvent.click(screen.getByRole('button', { name: /^easy/i }));
    }
    await screen.findByRole('heading', { name: 'Deck finished' });
    const main = screen.getByRole('main').textContent;
    expect(main).not.toMatch(/30 days/);
    if (days) expect(main).toMatch(new RegExp(`${days} days`)); else expect(main).not.toMatch(/(\d+|null) days?/);
  });

  it('says that a saved deck can include cards written by AI', () => {
    render(
      <MemoryRouter initialEntries={['/flashcards/my-deck/deck-1']}>
        <Routes>
          <Route path="/flashcards/my-deck/:deckId" element={<SavedDeckViewer />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(within(screen.getByRole('complementary', { name: 'Content source status' })).getByRole('button'));
    expect(screen.getByText(/can include cards written by AI/)).toBeInTheDocument();
  });

  it('retries a saved deck without replacing the recovery page', () => {
    accountMocks.deckError = true;
    render(
      <MemoryRouter initialEntries={['/flashcards/my-deck/deck-1']}>
        <Routes>
          <Route path="/flashcards/my-deck/:deckId" element={<SavedDeckViewer />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(accountMocks.refetchDeck).toHaveBeenCalledOnce();
    expect(screen.getByText(/progress have not been changed/i)).toBeInTheDocument();
  });

  it('does not skip a card while its review is still pending', () => {
    accountMocks.reviewCard.mockReturnValue(new Promise(() => undefined));
    render(
      <MemoryRouter initialEntries={['/flashcards/my-deck/deck-1']}>
        <Routes>
          <Route path="/flashcards/my-deck/:deckId" element={<SavedDeckViewer />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Show the meaning of nåna' }));
    fireEvent.click(screen.getByRole('button', { name: /^easy/i }));
    fireEvent.click(screen.getByRole('button', { name: /next/i }));
    fireEvent.click(screen.getByRole('button', { name: /^easy/i }));

    expect(screen.getByRole('button', { name: 'Show the Chamorro side for mother' })).toBeInTheDocument();
    expect(accountMocks.reviewCard).toHaveBeenCalledOnce();
  });

  it('starts a clean session when the route changes to another deck', async () => {
    render(
      <MemoryRouter initialEntries={['/flashcards/my-deck/deck-1']}>
        <Routes>
          <Route path="/flashcards/my-deck/:deckId" element={<DeckRouteHarness />} />
        </Routes>
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole('button', { name: /next/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Show the meaning of tåta' }));
    fireEvent.click(screen.getByRole('button', { name: /^easy/i }));
    expect(await screen.findByRole('heading', { name: 'Deck finished' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /open another deck/i }));
    expect(screen.getByRole('button', { name: 'Show the meaning of Håfa adai' })).toBeInTheDocument();
    expect(screen.getByText('Saved deck · Card 1 of 1')).toBeInTheDocument();
    expect(screen.queryByText('Deck finished')).not.toBeInTheDocument();
  });
});
