import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { COLOR_TOUCH_TOPICS, NUMBER_TAP_TOPICS, PICTURE_PAIRS_TOPICS, SIMON_SAYS_TOPICS, SOUND_MATCH_TOPICS } from '../../data/listeningWords';
import { GameTestRouter } from '../../test/GameTestRouter';
import { ColorTouch } from '../ColorTouch';
import { NumberTap } from '../NumberTap';
import { SimonSays } from '../SimonSays';
import { SoundMatch } from '../SoundMatch';
import { WordArt } from './WordArt';

const mocks = vi.hoisted(() => ({ speak: vi.fn(), tapped: vi.fn(), openPlayer: vi.fn(), save: vi.fn(), reserve: vi.fn(), error: null as string | null }));
vi.mock('@clerk/clerk-react', () => ({ useUser: () => ({ isSignedIn: true }) }));
vi.mock('../../hooks/useSubscription', () => ({ useSubscription: () => ({ canUse: () => true, usage: {}, reserveUse: async () => ({ success: await mocks.reserve() }), getCount: () => 3, getLimit: () => 10 }) }));
vi.mock('../../hooks/useSpeech', () => ({ useSpeech: () => ({ speak: mocks.tapped, speakRecorded: mocks.speak, openPlayer: mocks.openPlayer, stop: vi.fn(), isSpeaking: false, speechError: mocks.error }) }));
vi.mock('../../hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));
vi.mock('../UpgradePrompt', () => ({ UpgradePrompt: () => <p>Allowance reached</p> }));
vi.mock('../../hooks/useGamesQuery', async () => {
  const { useState } = await import('react');
  return { useSaveGameResult: () => {
    const [done, setDone] = useState(false);
    return { mutate: (result: unknown) => { mocks.save(result); setDone(true); }, reset: () => setDone(false), isPending: false, isError: false, isSuccess: done };
  } };
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.speak.mockResolvedValue(undefined);
  mocks.tapped.mockResolvedValue(undefined);
  mocks.reserve.mockResolvedValue(true);
  mocks.error = null;
  sessionStorage.clear();
});

const words = SOUND_MATCH_TOPICS.flatMap(topic => topic.words);
const pictures = () => within(screen.getByRole('group', { name: 'Pictures' })).getAllByRole('button');
const asked = () => words.find(word => screen.queryByRole('button', { name: `Hear ${word.chamorro} again` }))!;
const open = () => render(<GameTestRouter><SoundMatch /></GameTestRouter>);
const play = async () => { fireEvent.click(screen.getByRole('button', { name: 'Play' })); await screen.findByRole('group', { name: 'Pictures' }); await act(async () => undefined); };
/** Choose the right picture, or a wrong one, then go on. */
const answer = async (right: boolean, last = false) => {
  const { english } = asked();
  fireEvent.click(pictures().find(picture => (picture.getAttribute('aria-label') === english) === right)!);
  await act(async () => undefined);
  fireEvent.click(screen.getByRole('button', { name: last ? 'Finish' : 'Next' }));
  await act(async () => undefined);
};

describe('a listening game', () => {
  it('has a picture for every word', () => {
    const all = [SOUND_MATCH_TOPICS, COLOR_TOUCH_TOPICS, NUMBER_TAP_TOPICS, SIMON_SAYS_TOPICS, PICTURE_PAIRS_TOPICS].flat().flatMap(topic => topic.words);
    const missing = all.filter(word => !render(<WordArt word={word} />).container.querySelector('svg')).map(word => word.english);
    expect(missing).toEqual([]);
  });

  it('writes a number next to its dots', () => {
    const four = SOUND_MATCH_TOPICS.find(topic => topic.id === 'numbers')!.words[3];
    expect(render(<WordArt word={four} />).container).toHaveTextContent('4');
    // Two digits are smaller, so they stay off the edge and off the dots.
    const size = (at: number) => Number(render(<WordArt word={NUMBER_TAP_TOPICS[0].words[at]} />).container.querySelector('text')!.getAttribute('font-size'));
    expect(size(9)).toBeLessThan(size(8) * .65);
  });

  it('is silent until Play is tapped, then says every word by itself', async () => {
    open();
    expect(mocks.speak).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(mocks.openPlayer).toHaveBeenCalledOnce(); // In the tap itself, before the server has answered
    await screen.findByText('1 of 10');
    expect(mocks.speak.mock.calls).toEqual([[asked().chamorro]]);
    await act(async () => undefined);
    await answer(true);
    expect(mocks.speak.mock.calls.slice(1)).toEqual([['Bunitu!'], [asked().chamorro]]);
  });

  it('takes no answer before the word has sounded', async () => {
    let sounds!: () => void;
    mocks.speak.mockReturnValueOnce(new Promise<void>(done => { sounds = done; }));
    open();
    await play();
    fireEvent.click(pictures()[0]);
    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument();
    await act(async () => sounds());
    fireEvent.click(pictures()[0]);
    expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus();
  });

  it('says so when there is no sound, and can still be played', async () => {
    mocks.error = 'Audio unavailable';
    open();
    await play();
    expect(screen.getByRole('status')).toHaveTextContent('No sound. Tap again, or read it out loud.');
    fireEvent.click(screen.getByRole('button', { name: `Hear ${asked().chamorro} again` }));
    expect([mocks.speak.mock.calls.length, mocks.tapped.mock.calls]).toEqual([1, [[asked().chamorro]]]);
    await act(async () => undefined);
    await answer(true);
    expect(screen.getByText('2 of 10')).toBeInTheDocument();
  });

  it('does not wait longer than five seconds for a sound', async () => {
    mocks.speak.mockReturnValue(new Promise(() => undefined));
    mocks.tapped.mockReturnValue(new Promise(() => undefined));
    open();
    await play();
    expect(pictures()[0]).toHaveAttribute('aria-disabled', 'true');
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: `Hear ${asked().chamorro} again` }));
    act(() => { vi.advanceTimersByTime(5000); });
    vi.useRealTimers();
    expect(pictures()[0]).toHaveAttribute('aria-disabled', 'false');
    expect(screen.getByRole('status')).toHaveTextContent('No sound');
  });

  it('says what a missed word means and says it again', async () => {
    open();
    await play();
    const { chamorro, english } = asked();
    fireEvent.click(pictures().find(picture => picture.getAttribute('aria-label') !== english)!);
    expect(screen.getByRole('status')).toHaveTextContent(`Not quite. ${chamorro} means ${english.toLowerCase()}.`);
    expect(mocks.speak).toHaveBeenLastCalledWith(chamorro);
  });

  it('scores and saves a game as before, once', async () => {
    open();
    await play();
    // 100 + 100 + 125 + 150, a miss, then the same again and one more of 150
    for (let round = 0; round < 9; round++) await answer(round !== 4);
    const { english } = asked();
    fireEvent.click(screen.getByRole('button', { name: english }));
    const finish = screen.getByRole('button', { name: 'Finish' });
    act(() => { finish.click(); finish.click(); });
    expect(await screen.findByRole('heading', { name: '9 of 10 right' })).toHaveFocus();
    expect(screen.getByText('1,100 points')).toBeInTheDocument();
    expect(mocks.save).toHaveBeenCalledOnce();
    expect(mocks.save.mock.calls[0][0]).toEqual({ client_attempt_id: expect.stringMatching(/^[a-f0-9-]{36}$/), game_type: 'sound_match', score: 1100, moves: 10, pairs: 9, stars: 3, difficulty: 'easy', category_id: 'animals', category_title: 'Animals', missed: [expect.objectContaining({ chamorro: expect.any(String), english: expect.any(String) })] });
  });

  it('offers the missed words as practice, until each is known, and saves nothing for it', async () => {
    open();
    await play();
    const missed = asked().chamorro;
    for (let round = 0; round < 10; round++) await answer(round !== 0 && asked().chamorro !== missed || round > 0, round === 9);
    expect(within(screen.getByRole('region', { name: 'Words to hear again' })).getByText(missed)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Practice the word you missed' }));
    await act(async () => undefined);
    expect(asked().chamorro).toBe(missed);
    // Missed once more, so it comes back
    fireEvent.click(pictures().find(picture => picture.getAttribute('aria-label') !== asked().english)!);
    await act(async () => undefined);
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await act(async () => undefined);
    await answer(true, true);
    expect(screen.getByText('You know that word now')).toBeInTheDocument();
    expect(mocks.save).toHaveBeenCalledOnce();
    expect(mocks.reserve).toHaveBeenCalledOnce();
  });

  it('keeps the chosen topic in this tab', async () => {
    const { unmount } = open();
    fireEvent.click(screen.getByRole('button', { name: /Animals.*Change/ }));
    fireEvent.click(within(screen.getByRole('list', { name: 'Topics' })).getByRole('button', { name: 'Colors' }));
    expect(screen.queryByRole('list', { name: 'Topics' })).not.toBeInTheDocument();
    unmount();
    open();
    await play();
    expect(SOUND_MATCH_TOPICS[1].words).toContain(asked());
  });

  it('shows the plan when no free game is left', async () => {
    mocks.reserve.mockResolvedValue(false);
    open();
    expect(screen.getByText('You have 7 free games left today.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    await waitFor(() => expect(screen.getByText('Allowance reached')).toBeInTheDocument());
    expect(screen.queryByRole('group', { name: 'Pictures' })).not.toBeInTheDocument();
  });

  it('says what to do in the first round only', async () => {
    open();
    await play();
    expect(screen.getByText('Tap the picture you hear')).toBeInTheDocument();
    await answer(true);
    expect(screen.queryByText('Tap the picture you hear')).not.toBeInTheDocument();
  });
});

describe('the other listening games', () => {
  it.each([
    ['Color Touch', ColorTouch, COLOR_TOUCH_TOPICS[0], { game_type: 'color_touch', category_id: 'colors', category_title: 'Colors' }],
    ['Number Tap', NumberTap, NUMBER_TAP_TOPICS[0], { game_type: 'number_tap', category_id: 'numbers', category_title: 'Numbers' }],
    ['Simon Says', SimonSays, SIMON_SAYS_TOPICS[0], { game_type: 'simon_says', category_id: 'body_parts', category_title: 'Body Parts' }],
  ])('%s is played by ear, and saved as before', async (_, Game, topic, saved) => {
    render(<GameTestRouter><Game /></GameTestRouter>);
    expect(screen.queryByRole('button', { name: /Change/ })).not.toBeInTheDocument(); // It has one topic
    await play();
    for (let round = 0; round < 10; round++) {
      const word = topic.words.find(one => screen.queryByRole('button', { name: `Hear ${one.chamorro} again` }))!;
      expect(mocks.speak).toHaveBeenLastCalledWith(word.chamorro);
      fireEvent.click(screen.getByRole('button', { name: word.english }));
      expect(screen.getByRole('status')).toHaveTextContent(`Right. ${word.chamorro} means ${word.english.toLowerCase()}.`);
      await act(async () => undefined);
      fireEvent.click(screen.getByRole('button', { name: round === 9 ? 'Finish' : 'Next' }));
      await act(async () => undefined);
    }
    expect(screen.getByRole('heading', { name: '10 of 10 right' })).toBeInTheDocument();
    expect(mocks.save.mock.calls).toEqual([[{ client_attempt_id: expect.any(String), score: 1375, moves: 10, pairs: 10, stars: 3, difficulty: 'easy', missed: [], ...saved }]]);
  });

  it('Number Tap shows each number with that many things', async () => {
    render(<GameTestRouter><NumberTap /></GameTestRouter>);
    await play();
    for (const choice of pictures()) {
      const number = NUMBER_TAP_TOPICS[0].words.findIndex(word => word.english === choice.getAttribute('aria-label')) + 1;
      expect(choice).toHaveTextContent(new RegExp(`^${number}`));
      expect(choice.querySelectorAll('svg')).toHaveLength(number);
    }
  });
});
