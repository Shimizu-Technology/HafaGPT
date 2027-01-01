import { useState } from 'react';
import type { SourceInfo } from '../types/source';
import { useSession } from '@clerk/clerk-react';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

export interface ShareInfo {
  share_id: string;
  share_url: string;
  expires_at: string | null;
  created_at: string;
  view_count?: number;
}

// Construct share URL using current origin (works for both localhost and production)
function buildShareUrl(shareId: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://hafagpt.com';
  return `${origin}/share/${shareId}`;
}

/** After this a stop counts as not confirmed, so nobody waits on a connection that never answers. */
export const STOP_LIMIT_MS = 10_000;

// A chat whose link is being removed: a new link for it waits for the answer, or it would
// be handed the one that is about to go.
const stopping = new Map<string, Promise<boolean>>();

export function useShareConversation() {
  // Ask for tokens from the sign-in this was opened with, not from whoever is signed in by the
  // time a button is tapped. The server answers another account's "stop" with the same
  // "not found" as for a link that is already gone. Not `useAccountRequest`: that cancels its
  // requests on unmount, and closing the window must not cancel a stop.
  const { session } = useSession();
  const [openedWith] = useState(session);
  const getToken = async () => openedWith?.getToken() ?? null;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /** `wanted` is asked right before the link is made: a window closed while it waited makes none. */
  const createShare = async (conversationId: string, wanted: () => boolean = () => true, expiresInDays?: number): Promise<ShareInfo | null> => {
    setLoading(true);
    setError(null);
    
    try {
      await stopping.get(conversationId);
      const token = await getToken();
      if (!token) {
        throw new Error('Not authenticated');
      }
      if (!wanted()) return null;

      const response = await fetch(`${API_URL}/api/conversations/${conversationId}/share`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ expires_in_days: expiresInDays || null }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.detail || 'Failed to create share link');
      }

      const data = await response.json();
      // Override share_url with client-side constructed URL (works for localhost and prod)
      return {
        ...data,
        share_url: buildShareUrl(data.share_id),
      } as ShareInfo;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to create share link';
      setError(message);
      return null;
    } finally {
      setLoading(false);
    }
  };

  const getShareInfo = async (conversationId: string): Promise<ShareInfo | null> => {
    try {
      const token = await getToken();
      if (!token) return null;

      const response = await fetch(`${API_URL}/api/conversations/${conversationId}/share`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (response.status === 404) {
        return null; // No share exists
      }

      if (!response.ok) {
        return null;
      }

      const data = await response.json();
      // Override share_url with client-side constructed URL
      return {
        ...data,
        share_url: buildShareUrl(data.share_id),
      } as ShareInfo;
    } catch {
      return null;
    }
  };

  const removeLink = async (conversationId: string, signal: AbortSignal): Promise<boolean> => {
    setLoading(true);
    setError(null);
    
    try {
      const token = await getToken();
      if (!token) {
        throw new Error('Not authenticated');
      }
      // Too late to send it now: whoever asked was already told it couldn't be confirmed.
      if (signal.aborted) return false;

      const response = await fetch(`${API_URL}/api/conversations/${conversationId}/share`, {
        method: 'DELETE',
        signal,
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        const data = await response.json();
        // Already gone, for example stopped in another tab or deleted with its chat. The request
        // is always the owner's, so this can't mean "not yours".
        if (response.status === 404 && typeof data.detail === 'string' && data.detail.startsWith('Share not found')) return true;
        throw new Error(data.detail || 'Failed to revoke share link');
      }

      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to revoke share link';
      setError(message);
      return false;
    } finally {
      setLoading(false);
    }
  };

  const revokeShare = async (conversationId: string): Promise<boolean> => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const answer = Promise.race([
      removeLink(conversationId, controller.signal),
      new Promise<boolean>(resolve => { timer = setTimeout(() => { controller.abort(); resolve(false); }, STOP_LIMIT_MS); }),
    ]);
    stopping.set(conversationId, answer);
    try {
      return await answer;
    } finally {
      clearTimeout(timer);
      if (stopping.get(conversationId) === answer) stopping.delete(conversationId);
    }
  };

  return {
    createShare,
    getShareInfo,
    revokeShare,
    loading,
    error,
  };
}

// Hook to fetch a shared conversation (public, no auth needed)
export function useSharedConversation(shareId: string | undefined) {
  const [data, setData] = useState<{
    share_id: string;
    title: string;
    created_at: string;
    messages: Array<{
      id: number;
      role: string;
      content: string;
      timestamp: string;
      sources: SourceInfo[];
      used_rag: boolean;
      used_web_search: boolean;
    }>;
    view_count: number;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchSharedConversation = async () => {
    if (!shareId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`${API_URL}/api/share/${shareId}`);

      if (response.status === 404) {
        throw new Error('Share link not found');
      }

      if (response.status === 410) {
        throw new Error('This share link has expired');
      }

      if (!response.ok) {
        throw new Error('Failed to load shared conversation');
      }

      const result = await response.json();
      setData(result);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load conversation';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  // Fetch on mount and when shareId changes
  useState(() => {
    fetchSharedConversation();
  });

  return { data, loading, error, refetch: fetchSharedConversation };
}
