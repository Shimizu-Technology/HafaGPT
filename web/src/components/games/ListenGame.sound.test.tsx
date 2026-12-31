import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { COLOR_TOUCH_TOPICS, NUMBER_TAP_TOPICS, PICTURE_PAIRS_TOPICS, SIMON_SAYS_TOPICS, SOUND_MATCH_TOPICS } from '../../data/listeningWords';
import { setLiveSpeechAccount } from '../../lib/liveSpeech';
import { FakePlayer } from '../../test/fakePlayer';
import { GameTestRouter } from '../../test/GameTestRouter';
import { SoundMatch } from '../SoundMatch';

vi.mock('@clerk/clerk-react', () => ({ useUser: () => ({ isSignedIn: true }) }));
vi.mock('../../hooks/useSubscription', () => ({ useSubscription: () => ({ canUse: () => true, usage: {}, reserveUse: async () => ({ success: true }), getCount: () => 3, getLimit: () => 10 }) }));
vi.mock('../../hooks/useGamesQuery', () => ({ useSaveGameResult: () => ({ mutate: vi.fn(), reset: vi.fn(), isPending: false, isError: false, isSuccess: false }) }));
vi.mock('../../hooks/useTheme', () => ({ useTheme: () => ({ theme: 'light', toggleTheme: vi.fn() }) }));

/** The game with its real sound, up to the network and the player. Each clip that is made costs money, so they are counted, and
 * then refused, because a clip that was made is kept for the next test. */
const recorded: Record<string, { file: string }> = JSON.parse(readFileSync('public/audio_manifest.json', 'utf8')).words;
const clips: string[] = [];
let list: () => Promise<Response>;
let bundled: () => Promise<Response>;
const gone = async () => new Response('', { status: 503 });
const there = async () => Response.json({ words: recorded });

beforeEach(() => {
  // Each test starts well after the one before, so it reads the list again.
  vi.useFakeTimers({ now: (Date.now() + 3_600_000 * (1 + Math.floor(performance.now()))) });
  FakePlayer.install();
  URL.createObjectURL = () => 'blob:clip';
  URL.revokeObjectURL = () => undefined;
  clips.length = 0;
  list = bundled = there;
  setLiveSpeechAccount(async () => 'token');
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes('/api/tts')) { clips.push((init!.body as URLSearchParams).get('text')!); return gone(); }
    return url.includes('/api/audio/manifest') ? list() : bundled();
  }));
});
afterEach(() => { setLiveSpeechAccount(null); vi.unstubAllGlobals(); vi.useRealTimers(); });

const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const pictures = () => within(screen.getByRole('group', { name: 'Pictures' })).getAllByRole('button');
const panel = () => screen.getByRole('button', { name: /^Hear .+ again$/ });
const word = () => panel().getAttribute('aria-label')!.replace(/^Hear | again$/g, '');
const words = () => FakePlayer.played.filter(url => !url.startsWith('blob:'));
const play = async () => {
  render(<GameTestRouter><SoundMatch /></GameTestRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Play' }));
  await pass(0);
};
/** No sound came, but the word can be read and the round answered. Only a tap on the word may have a clip made. */
const goesOnWithoutSound = async () => {
  expect(panel()).toHaveTextContent('No sound. Tap again, or read it out loud.');
  expect(panel()).toHaveTextContent(word());
  expect(clips).toEqual([]);
  const missing = word();
  fireEvent.click(panel());
  await pass(9000);
  expect(clips).toEqual([missing]);
  fireEvent.click(pictures()[0]);
  await pass(9000);
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  await pass(9000);
  expect(screen.getByText('2 of 10')).toBeInTheDocument();
  expect(pictures()[0]).toHaveAttribute('aria-disabled', 'false');
  expect(clips).toEqual([missing]);
};

// First, because a list that was once read is kept.
it('can be played when the list of recordings fails twice', async () => {
  list = bundled = gone;
  await play();
  await goesOnWithoutSound();
});

it('waits for a slow list, and then says the word', async () => {
  vi.setSystemTime(Date.now() + 60_000);
  list = () => new Promise(done => { setTimeout(() => done(Response.json({ words: recorded })), 3000); });
  await play();
  await pass(3000);
  expect(words()).toHaveLength(1);
  expect(pictures()[0]).toHaveAttribute('aria-disabled', 'false');
  expect(clips).toEqual([]);
});

it('can be played when the file of a word is missing', async () => {
  FakePlayer.fails = url => !url.startsWith('blob:');
  await play();
  await goesOnWithoutSound();
});

it('can be played when a file takes longer than eight seconds', async () => {
  FakePlayer.hangs = url => !url.startsWith('blob:');
  await play();
  expect(pictures()[0]).toHaveAttribute('aria-disabled', 'true');
  await pass(5000);
  expect(pictures()[0]).toHaveAttribute('aria-disabled', 'false');
  await pass(4000);
  await goesOnWithoutSound();
});

it('has a recording for every word the listening games say', () => {
  const known = new Set(Object.keys(recorded).flatMap(text => [text, text.toLowerCase()]));
  const said = [SOUND_MATCH_TOPICS, COLOR_TOUCH_TOPICS, NUMBER_TAP_TOPICS, SIMON_SAYS_TOPICS, PICTURE_PAIRS_TOPICS].flat().flatMap(topic => topic.words).flatMap(one => [one.chamorro, one.said ?? one.chamorro]);
  expect(['Bunitu!', ...said].filter(text => ![text, text.toLowerCase(), `${text.toLowerCase()}!`].some(one => known.has(one)))).toEqual([]);
});
