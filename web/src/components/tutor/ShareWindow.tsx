import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Eye, Link2, X } from 'lucide-react';
import { useModalAccessibility } from '../../hooks/useModalAccessibility';
import { useShareConversation, type ShareInfo } from '../../hooks/useShareConversation';
import { Button } from '../Button';
import { PageLoading } from '../PageState';

interface ShareWindowProps {
  /** The chat this window was opened for. Another one may be open behind it. */
  conversationId: string;
  viewport: { top: number; height: number };
  onClose: () => void;
  /** The server confirmed that the link is gone. */
  onStopped: () => void;
  /** Stopping failed after the window was closed, so the window can't say it. */
  onStopFailed: () => void;
}

/** Every button here acts on `conversationId`. Give each chat its own `key`. */
export function ShareWindow({ conversationId, viewport, onClose, onStopped, onStopFailed }: ShareWindowProps) {
  const { createShare, revokeShare } = useShareConversation();
  const [info, setInfo] = useState<ShareInfo | null>(null);
  const [creating, setCreating] = useState(true);
  const [copied, setCopied] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [stopFailed, setStopFailed] = useState(false);
  const stoppingRef = useRef(false);
  const startedRef = useRef(false);
  const mountedRef = useRef(true);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useModalAccessibility({ isOpen: true, onClose, dialogRef, initialFocusRef: closeRef });

  const create = async () => {
    setCreating(true);
    const result = await createShare(conversationId, () => mountedRef.current);
    if (!mountedRef.current) return;
    setInfo(result);
    setCreating(false);
  };
  const createRef = useRef(create);
  useEffect(() => {
    mountedRef.current = true;
    if (!startedRef.current) { startedRef.current = true; void createRef.current(); }
    return () => { mountedRef.current = false; };
  }, []);

  const copy = async () => {
    if (!info) return;
    try {
      await navigator.clipboard.writeText(info.share_url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  const stop = async () => {
    if (stoppingRef.current) return;
    stoppingRef.current = true;
    setStopping(true);
    setStopFailed(false);
    const stopped = await revokeShare(conversationId);
    stoppingRef.current = false;
    if (stopped) onStopped();
    else if (!mountedRef.current) onStopFailed();
    else { setStopping(false); setStopFailed(true); }
  };

  return (
    <div className="fixed left-0 right-0 z-50 flex items-center justify-center bg-black/50 p-4" style={{ top: viewport.top, height: viewport.height }} onClick={onClose} role="presentation">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="share-chat-title"
        tabIndex={-1}
        style={{ maxHeight: Math.max(0, viewport.height - 32) }}
        className="w-full max-w-md overflow-y-auto overscroll-y-contain rounded-3xl bg-surface p-6 text-ink shadow-xl"
        onClick={event => event.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 id="share-chat-title" className="text-[min(1.5rem,8vw)] font-bold leading-tight tracking-tight">Share conversation</h2>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close share conversation"
            className="flex h-11 w-11 bigtext:h-[52px] bigtext:w-[52px] flex-none items-center justify-center rounded-full text-muted [@media(hover:hover)_and_(pointer:fine)]:hover:bg-cream-200 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:bg-brown-700">
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {creating ? (
          <PageLoading label="Creating share link…" className="min-h-40" />
        ) : info ? (
          <div className="space-y-4">
            <p className="text-base text-muted">Anyone with this link can view your conversation (read-only).</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-xl bg-surface-subtle px-3">
                <Link2 className="h-5 w-5 flex-none text-muted" aria-hidden="true" />
                <span className="truncate text-base">{info.share_url}</span>
              </div>
              <Button size="large" onClick={copy} className="flex-none">
                {copied ? <><Check className="h-5 w-5" aria-hidden="true" />Copied!</> : <><Copy className="h-5 w-5" aria-hidden="true" />Copy link</>}
              </Button>
            </div>
            {info.view_count !== undefined && info.view_count > 0 && (
              <p className="flex items-center gap-1.5 text-base text-muted">
                <Eye className="h-4 w-4" aria-hidden="true" />
                {info.view_count} view{info.view_count !== 1 ? 's' : ''}
              </p>
            )}
            <div className="border-t border-cream-300 pt-4 dark:border-brown-700">
              {stopFailed && <p role="alert" className="mb-3 text-base font-semibold text-red-800 dark:text-red-200">We couldn’t confirm that sharing stopped, so this link may still work. Please try again.</p>}
              <Button variant="secondary" size="large" onClick={stop} disabled={stopping} className="w-full">{stopping ? 'Stopping…' : 'Stop sharing'}</Button>
            </div>
          </div>
        ) : (
          <div className="py-6 text-center">
            <p role="alert" className="mb-4 text-base text-muted">Something went wrong. Please try again.</p>
            <Button size="large" onClick={() => void create()}>Try again</Button>
          </div>
        )}
      </div>
    </div>
  );
}
