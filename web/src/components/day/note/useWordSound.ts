import { useCallback, useRef } from 'react';

/**
 * Lets a tap on a word also play it through the PronunciationButton shown
 * beside it, so there is one sound path and one honest source label. Call
 * `play` in the tap handler, after flushSync has put the new word on screen.
 */
export function useWordSound() {
  const soundRef = useRef<HTMLDivElement>(null);
  const play = useCallback(() => {
    const button = soundRef.current?.querySelector('button');
    // A second quick tap would stop the word instead of playing it.
    if (button && button.getAttribute('aria-busy') !== 'true') button.click();
  }, []);
  return { soundRef, play };
}
