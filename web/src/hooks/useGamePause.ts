import { useEffect, useState } from 'react';

/** Pauses a game that moves. It also pauses by itself when the page is hidden: nobody can answer in another tab.
 * `moves` is false while something else holds the game still, such as the question about leaving. */
export function useGamePause(moves: boolean) {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (!moves) return;
    const pause = () => { if (document.hidden) setPaused(true); };
    document.addEventListener('visibilitychange', pause);
    return () => document.removeEventListener('visibilitychange', pause);
  }, [moves]);
  return [paused, setPaused] as const;
}
