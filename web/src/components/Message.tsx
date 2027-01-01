import { BookOpen, Info, Search, Copy, Check, Volume2, VolumeX, ThumbsUp, ThumbsDown, FileText, File, ExternalLink, Pencil, X, RotateCcw, ChevronDown, AlertCircle, Loader2, WifiOff } from 'lucide-react';
import { useState, useEffect, useRef, memo, useMemo, useId } from 'react';
import { useAuth } from '@clerk/clerk-react';
import { useSpeech } from '../hooks/useSpeech';
import type { SourceInfo } from '../types/source';
import { describeAnswerEvidence, getChatEvidenceStatus, groupAnswerReferences } from '../lib/chatEvidence';
import type { RecoveryPhase } from '../lib/replyRecovery';
import { ReplyText } from './tutor/ReplyText';

const RECOVERY_LABELS: Record<RecoveryPhase, string> = {
  stopping: 'Stop requested. Checking the saved outcome…',
  checking: 'Connection lost. Checking for your reply…',
  waiting: 'Still working on your reply. It will appear here.',
  offline: 'Waiting for your connection to come back…',
};

/**
 * Clean markdown content to prevent unwanted code blocks.
 * 
 * The LLM sometimes starts responses with leading spaces/tabs which
 * markdown interprets as code blocks (4+ spaces = pre/code).
 * 
 * This function:
 * 1. Trims leading/trailing whitespace from the entire content
 * 2. Removes leading spaces/tabs from the first line that would trigger code blocks
 * 3. Preserves intentional code blocks (```)
 */
function cleanMarkdownContent(content: string): string {
  if (!content) return content;
  
  // Trim overall content
  const cleaned = content.trim();
  
  // If the content starts with actual code block markers, leave it alone
  if (cleaned.startsWith('```')) return cleaned;
  
  // Split into lines
  const lines = cleaned.split('\n');
  
  // Clean leading whitespace from lines that could trigger unintended code blocks
  // (lines starting with 4+ spaces or tabs, but NOT inside intentional code blocks)
  let inCodeBlock = false;
  const cleanedLines = lines.map((line, index) => {
    // Track code block state
    if (line.trim().startsWith('```')) {
      inCodeBlock = !inCodeBlock;
      return line;
    }
    
    // Don't modify lines inside code blocks
    if (inCodeBlock) return line;
    
    // For the first line, always trim leading whitespace
    // For other lines, only trim if it would create an unwanted code block
    if (index === 0) {
      return line.trimStart();
    }
    
    // Check if line starts with 4+ spaces or a tab (code block trigger)
    // But only fix it if the previous line is empty or a paragraph
    // (preserving intentional indentation in lists, etc.)
    const leadingSpaces = line.match(/^(\s*)/)?.[1] || '';
    if (leadingSpaces.length >= 4 || leadingSpaces.includes('\t')) {
      // Check if this looks like an intentional code block (following blank line)
      const prevLine = index > 0 ? lines[index - 1].trim() : '';
      if (prevLine === '') {
        // This might be intentional code, but if the next line is also indented
        // and doesn't look like code, clean it
        // For now, be conservative and just fix first-line issues
        return line;
      }
    }
    
    return line;
  });
  
  return cleanedLines.join('\n');
}

/** Infer the supported attachment type from a URL without fetching it. */
function getFileTypeFromUrl(url: string): 'image' | 'pdf' | 'docx' | 'txt' | 'unknown' {
  const lowerUrl = url.toLowerCase();
  if (lowerUrl.match(/\.(jpg|jpeg|png|gif|webp)(\?|$)/)) return 'image';
  if (lowerUrl.match(/\.pdf(\?|$)/)) return 'pdf';
  if (lowerUrl.match(/\.(docx|doc)(\?|$)/)) return 'docx';
  if (lowerUrl.match(/\.txt(\?|$)/)) return 'txt';
  return 'unknown';
}

/** Derive a readable attachment name from its encoded URL path. */
function getFilenameFromUrl(url: string): string {
  const parts = url.split('/');
  const filename = parts[parts.length - 1].split('?')[0];
  // Remove the stored timestamp and optional collision-proof ID.
  const cleanName = filename.replace(/^\d{8}_\d{6}_(?:[a-f0-9]{32}_)?/, '');
  return cleanName || 'document';
}

