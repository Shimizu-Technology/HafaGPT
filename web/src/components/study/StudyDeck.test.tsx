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
    expect(screen.getByRole('status')).toHaveTextContent('Saving your last rating…');
    expect(screen.queryByText(/ratings? (is|are) saved/)).not.toBeInTheDocument();
    await act(async () => save({ days: 6 }));
    expect(screen.getByRole('status')).toHaveTextContent('Your ratings are saved.');
    expect(screen.getByText('You rated 2 of 3 cards and knew 1. 1 comes back for review tomorrow.')).toBeInTheDocument();
  });

  it('leads back from the end to the card that was refused', async () => {
    onRate.mockRejectedValueOnce(new Error('offline'));
    show();
    turn('uno-front'); rate(/^Good/);
    await screen.findByRole('alert');
    for (let i = 0; i < 3; i += 1) fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.click(screen.getByRole('button', { name: 'Go back to the card that was not saved' }));
    expect(front('uno-front')).toBeInTheDocument();
  });

  it('starts again without the ratings still on their way from the time before', async () => {
    let save!: (answer: object) => void;
    onRate.mockReturnValueOnce(new Promise(resolve => { save = resolve; }));
    show();
    turn('uno-front'); rate(/^Good/);
    for (let i = 0; i < 3; i += 1) fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.click(screen.getByRole('button', { name: 'Again from the start' }));
    await act(async () => save({ days: 1 }));
    expect(front('uno-front')).toBeInTheDocument();
    turn('uno-front'); rate(/^Good/);
    expect(onRate).toHaveBeenCalledTimes(2);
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
    expect(screen.getByText('You looked through 3 cards.')).toBeInTheDocument();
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
    [[saved(4, 1), saved(2, 1)], 'You knew 1 of 2 cards.', 'All 2 come back for review tomorrow.', 'Your ratings are saved.'],
    [[saved(2, 1), saved(3, 6)], 'You rated 2 cards.', '1 comes back for review tomorrow.', 'Your ratings are saved.'],
    [[saved(4)], 'You rated 1 of 2 cards and knew 1.', '', 'Your rating is saved.'], // No day from the server, so no promise
    [[saved(4, 6), { quality: 4, state: 'failed' } as Rated], 'You rated 1 of 2 cards and knew 1.', '', '1 rating was not saved. Go back to that card to try again.'],
    [[saved(4, 6), { quality: 4, state: 'failed' } as Rated, { quality: 4, state: 'saving' } as Rated], 'You rated 1 of 2 cards and knew 1.', '', 'Saving your last rating… 1 rating was not saved. Go back to that card to try again.'],
    [[], 'You looked through 2 cards.', '', 'Rate a card after you turn it, and it comes back for review.'],
  ])('describes %j', (rated, score, back, saves) => {
    expect(describeRatings(2, rated)).toMatchObject({ score, back, saves });
  });
});
