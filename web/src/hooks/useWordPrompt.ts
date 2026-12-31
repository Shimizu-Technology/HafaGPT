import { useCallback, useEffect, useRef, useState } from 'react';
import { useSpeech } from './useSpeech';

const TOO_LATE = 5000;

/**
 * Plays the word of a round. Someone can answer from the moment it sounds, or as soon as it's clear that it
 * won't: then the word on the screen can still be read out loud.
 */
export function useWordPrompt() {
  const { speak, stop, preload, openPlayer, isSpeaking, speechError } = useSpeech();
  const [ready, setReady] = useState(false);
  const [wait, setWait] = useState<'no' | 'loading' | 'late'>('no');
  const turn = useRef(0);
  const slow = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => { turn.current++; clearTimeout(slow.current); }, []);

  const say = useCallback(async (text: string) => {
    const mine = ++turn.current;
    clearTimeout(slow.current);
    setWait('loading');
    slow.current = setTimeout(() => { setWait('late'); setReady(true); }, TOO_LATE);
    try { await speak(text); } finally {
      if (mine === turn.current) { clearTimeout(slow.current); setWait('no'); setReady(true); }
    }
  }, [speak]);

  /** A new round: nothing can be answered until its word has played. */
  const ask = useCallback((text: string) => { setReady(false); void say(text); }, [say]);

  return { ask, say, stop, preload, openPlayer, ready, speaking: isSpeaking, loading: wait === 'loading', silent: wait === 'late' || (wait === 'no' && Boolean(speechError)) };
}
