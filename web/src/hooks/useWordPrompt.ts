import { useCallback, useEffect, useRef, useState } from 'react';
import { useSpeech } from './useSpeech';

const TOO_LATE = 5000;

/**
 * Plays the word of a round. Someone can answer from the moment it sounds, or as soon as it's clear that it
 * won't: then the word on the screen can still be read out loud.
 */
export function useWordPrompt() {
  const { speak, speakRecorded, stop: stopSpeech, preload, openPlayer, isSpeaking, speechError } = useSpeech();
  const [ready, setReady] = useState(false);
  const [wait, setWait] = useState<'no' | 'loading' | 'late'>('no');
  const turn = useRef(0);
  const slow = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => { turn.current++; clearTimeout(slow.current); }, []);

  const hear = useCallback(async (text: string, play: (text: string) => Promise<void>) => {
    const mine = ++turn.current;
    clearTimeout(slow.current);
    setWait('loading');
    slow.current = setTimeout(() => { setWait('late'); setReady(true); }, TOO_LATE);
    try { await play(text); } finally {
      if (mine === turn.current) { clearTimeout(slow.current); setWait('no'); setReady(true); }
    }
  }, []);

  /** Someone asked to hear this word. Without a recording, a voice may be made for it, and that costs money. */
  const say = useCallback((text: string) => hear(text, speak), [hear, speak]);
  /** A word that plays by itself: only its recording. Without one it waits for a tap. */
  const sayRecorded = useCallback((text: string) => hear(text, speakRecorded), [hear, speakRecorded]);

  /** Quiet, and done with the last word: whatever was wrong with it, or still on its way, says nothing about the next one. */
  const stop = useCallback(() => {
    turn.current++;
    clearTimeout(slow.current);
    setWait('no');
    setReady(true); // Nothing is on its way now, so there is nothing to wait for
    stopSpeech();
  }, [stopSpeech]);

  /** A new round: nothing can be answered until its word has played. */
  const ask = useCallback((text: string) => { setReady(false); void say(text); }, [say]);

  return { ask, say, sayRecorded, stop, preload, openPlayer, ready, speaking: isSpeaking, loading: wait === 'loading', silent: wait === 'late' || (wait === 'no' && Boolean(speechError)) };
}
