import { useEffect, useState } from 'react';

/**
 * How long something has been on the screen, in milliseconds, over all its visits. Time in another tab,
 * with the phone asleep or away from the page doesn't count.
 * `before` is what earlier visits took. It's null when they didn't keep it, and then the time isn't known.
 */
export function useOpenTime(before: number | null) {
  const [clock] = useState(() => {
    const now = () => (document.visibilityState === 'visible' ? performance.now() : null);
    let total = before;
    let since = now();
    const count = () => {
      if (total !== null && since !== null) total += Math.max(0, performance.now() - since);
      since = now();
      return total;
    };
    return { count, restart: () => { total = 0; since = now(); } };
  });
  useEffect(() => {
    const onChange = () => { clock.count(); };
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, [clock]);
  return clock;
}

/** What a result says: whole seconds, or nothing when it isn't known. */
export const inSeconds = (time: number | null) => time === null ? undefined : Math.round(time / 1000);
