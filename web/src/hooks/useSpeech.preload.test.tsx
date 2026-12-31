import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

/** Each generated clip costs money, so a word with a recording is never asked for, however early the tap. */
const asked: string[] = [];
let sendList: (response: Response) => void;

beforeEach(() => {
  vi.resetModules();
  asked.length = 0;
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
