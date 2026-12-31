import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useWordPrompt } from './useWordPrompt';

/** The real sound, with a list of one recording whose file fails or never gets there. */
let file: 'fails' | 'hangs';
class Player {
  error = { code: 4 };
  onerror: (() => void) | null = null;
  load() { if (file === 'fails') queueMicrotask(() => this.onerror?.()); }
  pause() { /* nothing to pause */ }
  removeAttribute() { /* no source */ }
  play() { return Promise.resolve(); }
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('Audio', Player);
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ words: { Katu: { file: 'katu.mp3' } } })));
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const open = async () => { const view = renderHook(() => useWordPrompt()); await pass(0); return view.result; };
const quiet = { silent: false, loading: false, ready: true };

it('forgets a word that failed when the next card has nothing to say', async () => {
  file = 'fails';
  const sound = await open();
  act(() => { void sound.current.sayRecorded('Katu'); });
  await pass(0);
  expect(sound.current.silent).toBe(true);
  act(() => sound.current.stop());
  expect(sound.current).toMatchObject(quiet);
});

it('forgets a word that is still loading, also when its time is up later', async () => {
  file = 'hangs';
  const sound = await open();
  act(() => { void sound.current.sayRecorded('Katu'); });
  await pass(1000);
  expect(sound.current.loading).toBe(true);
  act(() => sound.current.stop());
  expect(sound.current).toMatchObject(quiet);
  await pass(10_000);
  expect(sound.current).toMatchObject(quiet);
});

it('does not leave a round waiting for a word that was stopped', async () => {
  file = 'hangs';
  const sound = await open();
  act(() => sound.current.ask('Katu'));
  expect(sound.current.ready).toBe(false);
  act(() => sound.current.stop());
  expect(sound.current).toMatchObject(quiet);
  act(() => sound.current.ask('Katu'));
  expect(sound.current.ready).toBe(false);
  await pass(5000);
  expect(sound.current).toMatchObject({ silent: true, ready: true });
});
