import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReviewQueue } from './ReviewQueue';

const mocks = vi.hoisted(() => ({
  mutateAsync: vi.fn(), owner: 'a', totalDue: 21, completeStep: vi.fn(),
  refetch: vi.fn(),
}));

vi.mock('@clerk/clerk-react', () => ({ useAuth: () => ({ userId: mocks.owner }) }));

vi.mock('../hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));

vi.mock('../hooks/useSpacedRepetition', () => ({
  useDueCards: () => ({
    data: {
      due_cards: [{
        card_id: 'card-1',
        deck_id: 'curated:greetings',
        front: 'Håfa Adai',
        back: 'Hello',
        pronunciation: null,
        example: null,
        source_kind: 'curated',
      }],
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

describe('ReviewQueue pagination', () => {
  beforeEach(() => {
    mocks.owner = 'a'; mocks.totalDue = 21; mocks.completeStep.mockReset();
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
  it('keeps a card and its answer in view when the rating is not saved', async () => {
    mocks.mutateAsync.mockRejectedValue(new Error('offline'));
    const user = userEvent.setup();
    render(<MemoryRouter><ReviewQueue /></MemoryRouter>);
    await user.click(screen.getByRole('button', { name: 'Show the meaning of Håfa Adai' }));
    await user.click(screen.getByRole('button', { name: /^Good/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Not saved. Please try again.');
    expect(screen.getByRole('button', { name: 'Show the Chamorro side for Hello' })).toBeInTheDocument();
  });
});
