import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { describeRatings, petalsFor, type Rated } from '../../lib/deckRatings';
import { StudyDeck } from './StudyDeck';

vi.mock('../../hooks/useSpeech', () => ({ useSpeech: () => ({ speak: vi.fn(), stop: vi.fn(), isSpeaking: false }) }));
vi.mock('../../hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));

const cards = [{ front: 'uno-front', back: 'one' }, { front: 'dos-front', back: 'two' }, { front: 'tres-front', back: 'three' }];
const onRate = vi.fn();
const show = (props = {}) => render(
  <MemoryRouter><StudyDeck title="Demo" cards={cards} backTo="/flashcards" backLabel="Back" onRate={onRate} finish={restart => <button onClick={restart}>Again from the start</button>} {...props} /></MemoryRouter>,
);
const front = (word: string) => screen.queryByRole('button', { name: `Show the meaning of ${word}` });
const turn = (word: string) => fireEvent.click(front(word)!);
const rate = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => { onRate.mockReset().mockResolvedValue({ days: 1 }); window.scrollTo = vi.fn(); });

describe('StudyDeck', () => {
  it('goes from turning to rating to the next card with only the keyboard', async () => {
    const user = userEvent.setup();
    show();
    front('uno-front')!.focus();
    await user.keyboard('{Enter}');
    screen.getByRole('button', { name: /^Good/ }).focus();
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('button', { name: 'Show the meaning of dos-front' })).toHaveFocus();
    expect(screen.getByRole('status')).toHaveTextContent('Saved. Card 2 of 3');
    expect(screen.getByRole('button', { name: /^Good/ })).toBeDisabled();
  });

  it('counts from the card someone started on, and from an earlier one they went back to', async () => {
    const deck = show({ startAt: 2 });
    turn('tres-front'); rate(/^Good/);
    expect(await screen.findByText(/^You knew 1 of 1 card\./)).toBeInTheDocument();
    deck.unmount();
    show({ startAt: 2 });
    fireEvent.click(screen.getByRole('button', { name: 'Previous card' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next card' }));
    fireEvent.click(screen.getByRole('button', { name: 'Finish this deck' }));
    expect(screen.getByText('You looked through 2 cards.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Again from the start' }));
    for (const name of ['Next card', 'Next card', 'Finish this deck']) fireEvent.click(screen.getByRole('button', { name }));
    expect(screen.getByText('You looked through 3 cards.')).toBeInTheDocument();
  });

  it('says saved only after the server has the rating', async () => {
    let save!: (answer: object) => void;
    onRate.mockReturnValueOnce(new Promise(resolve => { save = resolve; }));
    show();
    turn('uno-front'); rate(/^Easy/); rate(/^Again/);
    expect(onRate).toHaveBeenCalledExactlyOnceWith(0, 5);
    expect(screen.getAllByText('Saving…')).toHaveLength(2); // On the page, and in the status a screen reader hears
    expect(screen.getByRole('status')).toHaveTextContent('Saving…');
    expect(screen.queryByText(/Saved/)).not.toBeInTheDocument();
    await act(async () => save({ days: 6 }));
    expect(screen.getByText('Saved. Now turn this card')).toBeInTheDocument();
  });

  it('keeps a turned card in place when its rating is refused, then takes it again', async () => {
    onRate.mockRejectedValueOnce(new Error('offline'));
    show();
    turn('uno-front'); rate(/^Good/);
    expect(await screen.findByRole('alert')).toHaveTextContent('Not saved. Please try again.');
    rate(/^Good/);
    expect(await screen.findByRole('button', { name: 'Show the meaning of dos-front' })).toBeInTheDocument();
  });

  it('lets a learner go on while a slow rating is on its way, and tells the end what is still missing', async () => {
    let save!: (answer: object) => void;
    onRate.mockReturnValueOnce(new Promise(resolve => { save = resolve; }));
    show();
    turn('uno-front'); rate(/^Good/);
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    turn('dos-front'); rate(/^Again/);
    await screen.findByRole('button', { name: 'Show the meaning of tres-front' });
    fireEvent.click(screen.getByRole('button', { name: 'Finish this deck' }));
    expect(screen.getByRole('status')).toHaveTextContent('Saving your rating…');
    expect(screen.queryByText(/ratings? (is|are) saved/)).not.toBeInTheDocument();
    await act(async () => save({ days: 6 }));
    expect(screen.getByRole('status')).toHaveTextContent('Your ratings are saved.');
    expect(screen.getByText('You rated 2 of 3 cards and knew 1. 1 comes back in about a day.')).toBeInTheDocument();
  });

  const right = (times: number) => { for (let i = 0; i < times; i += 1) fireEvent.keyDown(window, { key: 'ArrowRight' }); };
  /** A rating that waits for the test to answer it. */
  const slow = () => { let save!: (answer: object) => void, refuse!: (error: Error) => void; onRate.mockReturnValueOnce(new Promise((resolve, reject) => { save = resolve; refuse = reject; })); return { save: (answer: object) => act(async () => save(answer)), refuse: () => act(async () => refuse(new Error('offline'))) }; };

  it('saves exactly the refused ratings again from the end, once each', async () => {
    const first = slow(), second = slow();
    show();
    turn('uno-front'); rate(/^Good/); right(1);
    turn('dos-front'); rate(/^Again/); right(1);
    turn('tres-front'); rate(/^Easy/);
    expect(await screen.findByRole('heading', { name: 'Deck finished' })).toBeInTheDocument();
    await first.refuse(); await second.refuse();
    expect(screen.getByRole('status')).toHaveTextContent('2 ratings were not saved.');
    const again = slow();
    const button = screen.getByRole('button', { name: 'Save 2 ratings again' });
    button.focus();
    act(() => { button.click(); button.click(); });
    expect(onRate.mock.calls.slice(3)).toEqual([[0, 4], [1, 2]]);
    expect(button).toHaveFocus(); // It stays while the ratings are on their way
    await again.save({ days: 1 });
    expect(screen.getByRole('status')).toHaveTextContent('Your ratings are saved.');
    expect(screen.queryByRole('button', { name: /ratings? again/ })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Deck finished' })).toHaveFocus();
  });

  it('offers a refused rating again from the card a learner is on by then', async () => {
    const first = slow();
    show();
    turn('uno-front'); rate(/^Good/); right(1);
    await first.refuse();
    expect(front('dos-front')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '1 rating not saved. Save again' }));
    expect(onRate.mock.calls).toEqual([[0, 4], [0, 4]]);
    expect(await screen.findByText('Saved. Now turn this card')).toBeInTheDocument();
    expect(front('dos-front')).toHaveFocus();
  });

  it('keeps a refused rating when the deck starts again', async () => {
    onRate.mockRejectedValueOnce(new Error('offline'));
    show();
    turn('uno-front'); rate(/^Good/);
    await screen.findByRole('alert');
    right(3);
    fireEvent.click(screen.getByRole('button', { name: 'Again from the start' }));
    right(3);
    fireEvent.click(screen.getByRole('button', { name: 'Save 1 rating again' }));
    expect(await screen.findByText('Your rating is saved.')).toBeInTheDocument();
    expect(onRate.mock.calls).toEqual([[0, 4], [0, 4]]);
  });

  it('keeps a refused rating when new cards come', async () => {
    const first = slow();
    const deck = (set: number) => <MemoryRouter><StudyDeck title="Demo" set={set} cards={set ? [{ front: 'nuebu-front', back: 'new' }] : cards} backTo="/flashcards" backLabel="Back" onRate={onRate} finish={() => null} /></MemoryRouter>;
    const { rerender } = render(deck(0));
    turn('uno-front'); rate(/^Good/); right(3);
    rerender(deck(1));
    expect(front('nuebu-front')).toHaveFocus();
    expect(screen.queryByText('Saving…')).not.toBeInTheDocument(); // Another card's rating
    await first.refuse();
    await act(async () => screen.getByRole('button', { name: '1 rating not saved. Save again' }).click());
    expect(onRate.mock.calls).toEqual([[0, 4], [0, 4]]);
  });

  it('starting again during a slow save waits for it on that card, and never moves on by itself', async () => {
    const first = slow();
    show();
    turn('uno-front'); rate(/^Good/); right(3);
    fireEvent.click(screen.getByRole('button', { name: 'Again from the start' }));
    turn('uno-front');
    expect(screen.getAllByText('Saving…')).toHaveLength(1);
    rate(/^Again/);
    expect(onRate).toHaveBeenCalledTimes(1);
    await first.save({ days: 1 });
    expect(screen.getByRole('button', { name: 'Show the Chamorro side for one' })).toBeInTheDocument();
    rate(/^Again/);
    expect(onRate).toHaveBeenLastCalledWith(0, 2);
    expect(await screen.findByRole('button', { name: 'Show the meaning of dos-front' })).toBeInTheDocument();
    right(2);
    expect(screen.getByText(/^You rated 1 of 3 cards\./)).toBeInTheDocument(); // Only this time through
  });

  it('never drops focus when it moves on', async () => {
    show();
    turn('uno-front');
    screen.getByRole('button', { name: /^Good/ }).focus();
    right(1);
    expect(front('dos-front')).toHaveFocus();
    right(2);
    fireEvent.click(screen.getByRole('button', { name: 'Again from the start' }));
    expect(front('uno-front')).toHaveFocus();
    right(3);
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(front('tres-front')).toHaveFocus();
  });

  it('moves with the arrow keys and a swipe, but leaves Alt and an arrow to the browser', () => {
    show();
    fireEvent.keyDown(window, { key: 'ArrowRight', altKey: true });
    expect(front('uno-front')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(front('dos-front')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    const swipe = (x: number, y: number) => { const card = front('uno-front') ?? front('dos-front')!; fireEvent.touchStart(card, { touches: [{ clientX: 200, clientY: 200 }] }); fireEvent.touchEnd(card, { changedTouches: [{ clientX: 200 + x, clientY: 200 + y }] }); };
    swipe(-70, 200); // Scrolling the page
    expect(front('uno-front')).toBeInTheDocument();
    swipe(-70, 5);
    expect(front('dos-front')).toBeInTheDocument();
    swipe(70, 5);
    expect(front('uno-front')).toBeInTheDocument();
  });

  it('moves to the finish heading, and back to the last card with the arrow key', () => {
    show({ startAt: 2 });
    expect(screen.getByText('Card 3 of 3', { selector: 'header p' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Finish this deck' }));
    expect(screen.getByRole('heading', { name: 'Deck finished' })).toHaveFocus();
    expect(screen.getByText('You looked through 1 card.')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByRole('heading', { name: 'Deck finished' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(front('tres-front')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Finish this deck' }));
    fireEvent.click(screen.getByRole('button', { name: 'Again from the start' }));
    expect(front('uno-front')).toBeInTheDocument();
  });
});

describe('what the end of a deck says', () => {
  const saved = (quality: Rated['quality'], days?: number): Rated => ({ quality, days, state: 'saved' });

  it('opens no more petals than were earned', () => {
    expect([[0, 7], [1, 7], [5, 7], [6, 7], [7, 7], [0, 0]].map(([right, total]) => petalsFor(right, total))).toEqual([0, 0, 3, 4, 5, 0]);
  });

  it.each([
    [[saved(5, 6), saved(4, 6)], 'You knew 2 of 2 cards.', '', 'Your ratings are saved.'],
    [[saved(4, 1), saved(2, 1)], 'You knew 1 of 2 cards.', 'All 2 come back in about a day.', 'Your ratings are saved.'],
    [[saved(2, 1), saved(3, 6)], 'You rated 2 cards.', '1 comes back in about a day.', 'Your ratings are saved.'],
    [[saved(4)], 'You rated 1 of 2 cards and knew 1.', '', 'Your rating is saved.'], // No day from the server, so no promise
    [[saved(4, 6), { quality: 4, state: 'failed' } as Rated], 'You rated 1 of 2 cards and knew 1.', '', '1 rating was not saved.'],
    [[saved(4, 6), { quality: 4, state: 'failed' } as Rated, { quality: 4, state: 'saving' } as Rated], 'You rated 1 of 2 cards and knew 1.', '', 'Saving your rating… 1 rating was not saved.'],
    [[{ ...saved(5, 1), old: true }], 'You looked through 2 cards.', '', 'Your rating is saved.'], // From the time before
    [[], 'You looked through 2 cards.', '', 'Rate a card after you turn it, and it comes back for review.'],
  ])('describes %j', (rated, score, back, saves) => {
    expect(describeRatings(2, rated)).toMatchObject({ score, back, saves });
  });
});
