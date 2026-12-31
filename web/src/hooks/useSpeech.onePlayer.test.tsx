import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useSpeech } from './useSpeech';

/** Every sound of a game goes through one player, so a sound that is cut off must leave the next one alone. */
class Player {
  static all: Player[] = [];
  static played: string[] = [];
  src: string;
  error: { code: number } | null = null;
  onloadeddata: (() => void) | null = null;
  oncanplaythrough: (() => void) | null = null;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(src = '') { this.src = src; Player.all.push(this); }
  load() { /* The test says when it has loaded */ }
  pause() { /* nothing to pause */ }
  removeAttribute() { this.src = ''; }
  play() { Player.played.push(this.src.split('?')[0].split('/').pop()!); return Promise.resolve(); }
}

beforeEach(() => {
  Player.all = [];
  Player.played = [];
  vi.stubGlobal('Audio', Player);
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ words: { katu: { file: 'katu.mp3' }, babui: { file: 'babui.mp3' } } })));
  URL.createObjectURL = () => 'blob:silence';
  URL.revokeObjectURL = () => undefined;
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

/** Opens the player, starts one word and cuts it off with another before it has loaded. */
async function cutOff() {
  const view = renderHook(() => useSpeech());
  await act(() => new Promise(resolve => setTimeout(resolve, 20))); // The list of recordings
  vi.useFakeTimers();
  act(() => view.result.current.openPlayer());
  Player.played = [];
  await act(async () => { void view.result.current.speak('katu'); });
  await act(async () => { vi.advanceTimersByTime(4000); });
  await act(async () => { void view.result.current.speak('babui'); });
  expect(Player.all).toHaveLength(1);
  return { view, player: Player.all[0] };
}

it('plays the next word also when the time of the one before runs out', async () => {
  const { view, player } = await cutOff();
  await act(async () => { vi.advanceTimersByTime(4500); });
  await act(async () => player.onloadeddata?.());
  expect(Player.played).toEqual(['babui.mp3']);
  expect(view.result.current.speechError).toBeNull();
});

it('does not take a late error of the word before for its own', async () => {
  const { view, player } = await cutOff();
  await act(async () => player.onerror?.());
  await act(async () => player.onloadeddata?.());
  expect(Player.played).toEqual(['babui.mp3']);
  expect(view.result.current.speechError).toBeNull();
});

it('lets go of the word before while the next one is still being asked for', async () => {
  const { view, player } = await cutOff();
  const pause = vi.spyOn(player, 'pause');
  const lateForKatu = player.onloadeddata;
  await act(async () => { void view.result.current.speak('gapotulu'); }); // Not recorded, so nothing loads yet
  expect(lateForKatu).not.toBeNull();
  expect(player.onloadeddata).toBeNull();
  await act(async () => { void view.result.current.speak('katu'); });
  pause.mockClear();
  await act(async () => lateForKatu?.());
  expect(pause).not.toHaveBeenCalled();
});

/** An iPhone after a sleep: the player plays by itself again only after it was started in a tap. */
function sleepy() {
  const phone = { asleep: false, inTap: false };
  vi.spyOn(Player.prototype, 'play').mockImplementation(function (this: Player) {
    if (phone.inTap) phone.asleep = false;
    if (phone.asleep) return Promise.reject(new DOMException('', 'NotAllowedError'));
    Player.played.push(this.src.split('?')[0].split('/').pop()!);
    return Promise.resolve();
  });
  vi.spyOn(Player.prototype, 'load').mockImplementation(function (this: Player) { queueMicrotask(() => this.onloadeddata?.()); });
  /** Only what runs in the tap itself counts, and not what comes after the sound has loaded. */
  const tap = (ask: () => unknown) => act(async () => { phone.inTap = true; void ask(); phone.inTap = false; await new Promise(resolve => setTimeout(resolve, 5)); });
  return { phone, tap };
}

it('plays a word again in the first tap after the phone slept', async () => {
  const { phone, tap } = sleepy();
  const { result } = renderHook(() => useSpeech());
  await act(() => new Promise(resolve => setTimeout(resolve, 20)));
  await tap(() => { result.current.openPlayer(); });
  await act(() => result.current.speakRecorded('katu'));
  expect(Player.played).toEqual(['blob:silence', 'katu.mp3']);

  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
  document.dispatchEvent(new Event('visibilitychange'));
  hidden.mockRestore();
  phone.asleep = true;
  Player.played = [];
  await tap(() => result.current.speak('babui'));
  expect(Player.played).toEqual(['blob:silence', 'babui.mp3']);
  await act(() => result.current.speakRecorded('katu')); // And the next one by itself
  expect(Player.played).toEqual(['blob:silence', 'babui.mp3', 'katu.mp3']);
  expect(Player.all).toHaveLength(1);
});

it('asks for a tap when a sound is refused, and that tap plays it', async () => {
  const { phone, tap } = sleepy();
  const { result } = renderHook(() => useSpeech());
  await act(() => new Promise(resolve => setTimeout(resolve, 20)));
  await tap(() => { result.current.openPlayer(); });
  phone.asleep = true;
  Player.played = [];
  await act(() => result.current.speakRecorded('katu'));
  expect(result.current.speechError).toBe('Tap to hear it.');
  await tap(() => result.current.speak('katu'));
  expect(Player.played).toEqual(['blob:silence', 'katu.mp3']);
  expect(result.current.speechError).toBeNull();
});
