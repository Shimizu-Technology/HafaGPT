import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { RecordedSpeechOnly } from './recordedSpeech';
import { useSpeech } from './useSpeech';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const forVisitors = ({ children }: { children: ReactNode }) => <RecordedSpeechOnly.Provider value>{children}</RecordedSpeechOnly.Provider>;

/** Speech costs money per request, so nothing a visitor taps may ask for it. */
it.each([['Not A Recorded Line', 'es-ES'], ['What does it mean?', 'en-US']])('reads "%s" with the device voice for a visitor, never the paid one', async (text, lang) => {
  let utterance: SpeechSynthesisUtterance | undefined;
  const fetched = vi.fn<typeof fetch>(async () => Response.json({ words: {} }));
  vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
  vi.stubGlobal('speechSynthesis', { cancel: vi.fn(), getVoices: () => [], speak: vi.fn(value => { utterance = value; value.onstart?.(); }) });
  vi.stubGlobal('fetch', fetched);
  const view = renderHook(() => useSpeech(), { wrapper: forVisitors });
  await act(async () => { await view.result.current.preload(text); });
  await act(async () => { await view.result.current.speak(text); });
  await act(async () => { await view.result.current.speakFresh(text); });
  expect(utterance?.lang).toBe(lang);
  expect(view.result.current.playbackSource).toBe('device');
  expect(fetched.mock.calls.filter(([url]) => String(url).includes('/tts'))).toEqual([]);
  view.unmount();
});
