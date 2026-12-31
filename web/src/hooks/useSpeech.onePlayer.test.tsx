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
  constructor(src: string) { this.src = src; Player.all.push(this); }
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
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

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
