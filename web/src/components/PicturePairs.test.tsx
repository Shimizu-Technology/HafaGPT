import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { PICTURE_PAIRS_TOPICS } from '../data/listeningWords';
import { GameTestRouter } from '../test/GameTestRouter';
import { PicturePairs } from './PicturePairs';

const mocks = vi.hoisted(() => ({ speak: vi.fn(), tapped: vi.fn(), openPlayer: vi.fn(), save: vi.fn() }));
vi.mock('@clerk/clerk-react', () => ({ useUser: () => ({ isSignedIn: true }) }));
vi.mock('../hooks/useSubscription', () => ({ useSubscription: () => ({ canUse: () => true, usage: {}, reserveUse: async () => ({ success: true }), getCount: () => 3, getLimit: () => 10 }) }));
vi.mock('../hooks/useSpeech', () => ({ useSpeech: () => ({ speak: mocks.tapped, speakRecorded: mocks.speak, openPlayer: mocks.openPlayer, stop: vi.fn(), isSpeaking: false, speechError: null }) }));
vi.mock('../hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));
vi.mock('./UpgradePrompt', () => ({ UpgradePrompt: () => null }));
vi.mock('../hooks/useGamesQuery', async () => {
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
});

const cards = () => screen.getAllByRole('listitem').map(item => within(item).getByRole('button'));
const tap = async (at: number) => { fireEvent.click(cards()[at]); await act(async () => undefined); return cards()[at].getAttribute('aria-label')!.replace(', found', ''); };
const play = async () => { fireEvent.click(screen.getByRole('button', { name: 'Play' })); await screen.findByText('0 of 4 pairs'); };

it('says every card that is turned, and saves the board as before', async () => {
  render(<GameTestRouter><PicturePairs /></GameTestRouter>);
  await play();
  expect(mocks.openPlayer).toHaveBeenCalledOnce();
  expect(cards()).toHaveLength(8);
  expect(mocks.speak).not.toHaveBeenCalled();
  const places: Record<string, number[]> = {};
  for (let at = 0; at < 8; at++) (places[await tap(at)] ??= []).push(at);
  const words = PICTURE_PAIRS_TOPICS[0].words;
  expect(mocks.speak.mock.calls.map(([word]) => words.find(one => one.chamorro === word)!.english).sort()).toEqual(Object.keys(places).flatMap(name => [name, name]).sort());

  for (const [name, [first, second]] of Object.entries(places)) {
    if (/found/.test(cards()[first].getAttribute('aria-label')!)) continue;
    await tap(first);
    await tap(second);
    expect(cards()[second]).toHaveAccessibleName(`${name}, found`);
    expect(screen.getByRole('status')).toHaveTextContent('A pair.');
  }
  const finish = screen.getByRole('button', { name: 'Finish' });
  expect(finish).toHaveFocus();
  expect(mocks.save).toHaveBeenCalledOnce(); // Before Finish, for whoever leaves now
  const warned = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(warned);
  expect(warned.defaultPrevented).toBe(false);
  act(() => { finish.click(); finish.click(); });
  expect(screen.getByRole('heading', { name: '4 pairs found' })).toHaveFocus();
  expect(mocks.save).toHaveBeenCalledOnce();
  const saved = mocks.save.mock.calls[0][0];
  expect(saved).toEqual({
    client_attempt_id: expect.any(String), game_type: 'picture_pairs', difficulty: 'easy', category_id: 'animals', category_title: 'Animals',
    score: 400 - 10 * (saved.moves - 4), stars: expect.any(Number), moves: expect.any(Number), pairs: 4, time_seconds: expect.any(Number),
  });
});

it('leaves two different cards up, so there is time to look', async () => {
  const random = vi.spyOn(Math, 'random').mockReturnValue(0); // No pair side by side
  render(<GameTestRouter><PicturePairs /></GameTestRouter>);
  await play();
  random.mockRestore();
  expect(await tap(0)).not.toBe(await tap(1));
  expect(screen.getByText('Not the same. Tap another card.')).toBeInTheDocument();
  expect(cards().filter(card => !/face down/.test(card.getAttribute('aria-label')!))).toHaveLength(2);
  await tap(2);
  expect(cards()[0]).toHaveAccessibleName('Card 1, face down');
});

it('has more pairs for whoever wants them', async () => {
  render(<GameTestRouter><PicturePairs /></GameTestRouter>);
  fireEvent.click(screen.getByRole('button', { name: /Animals, 4 pairs.*Change/ }));
  fireEvent.click(within(screen.getByRole('list', { name: 'Topics' })).getByRole('button', { name: 'Food' }));
  fireEvent.click(screen.getByRole('button', { name: '8 pairs' }));
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  await screen.findByText('0 of 8 pairs');
  expect(cards()).toHaveLength(16);
});
