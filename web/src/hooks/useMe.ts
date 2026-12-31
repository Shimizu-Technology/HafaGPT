import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@clerk/clerk-react';
import { useAccountRequest } from './useAccountRequest';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

/** Who the signed-in person is here, from the server. */
export interface Me {
  admin: boolean;
  owner: boolean;
  /** Can sign in, manage their plan and delete their account, and nothing else. */
  banned: boolean;
  /** Null when it can't be told: show neither Free nor an upgrade. */
  premium: boolean | null;
  premium_from: 'friends_family' | 'given' | 'gift' | 'plan' | null;
  plan_name: string | null;
  gift_ends_at: string | null;
}

/** `refetchInterval` is for a page that waits for a change, such as a checkout. */
export function useMe(refetchInterval: number | false = false) {
  const { sessionId } = useAuth();
  const owner = useAccountRequest();
  return useQuery<Me>({
    // The answer belongs to this sign-in: signing in again asks again.
    queryKey: ['me', owner.ownerId, sessionId],
    queryFn: ({ signal }) => owner.request(`${API_URL}/api/me`, { signal }),
    enabled: !!owner.ownerId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: true,
    // Offline, this fails and says so instead of waiting in silence.
    networkMode: 'always',
    refetchOnReconnect: true,
    refetchInterval,
  });
}
