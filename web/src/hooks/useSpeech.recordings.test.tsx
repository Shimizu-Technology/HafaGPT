import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FakePlayer } from '../test/fakePlayer';

/** Each generated clip costs money, so a word with a recording is never asked for, however early the tap. */
const asked: string[] = [];
let sendList: (response: Response) => void;

beforeEach(() => {
  vi.resetModules();
  asked.length = 0;
  FakePlayer.install();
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

/** A signed-in member who is here before the list of recordings has arrived. */
async function early() {
  const { useSpeech } = await import('./useSpeech');
  const { setLiveSpeechAccount } = await import('../lib/liveSpeech');
  setLiveSpeechAccount(async () => 'token');
  return renderHook(() => useSpeech());
}

it('waits for the list of recordings before it asks for a clip', async () => {
  const view = await early();
  let ready!: Promise<void>;
  await act(async () => { ready = view.result.current.speak('katu'); });
  expect(asked).toEqual([]);
  await act(async () => { sendList(Response.json({ words: { katu: { file: 'katu.mp3' } } })); await ready; });
  expect(FakePlayer.played).toEqual([expect.stringContaining('/katu.mp3')]);
  await act(async () => { await view.result.current.speak('gapotulu'); });
  expect(asked).toEqual(['gapotulu']);
});

it('keeps a clip that was paid for when the word before it reports a late error', async () => {
  URL.revokeObjectURL = () => undefined;
  const view = await early();
  await act(async () => { sendList(Response.json({ words: {} })); });
  act(() => view.result.current.openPlayer());
  await act(async () => { await view.result.current.speak('gapotulu'); });
  await act(async () => { await view.result.current.speak('gapotulu'); });
  act(() => FakePlayer.last.onerror?.());
  expect(view.result.current.isSpeaking).toBe(true);
  await act(async () => { await view.result.current.speak('gapotulu'); });
  expect(asked).toEqual(['gapotulu']);
});

it('plays only a recording for a word nobody asked to hear, and asks for a clip only in a tap on the word', async () => {
  const view = await early();
  const turnOver = (word: string) => act(async () => { await view.result.current.speakRecorded(word); });

  await act(async () => {
    const early = view.result.current.speakRecorded('katu'); // It waits for the list
    expect(FakePlayer.played).toEqual([]);
    sendList(Response.json({ words: { katu: { file: 'katu.mp3' } } }));
    await early;
  });
  expect(FakePlayer.played).toEqual([expect.stringContaining('/katu.mp3')]);
  await turnOver('gapotulu'); // Not recorded
  expect(FakePlayer.played).toHaveLength(1);
  expect(view.result.current).toMatchObject({ speechError: null, isSpeaking: false }); // So the word says "Tap to hear it"

  FakePlayer.fails = () => true;
  await turnOver('katu');
  expect(view.result.current.speechError).toBeTruthy();
  expect(asked).toEqual([]);

  FakePlayer.fails = () => false;
  await act(async () => { await view.result.current.speak('gapotulu'); });
  expect(asked).toEqual(['gapotulu']);
});

it('tells which words have a recording once the list is here, and asks for no clip', async () => {
  const { useRecordings } = await import('./useSpeech');
  const { result } = renderHook(() => useRecordings());
  expect(result.current('katu')).toBe(false);
  await act(async () => { sendList(Response.json({ words: { katu: { file: 'katu.mp3' } } })); });
  expect([result.current('Katu'), result.current('gapotulu')]).toEqual([true, false]);
  expect(asked).toEqual([]);
});
