import { act, render, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { LiveSpeechAccount } from '../components/LiveSpeechAccount';
import { setLiveSpeechAccount } from '../lib/liveSpeech';
import { useSpeech } from './useSpeech';

const auth = vi.hoisted(() => ({ isSignedIn: false as boolean | undefined, userId: null as string | null, getToken: async (): Promise<string | null> => 'member-token' }));
vi.mock('@clerk/clerk-react', () => ({ useAuth: () => auth }));

type Speech = ReturnType<typeof useSpeech>;
let spoken: string[];
let ttsCalls: RequestInit[];
let ttsStatus: number;

beforeEach(() => {
  spoken = []; ttsCalls = []; ttsStatus = 503;
  Object.assign(auth, { isSignedIn: false, userId: null, getToken: async () => 'member-token' });
  vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
  vi.stubGlobal('speechSynthesis', { cancel: vi.fn(), speak: vi.fn(value => { spoken.push(value.text); value.onstart?.(); }) });
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    if (!url.endsWith('/api/tts')) return Response.json({ words: {} });
    ttsCalls.push(init);
    return Response.json({ detail: 'refused' }, { status: ttsStatus });
  }));
});
afterEach(() => { setLiveSpeechAccount(null); vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

async function listen(text: string) {
  const view = renderHook(() => useSpeech());
  await act(async () => { await view.result.current.preload(text); });
  await act(async () => { await view.result.current.speak(text); });
  return view;
}

it.each([['signed out', false], ['while sign-in is still loading', undefined]])('%s: uses the device voice and never asks for live speech', async (_name, isSignedIn) => {
  auth.isSignedIn = isSignedIn;
  render(<LiveSpeechAccount />);
  const view = await listen('Unrecorded line');
  expect(ttsCalls).toHaveLength(0);
  expect(spoken).toEqual(['Unrecorded line']);
  expect(view.result.current).toMatchObject({ playbackSource: 'device', speechError: null });
});

it('sends the member’s own sign-in, and stops when they sign out', async () => {
  Object.assign(auth, { isSignedIn: true, userId: 'user_a' });
  const account = render(<LiveSpeechAccount />);
  await listen('Member line');
  expect(ttsCalls.length).toBeGreaterThan(0);
  for (const { headers } of ttsCalls) expect(headers).toMatchObject({ Authorization: 'Bearer member-token' });

  Object.assign(auth, { isSignedIn: false, userId: null });
  account.rerender(<LiveSpeechAccount />);
  ttsCalls.length = 0;
  await listen('Line after signing out');
  expect(ttsCalls).toHaveLength(0);
});

it.each([401, 413, 429, 503])('falls back to the device voice on %s, with no error and no stuck button', async status => {
  Object.assign(auth, { isSignedIn: true, userId: 'user_a' });
  render(<LiveSpeechAccount />);
  ttsStatus = status;
  const view = await listen(`Refused with ${status}`);
  expect(spoken).toEqual([`Refused with ${status}`]);
  expect(view.result.current).toMatchObject({ playbackSource: 'device', speechError: null, isPreloading: false });
});

it.each([
  ['there is no token', async () => null],
  ['the token fails', async () => { throw new Error('offline'); }],
  ['the token never comes', () => new Promise<string>(() => {})],
] as [string, () => Promise<string | null>][])('uses the device voice when %s', async (name, getToken) => {
  vi.useFakeTimers();
  Object.assign(auth, { isSignedIn: true, userId: 'user_a', getToken });
  render(<LiveSpeechAccount />);
  const view = renderHook(() => useSpeech());
  await act(async () => { const speaking = view.result.current.speak(name); await vi.advanceTimersByTimeAsync(5000); await speaking; });
  expect(ttsCalls).toHaveLength(0);
  expect(spoken).toEqual([name]);
});

const ways: [string, (view: Speech, text: string) => Promise<unknown>][] = [
  ['playing', (view, text) => view.speak(text)],
  ['playing fresh', (view, text) => view.speakFresh(text)],
  ['preloading', (view, text) => view.preload(text)],
];
it.each(ways.flatMap(([name, ask]) => [[name, 'signs out', null, ask], [name, 'changes to another account', 'user_b', ask]] as const))('sends nothing when the member is %s and %s before the token arrives', async (name, change, nextUser, ask) => {
  let arrive!: (token: string) => void;
  Object.assign(auth, { isSignedIn: true, userId: 'user_a', getToken: () => new Promise<string>(resolve => { arrive = resolve; }) });
  const account = render(<LiveSpeechAccount />);
  const view = renderHook(() => useSpeech());
  const text = `${name}, ${change}`;
  let asking!: Promise<unknown>;
  await act(async () => { asking = ask(view.result.current, text); await vi.waitFor(() => expect(arrive).toBeTypeOf('function')); });

  Object.assign(auth, { isSignedIn: nextUser !== null, userId: nextUser });
  account.rerender(<LiveSpeechAccount />);
  await act(async () => { arrive('first-member-token'); await asking; });

  expect(ttsCalls).toHaveLength(0);
  expect(spoken).toEqual(name === 'preloading' ? [] : [text]);
  expect(view.result.current).toMatchObject({ speechError: null, isPreloading: false });
});
