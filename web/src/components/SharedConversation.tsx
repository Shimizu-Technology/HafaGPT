import { PageLoading, PageNotice } from './PageState';
import { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { BookOpen, Calendar, ExternalLink, Eye, FileText, File, MessageSquare, RefreshCw, Search, X } from 'lucide-react';
import type { SourceInfo } from '../types/source';
import { Button } from './Button';
import { PublicPage } from './PublicPage';
import { ReplyText } from './tutor/ReplyText';
import { answerOrigin } from '../lib/chatEvidence';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

interface FileInfo {
  url: string;
  filename: string;
  content_type: string;
}

interface Message {
  id: number;
  role: string;
  content: string;
  timestamp: string;
  sources: SourceInfo[];
  used_rag: boolean;
  used_web_search: boolean;
  image_url?: string;
  file_urls?: FileInfo[];
}

interface SharedData {
  share_id: string;
  title: string;
  created_at: string;
  messages: Message[];
  view_count: number;
}

export function SharedConversation() {
  const { shareId } = useParams<{ shareId: string }>();
  const [data, setData] = useState<SharedData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ kind: 'unavailable' | 'transient'; message: string } | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const imageTriggerRef = useRef<HTMLElement | null>(null);
  const imageCloseRef = useRef<HTMLButtonElement | null>(null);

  const openImagePreview = (url: string) => {
    imageTriggerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setImagePreview(url);
  };

  const closeImagePreview = () => setImagePreview(null);

  // Helper to check if URL is an image
  const isImageFile = (file: FileInfo) => {
    return file.content_type?.startsWith('image/') || 
           /\.(jpg|jpeg|png|gif|webp)$/i.test(file.filename);
  };

  useEffect(() => {
    const controller = new AbortController();

    const fetchSharedConversation = async () => {
      setLoading(true);
      setError(null);
      setData(null);
      if (!shareId) {
        setError({ kind: 'unavailable', message: 'This share link is incomplete. Ask the sender for a fresh link.' });
        setLoading(false);
        return;
      }

      try {
        const response = await fetch(`${API_URL}/api/share/${shareId}`, { signal: controller.signal });

        if (!response.ok) {
          const unavailable = response.status >= 400 && response.status < 500 && ![408, 429].includes(response.status);
          const explanation = response.status === 404
            ? 'This share link was not found. It may have been revoked.'
            : response.status === 410
              ? 'This share link has expired.'
              : 'This shared conversation is not available through this link.';
          setError(unavailable
            ? { kind: 'unavailable', message: `${explanation} Ask the sender for a fresh link.` }
            : { kind: 'transient', message: 'We could not load this conversation right now. Please try again.' });
          return;
        }

        const result = await response.json();
        setData(result);
      } catch {
        if (controller.signal.aborted) return;
        setError({ kind: 'transient', message: 'We could not connect. You may be offline. Check your connection and try again.' });
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    fetchSharedConversation();
    return () => controller.abort();
  }, [retryCount, shareId]);

  useEffect(() => {
    if (!imagePreview) return undefined;
    const previousOverflow = document.body.style.overflow;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setImagePreview(null);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleEscape);
      window.setTimeout(() => imageTriggerRef.current?.focus(), 0);
    };
  }, [imagePreview]);

  if (loading) {
    return (
      <PublicPage title="Shared conversation" subtitle="A read-only conversation from HåfaGPT" icon={MessageSquare} showFooter={false}>
        <PageLoading label="Loading conversation…" className="min-h-64" />
      </PublicPage>
    );
  }

  if (error) {
    return (
      <PublicPage title="Shared conversation" subtitle="A read-only conversation from HåfaGPT" icon={MessageSquare}>
        <PageNotice alert title={error.kind === 'unavailable' ? 'This share link is unavailable' : 'Unable to load conversation'} action={(
          <>
            {error.kind === 'transient' && <Button size="large" onClick={() => setRetryCount((count) => count + 1)}><RefreshCw className="h-5 w-5" aria-hidden="true" /> Try again</Button>}
            <Link to="/" className="action-button action-secondary min-h-12">Go to HåfaGPT</Link>
          </>
        )}>
          <p>{error.message}</p>
        </PageNotice>
      </PublicPage>
    );
  }

  if (!data) return null;

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  return (
    <>
    <PublicPage title="Shared conversation" subtitle={data.title} icon={MessageSquare} maxWidthClassName="max-w-3xl">
      <p className="mb-6 flex flex-wrap gap-x-4 gap-y-1 text-base text-muted">
        <span>Read only</span>
        <span className="flex items-center gap-1.5"><Calendar className="h-4 w-4" aria-hidden="true" />{formatDate(data.created_at)}</span>
        <span className="flex items-center gap-1.5"><Eye className="h-4 w-4" aria-hidden="true" />{data.view_count} {data.view_count === 1 ? 'view' : 'views'}</span>
      </p>
      <section aria-label="Conversation messages">
        <div className="space-y-6">
          {data.messages.map((message, index) => (
            <div
              key={`${message.id}-${index}`}
              className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={message.role === 'user' ? 'max-w-[85%] rounded-2xl rounded-br-md bg-action px-4 py-2.5 text-white md:max-w-[75%]'
                  : message.role === 'system' ? 'mx-auto rounded-2xl bg-surface-subtle px-4 py-3 text-center text-base text-muted'
                  : 'w-full min-w-0 max-w-[68ch]'}
              >
                {message.role === 'assistant' && (
                  <p className="mb-1.5 flex flex-wrap items-center gap-x-4 text-base text-muted">
                    <span className="font-semibold text-ink">HåfaGPT</span>
                    {message.sources?.length > 0 && <span className="flex items-center gap-1.5"><BookOpen className="h-4 w-4" aria-hidden="true" /> {answerOrigin(message.sources)}</span>}
                    {message.used_web_search && <span className="flex items-center gap-1.5"><Search className="h-4 w-4" aria-hidden="true" /> Web search</span>}
                  </p>
                )}
                {/* Render files/images for user messages */}
                {message.role === 'user' && message.file_urls && message.file_urls.length > 0 && (
                  <div className="flex flex-wrap gap-2 mb-2">
                    {message.file_urls.map((file, idx) => (
                      <div key={idx} className="relative">
                        {isImageFile(file) ? (
                          <button
                            type="button"
                            onClick={() => openImagePreview(file.url)}
                            aria-label={`Open image ${file.filename}`}
                            className="block rounded-lg overflow-hidden [@media(hover:hover)_and_(pointer:fine)]:hover:opacity-90 transition-opacity duration-150 motion-reduce:transition-none"
                          >
                            <img
                              src={file.url}
                              alt={file.filename}
                              className="max-w-[120px] sm:max-w-[150px] max-h-[80px] sm:max-h-[100px] object-cover rounded-lg"
                            />
                          </button>
                        ) : (
                          <a
                            href={file.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex min-h-11 items-center gap-2 rounded-xl bg-black/15 px-3 py-2"
                          >
                            {file.content_type?.includes('pdf') ? (
                              <FileText className="w-4 h-4" />
                            ) : (
                              <File className="w-4 h-4" />
                            )}
                            <span className="max-w-[9rem] truncate text-base">{file.filename}</span>
                            <ExternalLink className="w-3 h-3 opacity-60" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Legacy image_url support */}
                {message.role === 'user' && !message.file_urls && message.image_url && (
                  <div className="mb-2">
                    <button
                      type="button"
                      onClick={() => openImagePreview(message.image_url!)}
                      aria-label="Open uploaded image"
                      className="block rounded-lg overflow-hidden [@media(hover:hover)_and_(pointer:fine)]:hover:opacity-90 transition-opacity duration-150 motion-reduce:transition-none"
                    >
                      <img
                        src={message.image_url}
                        alt="Uploaded"
                        className="max-w-[120px] sm:max-w-[150px] max-h-[80px] sm:max-h-[100px] object-cover rounded-lg"
                      />
                    </button>
                  </div>
                )}

                {/* Render text content */}
                {message.role === 'user' ? (
                  <div className="whitespace-pre-wrap break-words text-base leading-relaxed lg:text-[1.0625rem]">{message.content}</div>
                ) : (
                  <div className="min-w-0 break-words text-base leading-relaxed lg:text-[1.0625rem]"><ReplyText>{message.content}</ReplyText></div>
                )}
                {message.sources && message.sources.length > 0 && (
                  <div className="mt-3 text-base text-muted">
                    <p className="font-semibold">Sources:</p>
                    <ul>
                      {message.sources.map((source, i) => {
                        const label = `${source.name}${typeof source.page === 'number' ? ` (p.${source.page})` : ''}`;
                        return (
                          <li key={`${source.source_id || source.name}-${i}`} className="break-words">
                            {source.url ? <a href={source.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center font-semibold text-coral-700 underline underline-offset-4">{label}</a> : label}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          ))}
          {data.messages.length === 0 && (
            <PageNotice title="No messages were shared"><p>This link is active, but the shared conversation is empty.</p></PageNotice>
          )}
        </div>

        <div className="mt-10 rounded-3xl bg-surface-subtle p-5 sm:p-6">
          <h2 className="text-2xl font-bold tracking-tight">Learn Chamorro with AI</h2>
          <p className="mt-1 text-base text-muted">HåfaGPT is your AI-powered guide to the Chamorro language and Guam culture.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link to="/chat" className="action-button action-primary min-h-12"><MessageSquare className="h-5 w-5" aria-hidden="true" /> Start Chatting</Link>
            <Link to="/" className="action-button action-secondary min-h-12">Explore Features</Link>
          </div>
        </div>
      </section>
    </PublicPage>

      {/* Image Preview Modal */}
      {imagePreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Image preview"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={closeImagePreview}
          onKeyDown={(event) => {
            if (event.key === 'Tab') {
              event.preventDefault();
              imageCloseRef.current?.focus();
            }
          }}
        >
          <div className="flex max-h-full min-w-0 max-w-4xl flex-col items-center gap-3" onClick={(event) => event.stopPropagation()}>
            <button
              type="button"
              ref={imageCloseRef}
              autoFocus
              onClick={closeImagePreview}
              aria-label="Close image preview"
              className="flex h-11 w-11 shrink-0 self-end items-center justify-center rounded-xl text-white [@media(hover:hover)_and_(pointer:fine)]:hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <X className="h-6 w-6" aria-hidden="true" />
            </button>
            <img
              src={imagePreview}
              alt="Preview"
              className="min-h-0 max-w-full max-h-[calc(100dvh-7rem)] object-contain rounded-lg"
            />
          </div>
        </div>
      )}
    </>
  );
}