interface FileInfo {
  url: string;
  filename: string;
  type: 'image' | 'document';
  content_type?: string;
}

interface MessageProps {
  role: 'user' | 'assistant' | 'system';
  content: string;
  imageUrl?: string; // Legacy: For displaying uploaded files
  file_urls?: FileInfo[]; // New: All uploaded files
  sources?: SourceInfo[];
  used_rag?: boolean;
  used_web_search?: boolean;
  response_time?: number;
  timestamp?: number;
  systemType?: 'mode_change' | 'cancelled' | 'failed' | 'notice';
  mode?: 'english' | 'chamorro' | 'learn';
  statusText?: string; // Server progress while the reply has no text yet
  recovery?: RecoveryPhase; // Checking for the reply after a dropped connection
  onImageClick?: (imageUrl: string) => void; // Callback for image clicks
  messageId?: string; // Message UUID for feedback
  conversationId?: string; // Conversation UUID for feedback
  cancelled?: boolean; // Whether this message was cancelled
  isStreaming?: boolean; // Whether this message is currently streaming
  // Edit & Regenerate props
  canEdit?: boolean; // Whether this message can be edited
  onEdit?: (newContent: string, messageIndex?: number, skipUnavailableAttachments?: boolean) => Promise<boolean> | boolean | void;
  unavailableAttachments?: string[];
  acceptedEdit?: { message: string };
  messageIndex?: number; // Callback when user saves edited message
  /** Arrived during this visit. Loaded history renders still; only new messages fade in. */
  animateIn?: boolean;
}

/** Waiting for the first words: one quiet opacity loop, static under reduced motion. */
export function ThinkingDots() {
  return (
    <span className="flex items-center gap-1.5" aria-hidden="true">
      <span className="thinking-dot h-2 w-2 rounded-full bg-teal-600 dark:bg-ocean-400" />
      <span className="thinking-dot h-2 w-2 rounded-full bg-teal-600 dark:bg-ocean-400" />
      <span className="thinking-dot h-2 w-2 rounded-full bg-teal-600 dark:bg-ocean-400" />
    </span>
  );
}

const quietButton = 'flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-xl px-[10px] text-base touch-manipulation [@media(hover:hover)_and_(pointer:fine)]:hover:bg-cream-200 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:bg-brown-700';

/** Who says it, and when. */
function Name({ when }: { when?: string }) {
  return <p className="mb-1.5 flex flex-wrap items-baseline gap-x-2 text-base text-muted"><span className="font-semibold text-ink">HåfaGPT</span>{when && <span>{when}</span>}</p>;
}

