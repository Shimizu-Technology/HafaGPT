import { useEffect, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useMe } from '../hooks/useMe';
import { SuspendedPage } from './SuspendedPage';

/** What a suspended person can still read here, besides the page that tells them. */
const STILL_OPEN = ['/privacy', '/support'];
const LONGEST_TIMER_MS = 2 ** 31 - 1;

/** Shows a suspended person the page that says so. Everyone else gets the site at once, with no wait. */
export function AccountGate({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const { pathname } = useLocation();
  const { data: me } = useMe();
  const giftEndsAt = me?.gift_ends_at;

  // An open page asks again when the free gift ends, so it never offers what is over.
  useEffect(() => {
    const wait = giftEndsAt ? Date.parse(giftEndsAt) - Date.now() + 1000 : NaN;
    if (!(wait > 0 && wait <= LONGEST_TIMER_MS)) return;
    const timer = window.setTimeout(() => {
      for (const key of ['me', 'promo-status', 'usage-today']) void queryClient.invalidateQueries({ queryKey: [key] });
    }, wait);
    return () => window.clearTimeout(timer);
  }, [giftEndsAt, queryClient]);

  const suspended = me?.banned === true && !STILL_OPEN.includes(pathname.replace(/\/+$/, ''));
  // The page asked for may never load now, and this one is a good start too.
  useEffect(() => { if (suspended) window.__hafagptMarkBootSuccessful?.(); }, [suspended]);
  return suspended ? <SuspendedPage /> : <>{children}</>;
}
