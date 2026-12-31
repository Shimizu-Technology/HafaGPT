import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

/** Each generated clip costs money, so a word with a recording is never asked for, however early the tap. */
const asked: string[] = [];
let sendList: (response: Response) => void;

/** A player that loads at once, or can't load anything. */
class Player {
  static last: Player;
  src: string;
  onloadeddata: (() => void) | null = null;
  duration = 1;
  static broken = false;
  static played: string[] = [];
  error: { code: number } | null = null;
  onerror: (() => void) | null = null;
  constructor(url = '') { this.src = url; Player.last = this; }
  load() { queueMicrotask(() => { if (!Player.broken) this.onloadeddata?.(); else { this.error = { code: 4 }; this.onerror?.(); } }); }
  pause() { /* nothing to pause */ }
  removeAttribute() { /* no source */ }
  play() { Player.played.push(this.src); return Promise.resolve(); }
}

beforeEach(() => {
  vi.resetModules();
  asked.length = 0;
  Player.broken = false;
  Player.played = [];
  vi.stubGlobal('Audio', Player);
  vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => {
    if (url.includes('/api/tts')) {
      asked.push((init!.body as URLSearchParams).get('text')!);
      return Promise.resolve(Response.json({ audio: btoa('sound') }));
    }
    if (url.includes('/api/audio/manifest')) return new Promise<Response>(resolve => { sendList = resolve; });
    return Promise.resolve(new Response('', { status: 404 }));
  }));
  URL.createObjectURL = () => 'blob:clip';
});
afterEach(() => { vi.unstubAllGlobals(); });

/** A signed-in member who taps before the list of recordings has arrived. */
async function tapEarly(...words: string[]) {
  const { useSpeech } = await import('./useSpeech');
  const { setLiveSpeechAccount } = await import('../lib/liveSpeech');
  setLiveSpeechAccount(async () => 'token');
  const view = renderHook(() => useSpeech());
  let ready: Promise<boolean[]>;
  await act(async () => { ready = Promise.all(words.map(word => view.result.current.preload(word))); });
  expect(asked).toEqual([]);
  return { view, ready: ready! };
}

it('waits for the list of recordings before it asks for a clip', async () => {
  const { view, ready } = await tapEarly('katu', 'babui', 'gapotulu', 'gapotulu');
  await act(async () => { sendList(Response.json({ words: { katu: { file: 'katu.mp3' }, babui: { file: 'babui.mp3' } } })); await ready; });
  expect(await ready).toEqual([true, true, true, true]);
  expect(asked).toEqual(['gapotulu']);
  expect(view.result.current.isPreloading).toBe(false);
});

it('asks for nothing ahead of time when the list never arrives', async () => {
  const { ready } = await tapEarly('katu', 'babui');
  await act(async () => { sendList(new Response('', { status: 503 })); await ready; });
  expect(await ready).toEqual([false, false]);
  expect(asked).toEqual([]);
});

it('keeps a clip that was paid for when the word before it reports a late error', async () => {
  URL.revokeObjectURL = () => undefined;
  const { view, ready } = await tapEarly('gapotulu');
  await act(async () => { sendList(Response.json({ words: {} })); await ready; });
  act(() => view.result.current.openPlayer());
  await act(async () => { await view.result.current.speak('gapotulu'); });
  act(() => Player.last.onerror?.());
  expect(view.result.current.isSpeaking).toBe(true);
  await act(async () => { await view.result.current.speak('gapotulu'); });
  expect(asked).toEqual(['gapotulu']);
});

it('plays only a recording for a word nobody asked to hear, and asks for a clip only in a tap on the word', async () => {
  const { view } = await tapEarly();
  const turnOver = (word: string) => act(async () => { await view.result.current.speakRecorded(word); });

  await turnOver('katu'); // The list isn't there yet
  await act(async () => { sendList(Response.json({ words: { katu: { file: 'katu.mp3' } } })); });
  await turnOver('gapotulu'); // Not recorded
  expect(Player.played).toEqual([]);
  expect(view.result.current.speechError).toBeNull(); // So the word says "Tap to hear it"

  await turnOver('katu');
  expect(Player.played).toEqual([expect.stringContaining('/katu.mp3')]);
  Player.broken = true;
  await turnOver('katu');
  expect(view.result.current.speechError).toBeTruthy();
  expect(asked).toEqual([]);

  Player.broken = false;
  await act(async () => { await view.result.current.speak('gapotulu'); });
  expect(asked).toEqual(['gapotulu']);
});
