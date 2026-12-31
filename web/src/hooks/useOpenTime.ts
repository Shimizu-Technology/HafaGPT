import { useEffect, useRef, useState } from 'react';

/**
 * How long something has been on the screen, in milliseconds, over all its visits. Time in another tab,
 * with the phone asleep or away from the page doesn't count.
 * `before` is what earlier visits took. It's null when they didn't keep it, and then the time isn't known.
 * `run(false)` stops the time and `run(true)` lets it go on. `running` is how it begins.
 * `onLeave` gets the time whenever the page is hidden, closed or left, so that a reload doesn't lose it.
 */
export function useOpenTime(before: number | null, running = true, onLeave?: (total: number) => void) {
  const [clock] = useState(() => {
    let on = running;
    const now = () => (on && document.visibilityState === 'visible' ? performance.now() : null);
    let total = before;
    let since = now();
    const count = () => {
      if (total !== null && since !== null) total += Math.max(0, performance.now() - since);
      since = now();
      return total;
    };
    const run = (next: boolean) => { count(); on = next; since = now(); };
    return { count, run, restart: () => { total = 0; since = now(); } };
  });
  const leave = useRef(onLeave);
  useEffect(() => { leave.current = onLeave; });
  useEffect(() => {
    const keep = () => {
      const total = clock.count();
      if (total !== null) leave.current?.(total);
    };
    const onChange = () => { if (document.visibilityState === 'visible') clock.count(); else keep(); };
    document.addEventListener('visibilitychange', onChange);
    window.addEventListener('pagehide', keep);
    return () => {
      document.removeEventListener('visibilitychange', onChange);
      window.removeEventListener('pagehide', keep);
      keep();
    };
  }, [clock]);
  return clock;
}

/** What a result says: whole seconds, or nothing when it isn't known. */
export const inSeconds = (time: number | null) => time === null ? undefined : Math.round(time / 1000);
