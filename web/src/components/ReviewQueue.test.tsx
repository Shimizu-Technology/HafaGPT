import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getCuratedConceptId } from '../data/conceptEvidence';
import { ReviewQueue } from './ReviewQueue';

const mocks = vi.hoisted(() => ({
  cards: [] as object[],
  mutateAsync: vi.fn(), owner: 'a', totalDue: 21, completeStep: vi.fn(),
  refetch: vi.fn(),
}));

vi.mock('@clerk/clerk-react', () => ({ useAuth: () => ({ userId: mocks.owner }) }));

vi.mock('../hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));

vi.mock('../hooks/useSpacedRepetition', () => ({
  useDueCards: () => ({
    data: {
      due_cards: mocks.cards,
      total_due: mocks.totalDue,
      has_due_cards: true,
    },
    isLoading: false,
    isFetching: false,
    isError: false,
    refetch: mocks.refetch,
  }),
  useRecordReview: () => ({
    mutateAsync: mocks.mutateAsync,
    isPending: false,
  }),
}));

vi.mock('../hooks/useSpeech', () => ({ useSpeech: () => ({ speak: vi.fn(), stop: vi.fn(), isSpeaking: false }) }));

vi.mock('../hooks/useTodaySession', () => ({ useTodaySessionProgress: () => ({ completeStep: mocks.completeStep }) }));

const due = (id: string, front: string, back: string) => ({ card_id: id, deck_id: 'curated:greetings', front, back, pronunciation: null, example: null, source_kind: 'curated' });

describe('ReviewQueue pagination', () => {
  beforeEach(() => {
    mocks.owner = 'a'; mocks.cards = [due('card-1', 'Håfa Adai', 'Hello')]; mocks.totalDue = 21; mocks.completeStep.mockReset();
    mocks.mutateAsync.mockReset();
    mocks.refetch.mockReset();
  });

  it('loads another page instead of announcing completion when more cards are due', async () => {
    let finishRefetch: (value: { isError: boolean }) => void = () => undefined;
    mocks.mutateAsync.mockResolvedValue({});
    mocks.refetch.mockImplementation(() => new Promise((resolve) => {
      finishRefetch = resolve;
    }));
    const user = userEvent.setup();

    render(<MemoryRouter><ReviewQueue /></MemoryRouter>);
    await user.click(screen.getByRole('button', { name: 'Show the meaning of Håfa Adai' }));
    await user.click(screen.getByRole('button', { name: /^Good/ }));

    expect(await screen.findByText('Loading more reviews…')).toBeInTheDocument();
    expect(screen.queryByText('You are caught up')).not.toBeInTheDocument();

    finishRefetch({ isError: true });
    expect(await screen.findByText('Reviews could not load')).toBeInTheDocument();
  });
  it('does not hide a new learner’s due card with a prior learner’s reviewed IDs', async () => {
    mocks.totalDue = 1; mocks.mutateAsync.mockResolvedValue({});
    const user = userEvent.setup();
    const mounted = render(<MemoryRouter><ReviewQueue /></MemoryRouter>);
    await user.click(screen.getByRole('button', { name: 'Show the meaning of Håfa Adai' }));
    await user.click(screen.getByRole('button', { name: /^Good/ }));
    expect(await screen.findByText('You are caught up')).toBeInTheDocument();
    const completions = mocks.completeStep.mock.calls.length;
    mocks.owner = 'b'; mounted.rerender(<MemoryRouter><ReviewQueue /></MemoryRouter>);
    expect(screen.getByRole('button', { name: 'Show the meaning of Håfa Adai' })).toBeInTheDocument();
    expect(screen.queryByText('You are caught up')).not.toBeInTheDocument();
    expect(mocks.completeStep).toHaveBeenCalledTimes(completions);
  });
  it('does not refetch or finish a previous account queue when a late review saves', async () => {
    let finish!: () => void;
    mocks.mutateAsync.mockImplementationOnce(() => new Promise<void>(resolve => { finish = resolve; }));
    const user = userEvent.setup();
    const mounted = render(<MemoryRouter><ReviewQueue /></MemoryRouter>);
    await user.click(screen.getByRole('button', { name: 'Show the meaning of Håfa Adai' }));
    await user.click(screen.getByRole('button', { name: /^Good/ }));
    mocks.owner = 'b'; mounted.rerender(<MemoryRouter><ReviewQueue /></MemoryRouter>);
    await act(async () => { finish(); });
    expect(mocks.refetch).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Show the meaning of Håfa Adai' })).toBeInTheDocument();
    expect(mocks.completeStep).not.toHaveBeenCalled();
  });

  it('counts through every due card and says what was saved', async () => {
    mocks.totalDue = 1; mocks.mutateAsync.mockResolvedValue({});
    const user = userEvent.setup();
    render(<MemoryRouter><ReviewQueue /></MemoryRouter>);
    expect(screen.getByText('Card 1 of 1')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /next|previous/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Show the meaning of Håfa Adai' }));
    await user.click(screen.getByRole('button', { name: /^Good/ }));
    expect(await screen.findByText('You reviewed 1 card, and your ratings are saved.')).toBeInTheDocument();
  });
  describe('a card whose deck has changed since it was rated', () => {
    const phrase = getCuratedConceptId('phrases', 7), now = { front: 'Ginen månu hao?', back: 'Where are you from?', pronunciation: 'GEE-nen MAH-noo how' };
    const old = { card_id: phrase, deck_id: 'curated:phrases', front: 'Mångge ginen hao?', back: 'Where are you from?', pronunciation: 'MAHNG-gheh GEE-nen how', example: null, source_kind: 'curated', next_days: { 2: 1, 3: 6, 4: 15, 5: 16 } };

    it.each([['a new line', old], ['a new sound', { ...old, ...now, pronunciation: 'old' }]])('is shown and saved as it is now: %s', async (_, card) => {
      mocks.cards = [card]; mocks.mutateAsync.mockResolvedValue({});
      const user = userEvent.setup();
      render(<MemoryRouter><ReviewQueue /></MemoryRouter>);
      await user.click(screen.getByRole('button', { name: 'Show the meaning of Ginen månu hao?' }));
      await user.click(screen.getByRole('button', { name: /^Good.*15 days/ })); // Its days are its own
      expect(mocks.mutateAsync.mock.calls).toEqual([[{ cardId: phrase, deckId: 'curated:phrases', quality: 4, ratingId: expect.any(String), content: { ...now, example: null, source_kind: 'curated' } }]]);
    });

    it.each([
      ['its place has another card now', { ...old, back: 'Yes' }], ['it has left the deck', { ...old, card_id: 'v1:curated:gone' }], ['its deck is gone', { ...old, deck_id: 'curated:gone' }],
      ['it is from the dictionary', { ...old, deck_id: 'dictionary:phrases', source_kind: 'dictionary' }], ['it is from a saved deck', { ...old, source_kind: 'saved' }],
    ])('keeps its copy when %s', async (_, card) => {
      mocks.cards = [card]; mocks.mutateAsync.mockResolvedValue({});
      const user = userEvent.setup();
      render(<MemoryRouter><ReviewQueue /></MemoryRouter>);
      await user.click(screen.getByRole('button', { name: 'Show the meaning of Mångge ginen hao?' }));
      await user.click(screen.getByRole('button', { name: /^Good/ }));
      const { front, back, pronunciation, example, source_kind } = card;
      expect(mocks.mutateAsync).toHaveBeenCalledWith(expect.objectContaining({ cardId: card.card_id, deckId: card.deck_id, content: { front, back, pronunciation, example, source_kind } }));
    });
  });
  it('keeps a card and its answer in view when the rating is not saved', async () => {
    mocks.mutateAsync.mockRejectedValue(new Error('offline'));
    const user = userEvent.setup();
    render(<MemoryRouter><ReviewQueue /></MemoryRouter>);
    await user.click(screen.getByRole('button', { name: 'Show the meaning of Håfa Adai' }));
    await user.click(screen.getByRole('button', { name: /^Good/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Not saved. Please try again.');
    expect(screen.getByRole('button', { name: 'Show the Chamorro side for Hello' })).toBeInTheDocument();
  });

  it('sends a refused rating again with its own ID, and another choice with a new one', async () => {
    mocks.mutateAsync.mockRejectedValue(new Error('offline'));
    render(<MemoryRouter><ReviewQueue /></MemoryRouter>);
    turn();
    for (const name of [/^Good/, /^Good/, /^Easy/]) await act(async () => { screen.getByRole('button', { name }).click(); });
    const [first, again, other] = mocks.mutateAsync.mock.calls.map(([rating]) => rating.ratingId);
    expect(first).toMatch(/^[0-9a-f-]{36}$/);
    expect(again).toBe(first);
    expect(other).not.toBe(first);
  });

  const turn = () => fireEvent.click(screen.getByRole('button', { name: /^Show the meaning of/ }));

  it('sends one rating for two quick taps', async () => {
    mocks.totalDue = 1; mocks.mutateAsync.mockResolvedValue({});
    render(<MemoryRouter><ReviewQueue /></MemoryRouter>);
    turn();
    const good = screen.getByRole('button', { name: /^Good/ });
    await act(async () => { good.click(); good.click(); });
    expect(mocks.mutateAsync).toHaveBeenCalledOnce();
  });

  it('keeps the card a learner is on when the list changes behind it', async () => {
    mocks.cards = [due('card-1', 'Håfa Adai', 'Hello'), due('card-2', 'Adios', 'Goodbye')]; mocks.totalDue = 2; mocks.mutateAsync.mockResolvedValue({});
    const page = () => <MemoryRouter><ReviewQueue /></MemoryRouter>;
    const { rerender } = render(page());
    turn();
    mocks.cards = [due('card-3', 'Buenas', 'Hi'), ...mocks.cards]; mocks.totalDue = 3;
    rerender(page());
    expect(screen.getByRole('button', { name: 'Show the Chamorro side for Hello' })).toBeInTheDocument();
    await act(async () => { screen.getByRole('button', { name: /^Good/ }).click(); });
    expect(mocks.mutateAsync).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ cardId: 'card-1' }));
    expect(screen.getByRole('button', { name: 'Show the meaning of Buenas' })).toBeInTheDocument();
  });

  it('offers the forgotten cards once more at the end, only as practice', async () => {
    mocks.cards = [due('card-1', 'Håfa Adai', 'Hello'), due('card-2', 'Adios', 'Goodbye')]; mocks.totalDue = 2; mocks.mutateAsync.mockResolvedValue({}); mocks.refetch.mockResolvedValue({ isError: false });
    render(<MemoryRouter><ReviewQueue /></MemoryRouter>);
    turn();
    await act(async () => { screen.getByRole('button', { name: /^Forgot|^Again/ }).click(); });
    fireEvent.click(screen.getByRole('button', { name: 'Show the meaning of Adios' }));
    await act(async () => { screen.getByRole('button', { name: /^Good/ }).click(); });
    expect(mocks.mutateAsync).toHaveBeenCalledTimes(2);
    fireEvent.click(await screen.findByRole('button', { name: 'Go through the missed card again' }));
    expect(screen.getByText('Practice · 1 card left')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show the meaning of Håfa Adai' }));
    fireEvent.click(screen.getByRole('button', { name: 'Got it' }));
    expect(screen.getByText('You got the missed card this time')).toBeInTheDocument();
    expect(document.activeElement).toHaveTextContent(/^You are caught up/);
    expect(mocks.mutateAsync).toHaveBeenCalledTimes(2);
  });

  it('offers a card that came due during the practice on its own', async () => {
    mocks.totalDue = 1; mocks.mutateAsync.mockResolvedValue({}); mocks.refetch.mockResolvedValue({ isError: false });
    const page = () => <MemoryRouter><ReviewQueue /></MemoryRouter>;
    const { rerender } = render(page());
    const forget = async () => { turn(); await act(async () => { screen.getByRole('button', { name: /^Forgot|^Again/ }).click(); }); };
    await forget();
    fireEvent.click(await screen.findByRole('button', { name: 'Go through the missed card again' }));
    mocks.cards = [due('card-2', 'Adios', 'Goodbye')]; rerender(page());
    turn();
    fireEvent.click(screen.getByRole('button', { name: 'Got it' }));
    expect(screen.getByRole('button', { name: 'Show the meaning of Adios' })).toBeInTheDocument();
    await forget();
    fireEvent.click(await screen.findByRole('button', { name: 'Go through the missed card again' }));
    expect(screen.getByRole('button', { name: 'Show the meaning of Adios' })).toBeInTheDocument();
  });

  it('keeps focus on the page after the last card', async () => {
    mocks.totalDue = 1; mocks.mutateAsync.mockResolvedValue({});
    render(<MemoryRouter><ReviewQueue /></MemoryRouter>);
    turn();
    screen.getByRole('button', { name: /^Good/ }).focus();
    await act(async () => { screen.getByRole('button', { name: /^Good/ }).click(); });
    expect(document.activeElement).toHaveTextContent(/^You are caught up/);
  });
});