export const Message = memo(function Message({ role, content, imageUrl, file_urls, sources, used_rag, used_web_search, response_time, timestamp, systemType, mode, statusText, recovery, onImageClick, messageId, conversationId, cancelled, isStreaming, canEdit, onEdit, messageIndex, unavailableAttachments, acceptedEdit, animateIn = false }: MessageProps) {
  const isUser = role === 'user';
  const isSystem = role === 'system';
  // Decided once at mount, so a later identity change never replays the entrance.
  const [enter] = useState(animateIn);
  const enterClass = enter ? 'animate-fade-in' : '';
  const { getToken } = useAuth();
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(copyTimer.current), []);
  const [feedback, setFeedback] = useState<'up' | 'down' | null>(null);
  const [showSources, setShowSources] = useState(false);
  const sourcesPanelId = useId();
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editContent, setEditContent] = useState(content);
  const [editError, setEditError] = useState<string | null>(null);
  const [editSubmitting, setEditSubmitting] = useState(false);
  const editSubmittingRef = useRef(false);
  const editInputRef = useRef<HTMLTextAreaElement>(null);
  const consumedEdit = useRef<typeof acceptedEdit>();
  useEffect(() => {
    if (!acceptedEdit || consumedEdit.current === acceptedEdit) return;
    consumedEdit.current = acceptedEdit;
    setEditError(null);
    if (isEditing && editContent.trim() === acceptedEdit.message) setIsEditing(false);
  }, [acceptedEdit, editContent, isEditing]);
  const { speak, stop, extractChamorroText, isSpeaking, isSupported } = useSpeech();
  const evidenceStatus = useMemo(
    () => getChatEvidenceStatus(sources?.length ?? 0, Boolean(used_web_search)),
    [sources?.length, used_web_search],
  );
  const references = useMemo(() => groupAnswerReferences(sources), [sources]);
  const evidenceLine = useMemo(() => sources?.length ? describeAnswerEvidence(sources) : evidenceStatus.label, [sources, evidenceStatus.label]);
  
  // Clean content to prevent unwanted code blocks from leading whitespace
  const cleanedContent = useMemo(() => cleanMarkdownContent(content), [content]);

  const recoverEditFocus = () => {
    requestAnimationFrame(() => {
      if (document.querySelector('[aria-modal="true"], dialog[open]')) return;
      const active = document.activeElement;
      if (active instanceof HTMLElement && active.matches('[data-image-preview]')) return;
      editInputRef.current?.focus();
    });
  };

  // Handle edit submission
  const handleEditSubmit = async (skipUnavailableAttachments = false) => {
    if (!editContent.trim() || (!skipUnavailableAttachments && editContent === content) || !onEdit || editSubmittingRef.current) return;
    editSubmittingRef.current = true;
    setEditSubmitting(true);
    setEditError(null);
    try {
      const accepted = await (skipUnavailableAttachments ? onEdit(editContent.trim(), messageIndex, true) : onEdit(editContent.trim(), messageIndex));
      if (accepted === false) {
        setEditError('Could not update this message. Your edit is still here.');
        recoverEditFocus();
      }
      else setIsEditing(false);
    } catch {
      setEditError('Could not update this message. Your edit is still here.');
      recoverEditFocus();
    } finally {
      editSubmittingRef.current = false;
      setEditSubmitting(false);
    }
  };

  // Handle edit cancel
  const handleEditCancel = () => {
    setEditContent(content);
    setEditError(null);
    setIsEditing(false);
  };

  const handleCopy = async () => {
    setCopyFailed(false);
    setCopied(false);
    let successful = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(content);
        successful = true;
      }
    } catch { /* Try the browser's fallback below. */ }
    if (!successful) {
      const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const textArea = document.createElement('textarea');
      textArea.value = content;
      textArea.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
      try {
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        textArea.setSelectionRange(0, content.length);
        successful = document.execCommand('copy');
      } catch { successful = false; }
      finally {
        textArea.remove();
        if (previouslyFocused?.isConnected) previouslyFocused.focus();
      }
    }
    if (successful) {
      setCopied(true);
      clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 2000);
    } else {
      setCopyFailed(true);
    }
  };

  const handleFeedback = async (type: 'up' | 'down') => {
    // If already submitted this feedback, ignore
    if (feedback === type || feedbackSubmitting) return;

    setFeedbackSubmitting(true);
    setFeedback(type);

    try {
      const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';
      const token = await getToken();
      
      const response = await fetch(`${API_BASE_URL}/api/feedback`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token && {
            'Authorization': `Bearer ${token}`
          })
        },
        body: JSON.stringify({
          message_id: messageId,
          conversation_id: conversationId,
          feedback_type: type,
          bot_response: content
        })
      });

      if (!response.ok) {
        throw new Error('Failed to submit feedback');
      }

      console.log(`✅ Feedback submitted: ${type}`);
      
      // Track in PostHog (if available)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const ph = (window as any).posthog;
      if (ph) {
        ph.capture('message_feedback', {
          feedback_type: type,
          message_id: messageId,
          conversation_id: conversationId,
          has_sources: sources && sources.length > 0,
          used_rag,
          used_web_search,
          response_time
        });
      }
    } catch (error) {
      console.error('❌ Failed to submit feedback:', error);
      // Reset feedback state on error
      setFeedback(null);
    } finally {
      setFeedbackSubmitting(false);
    }
  };

  const getRelativeTime = (ts: number) => {
    const seconds = Math.floor((Date.now() - ts) / 1000);
    if (seconds < 60) return 'Just now';
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    return `${days}d ago`;
  };

  const getModeDetails = (modeName: string) => {
    const modes = {
      english: { icon: '🇺🇸', label: 'English', description: 'English responses with Chamorro examples' },
      chamorro: { icon: '🇬🇺', label: 'Chamorro', description: 'Chamorro-only responses' },
      learn: { icon: '📚', label: 'Both languages', description: 'Chamorro with English support' },
    };
    return modes[modeName as keyof typeof modes] || modes.english;
  };

  // System message (mode change indicator)
  if (isSystem && systemType === 'mode_change' && mode) {
    const modeDetails = getModeDetails(mode);
    return (
      <div className={`flex justify-center mb-6 ${enterClass}`}>
        <div className="max-w-md rounded-2xl bg-surface-subtle px-4 py-3">
          <div className="flex items-center justify-center gap-2 text-base">
            <span className="text-lg">{modeDetails.icon}</span>
            <span className="font-semibold">
              Switched to {modeDetails.label} mode
            </span>
          </div>
          <p className="mt-1 text-center text-base text-muted">
            {modeDetails.description}
          </p>
        </div>
      </div>
    );
  }

  if (systemType === 'notice') {
    return (
      <div className={`flex justify-start mb-6 ${enterClass}`}>
        <div role="status" className="flex max-w-[34rem] items-start gap-2 rounded-2xl rounded-tl-md bg-surface-subtle px-4 py-3 text-base">
          <AlertCircle className="mt-0.5 h-5 w-5 flex-none" aria-hidden="true" />
          <span>{content}</span>
        </div>
      </div>
    );
  }

  if (systemType === 'failed') {
    return (
      <div className={`flex justify-start mb-6 ${enterClass}`}>
        <div className="max-w-[34rem]">
          <Name when={timestamp ? getRelativeTime(timestamp) : undefined} />
          <div className="flex items-center gap-2 rounded-2xl rounded-tl-md bg-surface-subtle px-4 py-3 text-base">
            <AlertCircle className="h-5 w-5 flex-none" aria-hidden="true" />
            <span>HåfaGPT couldn’t finish this reply.</span>
          </div>
        </div>
      </div>
    );
  }

  // Cancelled message indicator (works for both system and assistant messages)
  if ((isSystem && systemType === 'cancelled') || cancelled) {
    return (
      <div className={`flex justify-start mb-6 ${enterClass}`}>
        <div className="max-w-[34rem]">
          <Name when={timestamp ? getRelativeTime(timestamp) : undefined} />
          <p className="flex items-center gap-2 rounded-2xl rounded-tl-md bg-surface-subtle px-4 py-3 text-base text-muted"><X className="h-5 w-5 flex-none" aria-hidden="true" />Message cancelled</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'} mb-6 ${enterClass}`}>
      {/* Questions stay compact bubbles; answers get a full reading column capped near 68 characters. */}
      <div className={isEditing ? 'order-2 w-full md:max-w-[75%]' : isUser ? 'order-2 max-w-[85%] md:max-w-[75%]' : 'order-1 w-full min-w-0 max-w-[68ch]'}>
        {!isUser && (
          <Name when={timestamp ? getRelativeTime(timestamp) : undefined} />
        )}

        {/* Message body */}
        <div
          className={isUser
            ? `ph-no-capture ml-auto ${isEditing ? 'w-full' : 'w-fit'} max-w-full rounded-2xl rounded-br-md bg-action px-4 py-2.5 text-white`
            : 'ph-no-capture text-base leading-relaxed lg:text-[1.0625rem]'}
        >
          {isUser ? (
            <div className="space-y-2">
              {/* Multiple Files Display */}
              {file_urls && file_urls.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-2">
                  {file_urls.map((file, index) => (
                    <div key={index}>
                      {file.type === 'image' ? (
                        // Image preview
                        <button
                          type="button"
                          aria-label={`Open image: ${file.filename}`}
                          data-image-preview="true"
                          disabled={!onImageClick}
                          onClick={() => onImageClick?.(file.url)}
                          className="inline-flex min-h-11 min-w-11 max-w-full items-center justify-center rounded-lg transition-opacity enabled:hover:opacity-90 focus-visible:outline-white"
                        >
                          <img src={file.url} alt={file.filename} className="max-h-32 max-w-[150px] rounded-lg object-cover" />
                        </button>
                      ) : (
                        // Document preview (PDF, Word, Text)
                        <a
                          href={file.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex min-h-11 items-center gap-2 rounded-xl bg-black/15 px-3 py-2 hover:bg-black/25"
                        >
                          {file.content_type?.includes('pdf') && <FileText className="w-4 h-4" />}
                          {file.content_type?.includes('word') && <FileText className="w-4 h-4" />}
                          {file.content_type?.includes('text') && <File className="w-4 h-4" />}
                          {!file.content_type?.match(/pdf|word|text/) && <File className="w-4 h-4" />}
                          <div className="flex flex-col">
                            <span className="text-base">
                              {file.content_type?.includes('pdf') ? 'PDF' : 
                               file.content_type?.includes('word') ? 'DOC' :
                               file.content_type?.includes('text') ? 'TXT' : 'FILE'}
                            </span>
                            <span className="max-w-[9rem] truncate text-base font-semibold">
                              {file.filename}
                            </span>
                          </div>
                          <ExternalLink className="w-4 h-4 opacity-60" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {/* Legacy: Single file display (fallback for old messages) */}
              {!file_urls && imageUrl && (
                <div className="mb-2">
                  {getFileTypeFromUrl(imageUrl) === 'image' ? (
                    // Image preview
                    <button
                      type="button"
                      aria-label="Open uploaded image"
                      data-image-preview="true"
                      disabled={!onImageClick}
                      onClick={() => onImageClick?.(imageUrl)}
                      className="inline-flex min-h-11 min-w-11 max-w-full items-center justify-center rounded-lg transition-opacity enabled:hover:opacity-90 focus-visible:outline-white"
                    >
                      <img src={imageUrl} alt="Uploaded content" className="max-h-48 max-w-full rounded-lg" />
                    </button>
                  ) : (
                    // Document preview (PDF, Word, Text)
                    <a
                      href={imageUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex min-h-11 items-center gap-2 rounded-xl bg-black/15 px-3 py-2 hover:bg-black/25 max-w-fit"
                    >
                      {getFileTypeFromUrl(imageUrl) === 'pdf' && <FileText className="w-5 h-5" />}
                      {getFileTypeFromUrl(imageUrl) === 'docx' && <FileText className="w-5 h-5" />}
                      {getFileTypeFromUrl(imageUrl) === 'txt' && <File className="w-5 h-5" />}
                      {getFileTypeFromUrl(imageUrl) === 'unknown' && <File className="w-5 h-5" />}
                      <div className="flex flex-col">
                        <span className="text-base">
                          {getFileTypeFromUrl(imageUrl).toUpperCase()}
                        </span>
                        <span className="max-w-[12rem] truncate text-base font-semibold">
                          {getFilenameFromUrl(imageUrl)}
                        </span>
                      </div>
                      <ExternalLink className="w-4 h-4 opacity-60" />
                    </a>
                  )}
                </div>
              )}
              {/* Text Content - Show edit mode or regular content */}
              {isEditing ? (
                <div className="space-y-2">
                  <textarea
                    aria-label="Edit message text"
                    readOnly={editSubmitting}
                    ref={editInputRef}
                    aria-busy={editSubmitting}
                    value={editContent}
                    onChange={(e) => setEditContent(e.target.value)}
                    className="min-h-24 w-full resize-none rounded-xl bg-surface p-3 text-base text-ink focus:outline-none focus:ring-2 focus:ring-white"
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault();
                        handleEditSubmit();
                      } else if (e.key === 'Escape' && !editSubmitting) {
                        handleEditCancel();
                      }
                    }}
                  />
                  {editError && <p role="alert" className="text-base font-semibold text-white">{editError}</p>}
                  {unavailableAttachments?.length ? <div role="alert" className="rounded-xl bg-black/15 p-3 text-base text-white">
                    <p>Could not reopen: {unavailableAttachments.join(', ')}. Your saved message is unchanged.</p>
                    <p className="mt-1">Try again, or leave these attachments out of the edited message.</p>
                    <button type="button" disabled={editSubmitting || !editContent.trim()} onClick={() => void handleEditSubmit(true)} className="mt-2 min-h-11 rounded-xl bg-white px-3 py-1 text-base font-semibold text-[#7b2b2c] disabled:opacity-50">Regenerate without these attachments</button>
                  </div> : null}
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      disabled={editSubmitting}
                      onClick={handleEditCancel}
                      className="flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-base font-semibold text-white"
                    >
                      <X className="w-4 h-4" />
                      Cancel
                    </button>
                    <button
                      onClick={() => void handleEditSubmit()}
                      disabled={editSubmitting || !editContent.trim() || editContent === content}
                      className="flex min-h-11 items-center gap-1.5 rounded-xl bg-white px-4 text-base font-semibold text-[#7b2b2c] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <RotateCcw className="w-4 h-4" />
                      {editSubmitting ? 'Updating…' : 'Save & Regenerate'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="whitespace-pre-wrap break-words text-base leading-relaxed lg:text-[1.0625rem]">
                  {content}
                </div>
              )}
            </div>
          ) : (
            <div className={`min-w-0 break-words ${isStreaming && content ? 'animate-fade-in-fast' : ''}`}>
              {/* Only render content if it's not the thinking placeholder */}
              <ReplyText>{content !== '...' ? cleanedContent : ''}</ReplyText>
              {/* The growing text shows progress, so there is no streaming cursor. Before the
                  first words arrive, one quiet indicator and a steady, readable status. */}
              {isStreaming && !content && (
                <div className="flex min-h-[1.5rem] items-center gap-2 py-1">
                  <ThinkingDots />
                  <span role="status" className="text-base text-muted">{statusText || 'Thinking…'}</span>
                </div>
              )}
              {isStreaming && content && statusText && (
                <div role="status" className="mt-2 flex items-center gap-2 text-base text-muted">
                  <Loader2 className="h-4 w-4 flex-none animate-spin" aria-hidden="true" />
                  <span>{statusText}</span>
                </div>
              )}
              {recovery && (
                <div role="status" className={`flex items-center gap-2 text-base text-muted ${content ? 'mt-3 border-t border-cream-300 pt-3 dark:border-brown-700' : 'py-1'}`}>
                  {recovery === 'offline'
                    ? <WifiOff className="h-4 w-4 flex-none" aria-hidden="true" />
                    : <Loader2 className="h-4 w-4 flex-none animate-spin" aria-hidden="true" />}
                  <span>{RECOVERY_LABELS[recovery]}</span>
                </div>
              )}
            </div>
          )}
          
        </div>

        {/* Evidence: one readable line per answer saying what it rests on. */}
        {!isUser && !isSystem && !isStreaming && !recovery && (references.length > 0 ? (
          <div className="mt-3">
            <button type="button" onClick={() => setShowSources(value => !value)} aria-expanded={showSources} aria-controls={showSources ? sourcesPanelId : undefined}
              className="-mx-[8px] flex min-h-11 max-w-full items-center gap-2 rounded-xl px-[8px] py-1.5 text-left text-base leading-snug text-muted [@media(hover:hover)_and_(pointer:fine)]:hover:bg-cream-200 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:bg-brown-700">
              <BookOpen className="h-5 w-5 flex-none text-teal-700 dark:text-ocean-300" aria-hidden="true" />
              <span className="min-w-0">{evidenceLine}</span>
              <ChevronDown className={`h-5 w-5 flex-none transition-transform duration-200 ease-out ${showSources ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            {showSources && (
              <div id={sourcesPanelId} className="mt-1 space-y-2 rounded-2xl bg-surface-subtle p-4 text-base">
                <p role="note" aria-label={`Answer evidence: ${evidenceStatus.label}`} className="leading-relaxed">
                  <span className="font-semibold">{evidenceStatus.label}</span> · {evidenceStatus.detail}
                </p>
                <ul className="space-y-1">{references.map(reference => (
                  <li key={reference.key}>
                    {reference.url ? <a href={reference.url} target="_blank" rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-coral-700 underline underline-offset-4">
                      {reference.label}<ExternalLink className="h-4 w-4 flex-none" aria-hidden="true" />
                    </a> : <span className="font-semibold">{reference.label}</span>}
                    {reference.details.map(detail => <p key={detail} className="break-words leading-relaxed text-muted">{detail}</p>)}
                  </li>
                ))}</ul>
              </div>
            )}
          </div>
        ) : (
          <p role="note" aria-label={`Answer evidence: ${evidenceStatus.label}`}
            className="mt-3 flex items-start gap-2 text-base leading-snug text-muted">
            {evidenceStatus.level === 'web_informed'
              ? <Search className="h-5 w-5 flex-none" aria-hidden="true" />
              : <Info className="h-5 w-5 flex-none" aria-hidden="true" />}
            <span><span className="font-semibold">{evidenceStatus.label}.</span> {evidenceStatus.detail}</span>
          </p>
        ))}

        {/* Assistant Actions (Copy + Listen) - Only show when streaming is complete */}
        {!isUser && !isSystem && !isStreaming && !recovery && (
          <div className="-mx-[10px] mt-1 flex flex-wrap items-center">
            {/* Copy Button */}
            <button
              onClick={handleCopy}
              className={`${quietButton} text-muted`}
              aria-label={copied ? "Message copied" : "Copy message"}
              title="Copy message"
            >
              {copied ? (
                <>
                  <Check className="h-5 w-5" />
                  <span className="font-semibold">Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="h-5 w-5" aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>

            {/* Listen Button (Speech) */}
            {isSupported && (
              <button
                onClick={() => {
                  if (isSpeaking) {
                    stop();
                  } else {
                    // Try to extract Chamorro text, fallback to full content
                    const textToSpeak = extractChamorroText(content);
                    speak(textToSpeak);
                  }
                }}
                className={`${quietButton} ${isSpeaking ? 'bg-coral-100 text-coral-700' : 'text-muted'}`}
                aria-label={isSpeaking ? "Stop pronunciation" : "Listen to pronunciation"}
                title={isSpeaking ? "Stop pronunciation" : "Listen to pronunciation"}
              >
                {isSpeaking ? (
                  <>
                    <VolumeX className="h-5 w-5" aria-hidden="true" />
                    <span className="font-semibold">Stop</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-5 w-5" aria-hidden="true" />
                    <span>Listen</span>
                  </>
                )}
              </button>
            )}

            {/* Feedback Buttons */}
            <div className="flex items-center">
              {/* Thumbs Up */}
              <button
                onClick={() => handleFeedback('up')}
                disabled={feedbackSubmitting || feedback === 'up'}
                className={`${quietButton} ${feedback === 'up' ? 'bg-coral-100 text-coral-700' : 'text-muted'} ${feedbackSubmitting ? 'cursor-wait opacity-50' : ''}`}
                aria-label="This was helpful"
                aria-pressed={feedback === 'up'}
                title="This was helpful"
              >
                <ThumbsUp className={`h-5 w-5 ${feedback === 'up' ? 'fill-current' : ''}`} />
              </button>

              {/* Thumbs Down */}
              <button
                onClick={() => handleFeedback('down')}
                disabled={feedbackSubmitting || feedback === 'down'}
                className={`${quietButton} ${feedback === 'down' ? 'bg-coral-100 text-coral-700' : 'text-muted'} ${feedbackSubmitting ? 'cursor-wait opacity-50' : ''}`}
                aria-label="This wasn't helpful"
                aria-pressed={feedback === 'down'}
                title="This wasn't helpful"
              >
                <ThumbsDown className={`h-5 w-5 ${feedback === 'down' ? 'fill-current' : ''}`} />
              </button>
            </div>
          </div>
        )}
        
        {copyFailed && <p role="alert" className="mt-1 text-base font-semibold text-danger dark:text-red-300">Could not copy this message. Select the text and copy it manually.</p>}

        {/* User Avatar and Actions */}
        {isUser && !isEditing && (
          <div className="-mr-[10px] mt-0.5 flex flex-wrap items-center justify-end text-base text-muted">
            {timestamp && (
              <span className="mr-1.5">
                {getRelativeTime(timestamp)}
              </span>
            )}
            {/* Copy Button */}
            <button
              onClick={handleCopy}
              className={`${quietButton} text-muted`}
              aria-label={copied ? "Message copied" : "Copy message"}
              title="Copy message"
            >
              {copied ? (
                <>
                  <Check className="h-5 w-5" />
                  <span className="font-semibold">Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="h-5 w-5" aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>
            {/* Edit Button - Only show if editing is allowed */}
            {canEdit && onEdit && (
              <button
                onClick={() => {
                  setEditContent(content);
                  setEditError(null);
                  setIsEditing(true);
                }}
                className={`${quietButton} text-muted`}
                aria-label="Edit message"
                title="Edit message"
              >
                <Pencil className="h-5 w-5" aria-hidden="true" />
                <span>Edit</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
});
