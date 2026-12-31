import { useEffect, useRef } from 'react';

/** Say the first word when a game opens from a tap. A page opened by its address stays quiet until something is tapped. */
export function usePlayOnOpen(play: () => void) {
  const latest = useRef(play);
  useEffect(() => {
    if (!navigator.userActivation?.hasBeenActive) return;
    const timer = window.setTimeout(() => latest.current(), 0);
    return () => window.clearTimeout(timer);
  }, []);
}
