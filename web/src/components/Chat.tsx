import { useCallback, useState, useRef, useEffect, type CSSProperties, type MouseEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { RefreshCw, Moon, Sun, Download, ArrowDown, ArrowLeft, Share2, X, FileText, Braces, MoreHorizontal, Menu, Settings, Plus, ChevronDown } from 'lucide-react';
import { refreshDay } from '../hooks/useStreak';
import { useChatbot, ChatMessage, CancelledError } from '../hooks/useChatbot';
import { ConnectionLostError, describeSendFailure, EditUnconfirmedError, isConnectionFailure, isSignInExpired } from '../lib/sendErrors';
import { waitForReplyOutcome, waitOrWake, type RecoveryOutcome } from '../lib/replyRecovery';
import { adoptGuestDraft, captureDispatchedDraft, confirmDispatchedDraft, forgetPreparingSend, keepTutorDraft, readTutorDraft, moveTutorDraft, tutorDraftKey, GUEST_DRAFT_SCOPE, forgetPendingReply, hasSavedPendingReply, rememberPendingReply, type PendingReply } from '../lib/pendingReply';
import { useResumedReply } from '../hooks/useResumedReply';
import { prepareFilesForUpload } from '../lib/imageUpload';
import { useAccountRequest } from '../hooks/useAccountRequest';
import { useTheme } from '../hooks/useTheme';
import { 
  useInitUserData, 
  useConversation,
  useConversationMessages,
  useCreateConversation, 
  useDeleteConversation, 
  useUpdateConversationTitle,
  ConversationMessage 
} from '../hooks/useConversationsQuery';
import { useUser, useClerk } from '@clerk/clerk-react';
import { useQueryClient } from '@tanstack/react-query';
import { useSubscription } from '../hooks/useSubscription';
import { useUserPreferences } from '../hooks/useUserPreferences';
import { AuthButton } from './AuthButton';
import { ModeSelector, TaskMenu } from './ModeSelector';
import { Message } from './Message';
import { MessageInput } from './MessageInput';
import { WelcomeMessage } from './WelcomeMessage';
import { LoadingIndicator } from './LoadingIndicator';
import { ConversationSidebar } from './ConversationSidebar';
import { Toast } from './Toast';
import { ImageModal } from './ImageModal';
import { Button } from './Button';
import { PageLoading, PageNotice } from './PageState';
import { UpgradePrompt } from './UpgradePrompt';
import { ResponsiveSheet } from './ResponsiveSheet';
import { ShareWindow } from './tutor/ShareWindow';
import { useLargeText } from '../lib/largeText';
import { forgetConversationIntent, getChatIntentPlaceholder, getShortChatIntentPlaceholder, normalizeChatIntent, rememberConversationIntent, rememberedConversationIntent, type ChatIntent } from '../lib/chatIntent';
import { useChatAutoScroll } from '../hooks/useChatAutoScroll';
import { useChatViewport } from '../hooks/useChatViewport';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { LOW_COMPUTER } from '../lib/layoutWidths';
import { browserStorage } from '../lib/browserStorage';
import { useModalAccessibility } from '../hooks/useModalAccessibility';
import { getTopic } from '../data/learningPath';
import { appRoutes, safeInternalReturnPath } from '../lib/routes';

interface ReplyRecovery {
  pendingId: string;
  controller: AbortController;
  /** Set when the learner presses Stop; resolves whether the server received it. */
  cancelled?: Promise<boolean>;
  /** The server outcome is known; only the saved copy is still loading. */
  settled?: boolean;
  stopRequested?: boolean;
}

interface SendAttempt {
  logicalSendId: string;
  dispatchToken?: string;
  reservationPending?: boolean;
  /** Not sent because the sign-in ran out. */
  signInExpired?: boolean;
  draftScope?: string;
  draftDestination?: string;
  draftMoved?: boolean;
  message: string;
  files?: File[];
  /** Upload-ready copies (large photos shrunk); `files` stays the composer's identity. */
  uploadFiles?: File[];
  conversationId: string | null;
  mode: 'english' | 'chamorro' | 'learn';
  intent: ChatIntent;
  topicId?: string;
  returnTo?: string;
  todayStep?: string;
  todayDay?: string;
  skillLevel: 'beginner' | 'intermediate' | 'advanced';
  edit?: { messageId: number; revision: string; messageIndex: number; originalMessages: ChatMessage[]; scrollTop: number };
}

function moveAttemptDraft(attempt: SendAttempt | null): void {
  if (!attempt || attempt.draftMoved || !attempt.draftScope || !attempt.draftDestination
    || attempt.draftScope === attempt.draftDestination) return;
  moveTutorDraft(attempt.draftScope, attempt.draftDestination);
  attempt.draftMoved = true;
}

// Older failed replies were saved as a bracketed marker instead of reply text.
// A real answer can start with the same words, so the whole message must match.
const FAILED_REPLY = /^\s*\[(?:Error: [\s\S]{0,200}\]|Token limit exceeded: \d+ tokens\])\s*$/;

/**
 * Whether a saved transcript contains this question, asked after the first
 * `priorQuestions` questions, followed by a reply. Counting earlier questions
 * keeps a repeated phrase from matching an older identical exchange.
 */
function transcriptHasExchange(saved: ConversationMessage[], message: string, priorQuestions: number, pendingId?: string): boolean {
  if (pendingId && saved.some(row => 'pending_id' in row)) return hasSavedPendingReply(saved, { pendingId, priorQuestions, conversationId: '', createdAt: 0 });
  let questions = 0;
  for (let index = 0; index < saved.length; index += 1) {
    if (saved[index].role !== 'user') continue;
    questions += 1;
    if (questions > priorQuestions && saved[index].content === message
      && saved.slice(index + 1).some(row => row.role === 'assistant')) return true;
  }
  return false;
}

function toChatMessages(conversationMessages: ConversationMessage[]): ChatMessage[] {
  return conversationMessages.map((msg) => {
    const isCancelled = msg.role === 'assistant' && msg.content === '[Message was cancelled by user]';
    const isFailed = msg.role === 'assistant' && FAILED_REPLY.test(msg.content);
    return {
      id: String(msg.id),
      role: msg.role,
      content: msg.content,
      imageUrl: msg.image_url || undefined,
      file_urls: msg.file_urls || undefined, // Multi-file support
      timestamp: new Date(msg.timestamp).getTime(),
      sources: msg.sources?.map((src) => ({
        ...src,
        name: src.name,
        page: src.page ?? null
      })) || [],
      used_rag: msg.used_rag || false,
      used_web_search: msg.used_web_search || false,
      response_time: msg.response_time || undefined,
      systemType: msg.role === 'system' ? 'mode_change' : isCancelled ? 'cancelled' : isFailed ? 'failed' : undefined,
      mode: msg.mode as 'english' | 'chamorro' | 'learn' | undefined,
      cancelled: isCancelled
    };
  });
}

export function Chat() {
  const { user } = useUser();
  return <ChatSession key={user?.id || 'guest'} />;
}

function ChatSession() {
  const navigate = useNavigate();
  const { conversationId: routeConversationId } = useParams<{ conversationId: string }>();
  const { isSignedIn, user, isLoaded } = useUser();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeStorageKey = user?.id ? `active_conversation_id:${user.id}` : null;
  const viewport = useChatViewport();
  // Wide screens fold the task tabs into the header row so the tutor has one row under the app bar.
  const [sidebarModalOpen, setSidebarModalOpen] = useState(false);
  const [mode, setMode] = useState<'english' | 'chamorro' | 'learn'>(() => {
    const saved = user?.unsafeMetadata?.preferred_mode;
    return saved === 'english' || saved === 'learn' || saved === 'chamorro' ? saved : 'english';
  });
  const [showOptions, setShowOptions] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const [toastData, setToastData] = useState<{ message: string; description: string; failed: boolean } | null>(null);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [showUpgradePrompt, setShowUpgradePrompt] = useState(false);
  // The chat being shared, which need not be the open one.
  // A new object each time the share window opens, so an answer can tell which window asked.
  const [sharing, setSharing] = useState<{ id: string } | null>(null);
  const sharingNow = useRef(sharing);
  sharingNow.current = sharing;
  
  // Sidebar closed by default for cleaner UX
  const [sidebarOpen, setSidebarOpen] = useState(false);
  
  // Track when switching conversations for smooth transition
  const [isSwitchingConversation, setIsSwitchingConversation] = useState(false);
  
  // A learner who signed in to send a guest draft continues in a new chat with that draft.
  // Adopted into this account's new-chat draft even when a saved conversation is open, so
  // New chat shows it; only the account that signed in after the guest typed it gets it.
  const [adoptedGuestDraft] = useState(() => Boolean(user?.id) && adoptGuestDraft(user!.id));
  // On mount, check if user has an active conversation from a previous session (page refresh)
  // If first login, start with new chat. If page refresh, restore their conversation.
  const restoredConversationIdRef = useRef<string | null>(null);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(() => {
    if (routeConversationId) return routeConversationId;
    if (activeStorageKey && !searchParams.toString() && !adoptedGuestDraft) {
      const savedId = browserStorage.get(activeStorageKey);
      // Each learner restores only their own generic tutor entry. Explicit task/topic links start fresh.
      restoredConversationIdRef.current = savedId;
      return savedId;
    }
    return null;
  });
  
  const { sendMessageStream, cancelMessage, checkReplyStatus, reconcilePendingReply, cancelPendingReply, loading, error, setError } = useChatbot();
  const { theme, toggleTheme } = useTheme();
  const clerk = useClerk();
  const editOwner = useAccountRequest();
  const queryClient = useQueryClient();
  const { canUse, tryUse, reserveUse, getLimit } = useSubscription();
  const { preferences } = useUserPreferences();
  const requestedTopic = getTopic(searchParams.get('topic') || '');
  const requestedReturnPath = safeInternalReturnPath(
    searchParams.get('return_to'),
    requestedTopic ? appRoutes.topic(requestedTopic.id) : '',
  );
  // An explicit link wins; otherwise a reopened conversation keeps the task it was using.
  const urlIntent = searchParams.get('intent');
  const chatIntent = urlIntent
    ? normalizeChatIntent(urlIntent)
    : (user?.id && activeConversationId && rememberedConversationIntent(user.id, activeConversationId)) || 'explain';
  useEffect(() => {
    // The URL changes before the route-sync effect updates the active chat.
    // Never save the destination's task under the chat we are leaving.
    if (urlIntent && user?.id && activeConversationId && routeConversationId === activeConversationId) {
      rememberConversationIntent(user.id, activeConversationId, normalizeChatIntent(urlIntent));
    }
  }, [activeConversationId, routeConversationId, urlIntent, user?.id]);
  const intentPlaceholder = getChatIntentPlaceholder(chatIntent);
  const [queuedUrlMessage, setQueuedUrlMessage] = useState<string | null>(null);
  const hasProcessedUrlMessage = useRef(false); // Prevent double-processing URL message
  
  // React Query hooks - replaces old useConversations hook
  // Only enable when Clerk is fully loaded AND user is signed in
  const { data: initData, isLoading: conversationsLoading } = useInitUserData(
    null, // Always load conversations list without specific conversation
    isLoaded && !!user?.id // Wait for Clerk to load AND user to be signed in
  );
  
  // Separate query for messages of the active conversation (for fast switching)
  const {
    data: conversationMessages,
    isError: messagesError,
    refetch: refetchMessages,
  } = useConversationMessages(
    activeConversationId
  );
  const {
    data: conversationRecord,
    isLoading: conversationLoading,
    refetch: refetchConversation,
  } = useConversation(routeConversationId || null);
  const conversations = initData?.conversations || [];
  const resolvedConversationRecord = conversationRecord
    || conversations.find((conversation) => conversation.id === routeConversationId);
  const linkedTopic = getTopic(
    resolvedConversationRecord?.learning_topic_id
      || (!routeConversationId ? requestedTopic?.id : '')
      || '',
  );
  const topicReturnPath = linkedTopic
    ? safeInternalReturnPath(searchParams.get('return_to'), appRoutes.topic(linkedTopic.id))
    : '';
  const savedConversationRequiresSignIn = !!routeConversationId && isLoaded && !isSignedIn;
  const conversationUnavailable = !!routeConversationId
    && isSignedIn === true
    && messagesError;
  
  const createConversationMutation = useCreateConversation();
  const deleteConversationMutation = useDeleteConversation();
  const updateConversationTitleMutation = useUpdateConversationTitle();
  
  // Extract data from React Query
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const messageInputRef = useRef<HTMLTextAreaElement>(null);
  const exportDialogRef = useRef<HTMLDivElement>(null);
  const exportCancelRef = useRef<HTMLButtonElement>(null);

  useModalAccessibility({
    isOpen: showExportModal,
    onClose: () => setShowExportModal(false),
    dialogRef: exportDialogRef,
    initialFocusRef: exportCancelRef,
  });
  const [failedAttempt, setFailedAttempt] = useState<SendAttempt | null>(null);
  const [copiedMessage, setCopiedMessage] = useState<'' | 'yes' | 'no'>('');
  const [failureTitle, setFailureTitle] = useState('Message not sent');
  // An edit that may or may not be saved: what the reloaded conversation shows is the answer.
  const [editNotice, setEditNotice] = useState<{ conversationId: string; text: string } | null>(null);
  // A dropped connection on a sent message: check the server before calling it lost.
  const recoveryRef = useRef<ReplyRecovery | null>(null);
  // An exchange whose saved copy has not loaded yet stays on screen until the
  // server transcript contains it, so a stale refresh cannot make it vanish.
  const pinnedExchangeRef = useRef<{ conversationId: string; message: string; priorQuestions: number; pendingId?: string; messages: ChatMessage[] } | null>(null);
  const [recoveringReply, setRecoveringReply] = useState(false);
  const [unavailableAttachments, setUnavailableAttachments] = useState<{
    conversationId: string; messageIndex: number; persistedId: number; renderKey?: string;
    originalContent: string; files: { index: number; name: string }[]; skipAll?: boolean;
  } | null>(null);
  const [completedEdit, setCompletedEdit] = useState<{ renderKey: string; message: string }>();
  const [completedSend, setCompletedSend] = useState<{ message: string; files?: File[] }>();
  const [preparingSend, setPreparingSend] = useState(false);
  const [unsavedReply, setUnsavedReply] = useState(false);
  const mountedRef = useRef(true);
  const navigationGeneration = useRef(0);
  const sendGeneration = useRef(0);
  const editAbort = useRef<AbortController | null>(null);
  const previewUrls = useRef(new Set<string>());
  const pendingAttemptRef = useRef<SendAttempt | null>(null);
  const scopeConversation = useRef(activeConversationId);
  scopeConversation.current = activeConversationId;
  const resumedReply = useResumedReply({
    ownerId: isSignedIn ? user?.id || null : null,
    conversationId: activeConversationId,
    check: checkReplyStatus,
    cancel: cancelPendingReply,
    isLive: () => Boolean(pendingAttemptRef.current),
    load: async (record: PendingReply, signal: AbortSignal) => {
      for (let load = 0; load < 5; load += 1) {
        if (load) await waitOrWake(1500 * load, signal);
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          await Promise.race([
            queryClient.refetchQueries({ queryKey: ['messages', record.conversationId, user?.id], type: 'active' }, { throwOnError: true }),
            new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Load timed out')), 10000); }),
          ]);
        } catch {
          continue;
        } finally {
          clearTimeout(timer);
        }
        if (signal.aborted || scopeConversation.current !== record.conversationId) return false;
        const saved = queryClient.getQueryData<ConversationMessage[]>(['messages', record.conversationId, user?.id]);
        if (saved && hasSavedPendingReply(saved, record)) {
          const confirmedDraft = confirmDispatchedDraft(record.pendingId);
          if (confirmedDraft) setCompletedSend({ message: confirmedDraft.text.trim(), files: confirmedDraft.files });
          setMessages(toChatMessages(saved));
          return true;
        }
      }
      return false;
    },
  });
  const replyPending = recoveringReply || resumedReply.pending;
  useEffect(() => {
    mountedRef.current = true;
    const urls = previewUrls.current;
    return () => { moveAttemptDraft(pendingAttemptRef.current); mountedRef.current = false; sendGeneration.current += 1; editAbort.current?.abort(); recoveryRef.current?.controller.abort(); urls.forEach(url => URL.revokeObjectURL(url)); };
  }, []);
  useEffect(() => {
    if (pendingAttemptRef.current && activeConversationId !== pendingAttemptRef.current.conversationId) {
      sendGeneration.current += 1;
      // Leaving stops checking; the server still saves the reply in its conversation.
      recoveryRef.current?.controller.abort();
      moveAttemptDraft(pendingAttemptRef.current);
      pendingAttemptRef.current = null;
      isSendingMessageRef.current = false;
      void cancelMessage(false);
      editAbort.current?.abort();
      setPreparingSend(false);
    }
    if (pinnedExchangeRef.current && pinnedExchangeRef.current.conversationId !== activeConversationId) {
      pinnedExchangeRef.current = null;
      setUnsavedReply(false);
    }
    setCompletedSend(undefined);
    setFailedAttempt(previous => previous?.conversationId === activeConversationId ? previous : null);
    setUnavailableAttachments(previous => previous?.conversationId === activeConversationId ? previous : null);
  // cancelMessage is invoked only when the conversation scope changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConversationId]);

  useEffect(() => {
    const recoverable = pendingAttemptRef.current?.edit?.originalMessages || [];
    const displayed = new Set([...messages, ...recoverable].flatMap(message => message.file_urls?.map(file => file.url) || []));
    previewUrls.current.forEach(url => {
      if (!displayed.has(url)) { URL.revokeObjectURL(url); previewUrls.current.delete(url); }
    });
  }, [messages]);

  const isSendingMessageRef = useRef(false); // Track if we're currently sending a message
  const previousRouteConversationIdRef = useRef(routeConversationId);

  // Keep the stable route and active record synchronized during back/forward navigation.
  useEffect(() => {
    if (routeConversationId && isSignedIn) {
      setActiveConversationId(routeConversationId);
    } else if (previousRouteConversationIdRef.current) {
      setActiveConversationId(null);
      setMessages([]);
      if (activeStorageKey) browserStorage.remove(activeStorageKey);
    }
    previousRouteConversationIdRef.current = routeConversationId;
  }, [activeStorageKey, isSignedIn, routeConversationId]);

  // Persist a direct record ID only after the owner-scoped message request succeeds.
  useEffect(() => {
    if (routeConversationId && isSignedIn && conversationMessages && !messagesError) {
      if (activeStorageKey) browserStorage.set(activeStorageKey, routeConversationId);
    }
  }, [activeStorageKey, conversationMessages, isSignedIn, messagesError, routeConversationId]);

  // Upgrade the legacy restored-chat state to a stable, refreshable record URL.
  useEffect(() => {
    const restoredConversationId = restoredConversationIdRef.current;
    if (
      isLoaded
      && isSignedIn
      && restoredConversationId
      && activeConversationId === restoredConversationId
      && !routeConversationId
      && !searchParams.has('message')
    ) {
      // Consume the one-time restoration before navigating. A later browser
      // Back action to /chat must remain a new-chat route.
      restoredConversationIdRef.current = null;
      navigate(appRoutes.conversation(restoredConversationId), { replace: true });
    }
  }, [activeConversationId, isLoaded, isSignedIn, navigate, routeConversationId, searchParams]);


  // Clear active conversation and messages when user signs out (for fresh login next time)
  useEffect(() => {
    if (isLoaded && !isSignedIn) {
      setActiveConversationId(null);
      setMessages([]);
    }
  }, [activeStorageKey, isLoaded, isSignedIn]);

  // On mount: Invalidate messages for active conversation to catch any background completions
  // This handles the case where user left during streaming and returned to the chat page
  useEffect(() => {
    if (activeConversationId && isSignedIn) {
      queryClient.invalidateQueries({ queryKey: ['messages', activeConversationId] });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Only on mount

  // Load messages from the separate messages query (for fast conversation switching)
  useEffect(() => {
    // Don't load messages if we're currently sending one (prevents race condition)
    if (isSendingMessageRef.current) {
      return;
    }
    
    // If no active conversation, clear messages (new chat)
    if (!activeConversationId) {
      setMessages([]);
      setIsSwitchingConversation(false);
      return;
    }
    
    // Load messages from the separate conversation messages query
    if (conversationMessages) {
      const pinned = pinnedExchangeRef.current;
      if (unsavedReply && pinned && pinned.conversationId === activeConversationId
        && transcriptHasExchange(conversationMessages, pinned.message, pinned.priorQuestions, pinned.pendingId)) {
        if (user?.id && pinned.pendingId) forgetPendingReply(user.id, pinned.conversationId, pinned.pendingId);
        setUnsavedReply(false);
        setError(null);
      }
      // Keep each saved message's on-screen identity so a refresh never remounts it.
      setMessages(prev => {
        const keys = new Map(prev.flatMap(msg => msg.id && msg.renderKey ? [[`${msg.id}-${msg.role}`, msg.renderKey] as const] : []));
        const loaded = toChatMessages(conversationMessages).map(msg => {
          const renderKey = keys.get(`${msg.id}-${msg.role}`);
          return renderKey ? { ...msg, renderKey } : msg;
        });
        const pinned = pinnedExchangeRef.current;
        if (!pinned || pinned.conversationId !== activeConversationId) return loaded;
        if (transcriptHasExchange(conversationMessages, pinned.message, pinned.priorQuestions, pinned.pendingId)) {
          pinnedExchangeRef.current = null;
          return loaded;
        }
        return [...loaded, ...pinned.messages];
      });
      // Clear switching state once messages are loaded
      setIsSwitchingConversation(false);
    }
  }, [conversationMessages, activeConversationId, unsavedReply, setError, user?.id]);

  // Clear state when user signs out
  useEffect(() => {
    if (isSignedIn === false) {
      setMessages([]);
      setActiveConversationId(null);
      // Invalidate all queries to clear cache
      queryClient.clear();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSignedIn]); // Only depend on isSignedIn

  // Handle message from URL params (from homepage quick chat)
  // This should start a NEW chat and send the message
  useEffect(() => {
    const messageFromUrl = searchParams.get('message');
    
    // Only process if we have a message AND user is ready AND we haven't already processed it
    if (!messageFromUrl || !isSignedIn || loading || conversationsLoading || hasProcessedUrlMessage.current) {
      return;
    }
    
    // Mark as processed FIRST to prevent any race conditions
    hasProcessedUrlMessage.current = true;
    
    // Remove only the one-shot message; preserve topic and return context.
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('message');
    navigate(`${appRoutes.chat()}?${nextParams.toString()}`, { replace: true });
    
    // Start a new chat by clearing the active conversation
    setActiveConversationId(null);
    setMessages([]);
    if (activeStorageKey) browserStorage.remove(activeStorageKey);
    
    // Send from the next committed new-chat scope, never a delayed old closure.
    setQueuedUrlMessage(messageFromUrl);
    
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, isSignedIn, loading, conversationsLoading, setSearchParams]); // handleSend is stable

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Cmd/Ctrl + K - Focus input
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        messageInputRef.current?.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const { showScrollButton, resumeFollowing, resetScrollTracking, restoreScrollPosition } = useChatAutoScroll(
    messagesContainerRef, messages,
  );
  useEffect(() => {
    if (!isSendingMessageRef.current) resetScrollTracking();
  }, [activeConversationId, resetScrollTracking]);

  const canScrollDown = messages.length > 0 && showScrollButton;
  const handleScrollDown = (event: MouseEvent<HTMLButtonElement>) => {
    // The button goes away once it has done its work; don't let the focus go with it.
    const held = document.activeElement === event.currentTarget;
    resumeFollowing();
    if (!held) return;
    // The field on a computer. On a phone that would open the keyboard, and while a reply runs the field is off.
    if (window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) messageInputRef.current?.focus();
    if (document.activeElement === event.currentTarget) messagesContainerRef.current?.focus({ preventScroll: true });
  };
  const isCurrentlyStreaming = messages.some(message => message.isStreaming);

  const largeText = useLargeText();
  // No room under the messages for more than the field.
  const lowForText = useMediaQuery('(max-height: 26rem)');
  // There the page is taller than the window and scrolls.
  const lowComputer = useMediaQuery(LOW_COMPUTER) && !viewport.isMobile;
  const lowView = viewport.height < 420 && !lowComputer;
  const crowded = largeText || lowForText;
  // Handler to open sign-in modal for unauthenticated users
  const handleSignInClick = () => {
    clerk.openSignIn();
  };
  // Back to this page, where the draft is waiting.
  const handleSignUpClick = () => {
    const here = window.location.href;
    clerk.openSignUp({ forceRedirectUrl: here, signInForceRedirectUrl: here });
  };

  // Guests can explore every task; an account is needed only to send.
  const handleStarterSelect = (intent: ChatIntent, fromKeyboard = false) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('intent', intent);
    setSearchParams(nextParams, { replace: true });
    // On a phone its keyboard would cover the questions that just opened, and a guest is still looking around.
    // Someone on the keyboard goes on from the row, to its questions.
    if (!fromKeyboard && isSignedIn && window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) requestAnimationFrame(() => messageInputRef.current?.focus());
  };
  // A guest's starter goes into the composer to edit or send after signing in.
  const [composerPrefill, setComposerPrefill] = useState<{ text: string; id: number }>();
  const prefillComposer = (text: string) => setComposerPrefill(previous => ({ text, id: (previous?.id ?? 0) + 1 }));

  const handleSend = async (message: string, files?: File[], learningTopicOverride?: string, retry?: SendAttempt, usageApproved = false): Promise<boolean> => {
    if (failedAttempt?.reservationPending && !retry) return false;
    if (!mountedRef.current || activeConversationId !== scopeConversation.current || !isSignedIn || isSendingMessageRef.current || replyPending || (retry && retry.conversationId !== scopeConversation.current)) return false;
    const sendTopic = getTopic(learningTopicOverride || '') || linkedTopic;
    const attempt: SendAttempt = retry || {
      logicalSendId: `tutor_${crypto.randomUUID()}`, message, files, conversationId: activeConversationId, mode, intent: chatIntent,
      topicId: sendTopic?.id || requestedTopic?.id, skillLevel: preferences.skill_level,
      returnTo: requestedReturnPath, todayStep: searchParams.get('today_step') || undefined, todayDay: searchParams.get('today_day') || undefined,
    };
    const approvedUsage = usageApproved || Boolean(attempt.edit);
    let editCommitted = false;
    let saveFailed = false;
    let resumeAfterSend = false;
    let dispatchedPendingId: string | undefined;
    const initialDraftScope = user?.id ? tutorDraftKey(user.id, activeConversationId) : undefined;
    const initialDraft = readTutorDraft(initialDraftScope);
    attempt.draftScope = initialDraftScope;
    attempt.draftDestination = user?.id ? tutorDraftKey(user.id, attempt.conversationId) : undefined;
    let acceptedSend = false;
    let reserved = false;
    const generation = ++sendGeneration.current;
    pendingAttemptRef.current = attempt;
    const isCurrent = () => mountedRef.current && generation === sendGeneration.current
      && (!attempt.edit || scopeConversation.current === attempt.conversationId);
    const restoreEdit = () => {
      if (isCurrent() && attempt.edit) {
        setMessages(attempt.edit.originalMessages);
        restoreScrollPosition(attempt.edit.scrollTop);
      }
    };
    const fail = (reason: string, title = 'Message not sent') => {
      if (!isCurrent()) return;
      setFailedAttempt(attempt);
      setFailureTitle(title);
      setError(reason);
    };
    const failFrom = (error: unknown, reason: string) => {
      if (!isSignInExpired(error)) return fail(reason);
      attempt.signInExpired = true;
      // Signing in again clears what is typed here, as any sign-out does.
      fail(`Copy your message, then sign in again.${attempt.files?.length ? ' Add your files again after that.' : ''}`, 'Your sign-in expired');
    };
    attempt.signInExpired = false;
    setCopiedMessage('');
    setError(null);
    setUnsavedReply(false);
    setFailedAttempt(null);
    setEditNotice(null);
    setPreparingSend(true);
    // A new send supersedes any pinned, unconfirmed exchange; later refreshes show the server's truth.
    pinnedExchangeRef.current = null;
    const priorQuestions = (attempt.edit ? attempt.edit.originalMessages.slice(0, attempt.edit.messageIndex) : messages)
      .filter(msg => msg.role === 'user').length;
    // ========================================================================
    // OPTIMISTIC UI: Show messages IMMEDIATELY before any API calls
    // This makes the UI feel instant even if backend operations take time
    // ========================================================================
    
    // Quick sync check - if we already know they're over limit, block immediately
    if (!retry && !approvedUsage && isSignedIn && !canUse('chat')) {
      setShowUpgradePrompt(true);
      setPreparingSend(false);
      return false;
    }
    
    // Mark that we're sending a message (prevents race condition with message loading)
    isSendingMessageRef.current = true;
    
    // Reset scroll tracking - user wants to see the response
    resetScrollTracking();

    try {
      // Create local preview URLs for ALL files (for immediate display)
      const localFileUrls = files?.map(file => ({
        url: URL.createObjectURL(file),
        filename: file.name,
        type: (file.type.startsWith('image/') ? 'image' : 'document') as 'image' | 'document',
        content_type: file.type
      }));

      localFileUrls?.forEach(file => previewUrls.current.add(file.url));

      // Generate unique IDs for optimistic messages (so we can remove them if needed)
      const editedOriginal = attempt.edit?.originalMessages[attempt.edit.messageIndex];
      const userMessageId = editedOriginal?.id || `user_${Date.now()}`;
      const assistantMessageId = `streaming_${Date.now()}`;

      // INSTANT: Add user message immediately
      const userMessage: ChatMessage = {
        id: userMessageId,
        renderKey: editedOriginal ? editedOriginal.renderKey || (editedOriginal.id ? `${editedOriginal.id}-${editedOriginal.role}` : String(attempt.edit!.messageIndex)) : userMessageId,
        role: 'user',
        content: message,
        file_urls: localFileUrls,
        timestamp: Date.now(),
      };

      // INSTANT: Add thinking indicator immediately
      const placeholderMessage: ChatMessage = {
        id: assistantMessageId,
        renderKey: assistantMessageId,
        isStreaming: true,
        role: 'assistant',
        content: '',  // Empty - will show thinking animation
        timestamp: Date.now(),
        sources: [],
        used_rag: false,
        used_web_search: false,
      };
      setMessages(prev => attempt.edit
        ? [...attempt.edit.originalMessages.slice(0, attempt.edit.messageIndex), userMessage, placeholderMessage]
        : [...prev, userMessage, placeholderMessage]);

      // Helper to remove optimistic messages on failure
      const removeOptimisticMessages = () => {
        if (!isCurrent()) return;
        localFileUrls?.forEach(file => { URL.revokeObjectURL(file.url); previewUrls.current.delete(file.url); });
        if (attempt.edit) restoreEdit();
        else setMessages(prev => prev.filter(msg => msg.id !== userMessageId && msg.id !== assistantMessageId));
        isSendingMessageRef.current = false;
      };

      let conversationPromise: Promise<string> | null = null;
      let currentConversationId = attempt.conversationId;

      // Check usage before creating a durable record so a denied send cannot
      // leave an empty conversation or trigger late navigation.
      if (!approvedUsage && isSignedIn) {
        let allowed: boolean;
        try {
          const reservation = await reserveUse('chat', attempt.logicalSendId, Boolean(attempt.dispatchToken));
          if (reservation.status === 'reservation_pending') {
            removeOptimisticMessages();
            attempt.reservationPending = true;
            setFailedAttempt({ ...attempt });
            return false;
          }
          attempt.reservationPending = false;
          allowed = reservation.success;
          reserved = allowed && Boolean(reservation.dispatch_token);
          attempt.dispatchToken = reservation.dispatch_token || undefined;
        } catch (usageError) {
          console.error('Failed to verify chat usage:', usageError);
          removeOptimisticMessages();
          failFrom(usageError, isConnectionFailure(usageError) ? describeSendFailure(usageError) : 'We couldn’t send this. Please try again.');
          return false;
        }
        if (!isCurrent()) return false;
        if (!allowed) {
          removeOptimisticMessages();
          setShowUpgradePrompt(true);
          return false;
        }
      }

      if (!currentConversationId) {
        const generatedTitle = message.trim().slice(0, 50);
        conversationPromise = createConversationMutation.mutateAsync({
          title: generatedTitle,
          learningTopicId: attempt.topicId,
        })
          .then((newConv) => {
            if (!isCurrent()) throw new CancelledError();
            attempt.conversationId = newConv.id;
            attempt.draftDestination = user?.id ? tutorDraftKey(user.id, newConv.id) : undefined;
            setActiveConversationId(newConv.id);
            if (activeStorageKey) browserStorage.set(activeStorageKey, newConv.id);
            const conversationUrl = new URL(appRoutes.conversation(newConv.id, {
              topicId: newConv.learning_topic_id || sendTopic?.id || requestedTopic?.id,
              returnTo: attempt.returnTo,
            }), window.location.origin);
            conversationUrl.searchParams.set('intent', attempt.intent);
            if (attempt.todayStep) conversationUrl.searchParams.set('today_step', attempt.todayStep);
            if (attempt.todayDay) conversationUrl.searchParams.set('today_day', attempt.todayDay);
            navigate(conversationUrl.pathname + conversationUrl.search, { replace: true });
            return newConv.id;
          });
      }

      // Wait for conversation to be created if needed
      if (conversationPromise) {
        try {
          currentConversationId = await conversationPromise;
        } catch (err) {
          console.error('Failed to create conversation:', err);
          removeOptimisticMessages();
          failFrom(err, isConnectionFailure(err) ? describeSendFailure(err) : 'Could not start the conversation. Your draft is still here.');
          return false;
        }
      }

      // ========================================================================
      // STREAMING: Now send the actual message
      // ========================================================================
      
      if (!isCurrent()) return false;
      if (attempt.files?.length && !attempt.uploadFiles) {
        attempt.uploadFiles = await prepareFilesForUpload(attempt.files);
        if (!isCurrent()) return false;
      }
      setPreparingSend(false);

      const recoverDroppedReply = async (pendingId: string, stopRequested = false): Promise<boolean> => {
        const controller = new AbortController();
        const recovery: ReplyRecovery = { pendingId, controller, stopRequested };
        if (user?.id && currentConversationId) rememberPendingReply(user.id, {
          pendingId, conversationId: currentConversationId, priorQuestions, createdAt: Date.now(),
        });
        recoveryRef.current = recovery;
        setRecoveringReply(true);
        const updatePlaceholder = (update: Partial<ChatMessage>) => {
          if (!isCurrent()) return;
          setMessages(prev => prev.map(msg => msg.id === assistantMessageId ? { ...msg, ...update } : msg));
        };
        const showPinnedNotice = (notice: string) => {
          if (!isCurrent() || !currentConversationId) return;
          const question: ChatMessage = { ...userMessage, id: undefined };
          const note: ChatMessage = {
            renderKey: `${assistantMessageId}_notice`, role: 'system', systemType: 'notice', content: notice, timestamp: Date.now(),
          };
          setMessages(prev => {
            const partial = prev.find(msg => msg.id === assistantMessageId);
            const kept: ChatMessage[] = [question, ...(partial?.content
              ? [{ ...partial, id: undefined, isStreaming: false, recovery: undefined, statusText: undefined }] : []), note];
            pinnedExchangeRef.current = { conversationId: currentConversationId!, message: attempt.message, priorQuestions, pendingId, messages: kept };
            return [...prev.filter(msg => msg.id !== userMessageId && msg.id !== assistantMessageId), ...kept];
          });
        };
        const finishRecovery = () => {
          if (recoveryRef.current === recovery) {
            recoveryRef.current = null;
            if (mountedRef.current) setRecoveringReply(false);
          }
        };
        // The status says the exchange is saved; load it, confirm it is really the
        // one just sent, and only then replace the on-screen copy.
        const loadSavedExchange = async (loads = 5): Promise<ChatMessage[] | null> => {
          for (let load = 0; load < loads; load += 1) {
            if (load) {
              try { await waitOrWake(1500 * load, controller.signal); } catch { return null; }
            }
            try {
              await Promise.race([
                queryClient.refetchQueries({ queryKey: ['messages', currentConversationId], type: 'active' }, { throwOnError: true }),
                new Promise((_, reject) => setTimeout(() => reject(new Error('Load timed out')), 10000)),
              ]);
            } catch {
              continue;
            }
            if (!isCurrent()) return null;
            const saved = queryClient.getQueriesData<ConversationMessage[]>({ queryKey: ['messages', currentConversationId] })
              .find(([, data]) => Array.isArray(data))?.[1];
            if (saved && transcriptHasExchange(saved, attempt.message, priorQuestions, pendingId)) return toChatMessages(saved);
          }
          return null;
        };

        let outcome: RecoveryOutcome | 'stopped';
        try {
          outcome = await waitForReplyOutcome({
            check: checkSignal => checkReplyStatus(pendingId, checkSignal), signal: controller.signal,
            onPhase: phase => updatePlaceholder({ isStreaming: false, recovery: recovery.stopRequested && phase !== 'offline' ? 'stopping' : phase }),
          });
        } catch {
          outcome = 'stopped';
        }
        if (!isCurrent()) {
          finishRecovery();
          return false;
        }
        if (outcome === 'stopped') {
          finishRecovery();
          if (!isCurrent()) return false;
          resumeAfterSend = true;
          showPinnedNotice('Checking stopped before the reply outcome was confirmed. Reopen this chat to check it.');
          isSendingMessageRef.current = false;
          return false;
        }
        if (outcome === 'retryable' || outcome === 'abandoned') {
          if (user?.id && currentConversationId) forgetPendingReply(user.id, currentConversationId, pendingId);
          finishRecovery();
          removeOptimisticMessages();
          fail('Your message did not start. Your draft is still here. Send it again when you’re ready.');
          return false;
        }
        if (outcome === 'not_found') {
          // Registration is best effort. A missing row can mean a worker is
          // still generating without tracking, so never offer a duplicate resend.
          recovery.settled = true;
          const found = await loadSavedExchange(1);
          if (!isCurrent()) {
            finishRecovery();
            return false;
          }
          if (found) {
            if (user?.id && currentConversationId) forgetPendingReply(user.id, currentConversationId, pendingId);
            finishRecovery();
            const [question, reply] = found.slice(-2);
            if (question?.role === 'user' && reply?.role === 'assistant') {
              question.renderKey = userMessage.renderKey;
              reply.renderKey = assistantMessageId;
            }
            setMessages(found);
            isSendingMessageRef.current = false;
            acceptedSend = true;
            if (readTutorDraft(initialDraftScope) === initialDraft) setCompletedSend({ message: attempt.message, files: attempt.files });
            return true;
          }
        }
        if (outcome === 'complete' || outcome === 'failed' || outcome === 'cancelled') {
          // The server has finished; there is nothing left to stop.
          recovery.settled = true;
          updatePlaceholder({ recovery: 'checking' });
          const recovered = await loadSavedExchange();
          finishRecovery();
          if (!isCurrent()) return false;
          if (recovered) {
            if (user?.id && currentConversationId) forgetPendingReply(user.id, currentConversationId, pendingId);
            // Keep the on-screen exchange mounted while it becomes the saved copy.
            const [question, reply] = recovered.slice(-2);
            if (question?.role === 'user' && reply?.role === 'assistant') {
              question.renderKey = userMessage.renderKey;
              reply.renderKey = assistantMessageId;
            }
            setMessages(recovered);
          } else if (outcome === 'failed') {
            // A failed terminal status may mean generation finished but the
            // database save failed. Preserve any received text and the draft;
            // there is no active request to wait for or automatically resend.
            if (user?.id && currentConversationId) forgetPendingReply(user.id, currentConversationId, pendingId);
            setUnsavedReply(true);
            setError('This reply ended without a confirmed saved copy. Your draft is still here. Copy any text you need before leaving.');
            setMessages(prev => {
              const kept = prev.map((msg): ChatMessage => msg.id === assistantMessageId
                ? { ...msg, id: undefined, isStreaming: false, recovery: undefined, statusText: undefined,
                  content: msg.content || 'Reply ended before any text was received.' }
                : msg.id === userMessageId ? { ...msg, id: undefined } : msg);
              if (currentConversationId) pinnedExchangeRef.current = { conversationId: currentConversationId,
                message: attempt.message, priorQuestions, pendingId, messages: kept.slice(-2) };
              return kept;
            });
            isSendingMessageRef.current = false;
            return false;
          } else {
            showPinnedNotice('HåfaGPT reported this reply finished, but its saved copy could not be loaded. Check again in a moment.');
            resumeAfterSend = true;
            isSendingMessageRef.current = false;
            return false;
          }
          isSendingMessageRef.current = false;
          if (outcome === 'failed') fail('HåfaGPT couldn’t finish this reply. Please try again.', 'Reply didn’t finish');
          acceptedSend = true;
            if (readTutorDraft(initialDraftScope) === initialDraft) setCompletedSend({ message: attempt.message, files: attempt.files });
          return true;
        }
        finishRecovery();
        if (outcome === 'unavailable') {
          // The outcome is unknown: keep the message on screen rather than hide a reply that may exist.
          showPinnedNotice('HåfaGPT couldn’t confirm this reply. Reopen this chat in a moment to check for it.');
          isSendingMessageRef.current = false;
          if (currentConversationId) resumedReply.defer({ pendingId, conversationId: currentConversationId, priorQuestions, createdAt: Date.now() });
          return false;
        }
        if (outcome === 'timed_out' && currentConversationId) {
          showPinnedNotice('Your connection dropped before this reply could be confirmed. Your draft is still here.');
          isSendingMessageRef.current = false;
          resumedReply.defer({ pendingId, conversationId: currentConversationId, priorQuestions, createdAt: Date.now() });
          return false;
        }
        showPinnedNotice(outcome === 'not_found'
          ? 'HåfaGPT couldn’t track this reply. It may still be finishing. Check again, or start a new chat while this one finishes.'
          : 'The reply outcome is still unknown. Check this chat again before sending another message.');
        isSendingMessageRef.current = false;
        resumeAfterSend = true;
        return false;
      };

      try {
        await sendMessageStream(
          attempt.message,
          attempt.mode,
          currentConversationId,
          {
            onRequestStarted: pendingId => {
              if (!isCurrent() || !user?.id || !currentConversationId) return;
              dispatchedPendingId = pendingId;
              if (initialDraftScope) captureDispatchedDraft(pendingId, initialDraftScope, initialDraft);
              rememberPendingReply(user.id, { pendingId, conversationId: currentConversationId, priorQuestions, createdAt: Date.now() });
              forgetPreparingSend(user.id, pendingId);
            },
            onStatus: (label) => {
              if (!isCurrent()) return;
              setMessages(prev => prev.map(msg => msg.id === assistantMessageId ? { ...msg, statusText: label } : msg));
            },
            onChunk: (_chunk, fullContent) => {
              if (!isCurrent()) return;
              setMessages((prev) => 
                prev.map((msg) => 
                  msg.id === assistantMessageId 
                    ? { ...msg, content: fullContent, statusText: undefined }
                    : msg
                )
              );
            },
            onMetadata: (metadata) => {
              if (!isCurrent()) return;
              setMessages((prev) =>
                prev.map((msg) =>
                  msg.id === assistantMessageId
                    ? { ...msg, ...metadata }
                    : msg
                )
              );
            },
            onDone: (response_time, saved, saveWarning) => {
              if (!isCurrent()) return;
              saveFailed = saved === false;
              if (!saveFailed && dispatchedPendingId && user?.id && currentConversationId) forgetPendingReply(user.id, currentConversationId, dispatchedPendingId);
              if (saveFailed) {
                setUnsavedReply(true);
                setError(saveWarning || 'This reply could not be saved. Keep this page open and copy it before leaving.');
              }
              editCommitted = Boolean(attempt.edit);
              if (attempt.edit) setCompletedEdit({ renderKey: userMessage.renderKey!, message: attempt.message });
              setMessages((prev) => {
                const completed = prev.map((msg) => {
                  if (msg.id === assistantMessageId) {
                    return { ...msg, response_time, id: undefined, isStreaming: false };
                  }
                  // Also clear the user message ID (it's now persisted)
                  if (msg.id === userMessageId) {
                    return { ...msg, id: undefined };
                  }
                  return msg;
                });
                if (saveFailed && currentConversationId) pinnedExchangeRef.current = {
                  conversationId: currentConversationId, message: attempt.message, priorQuestions,
                  pendingId: dispatchedPendingId,
                  messages: completed.slice(-2),
                };
                return completed;
              });
              isSendingMessageRef.current = false;
            },
            onError: (errorMsg) => {
              if (!isCurrent()) return;
              if (editCommitted) { setError(null); return; }
              if (dispatchedPendingId && user?.id && currentConversationId) forgetPendingReply(user.id, currentConversationId, dispatchedPendingId);
              fail(errorMsg);
              console.error('Streaming error:', errorMsg);
              removeOptimisticMessages();
              isSendingMessageRef.current = false;
            },
            onCancelled: (saved, saveWarning) => {
              if (!isCurrent()) return;
              saveFailed = saved === false;
              if (!saveFailed && dispatchedPendingId && user?.id && currentConversationId) forgetPendingReply(user.id, currentConversationId, dispatchedPendingId);
              if (attempt.edit) {
                if (!editCommitted) {
                  removeOptimisticMessages();
                  fail('Editing stopped. Your edit is still here.');
                }
                return;
              }
              if (saveFailed) {
                setUnsavedReply(true);
                setError(saveWarning || 'This stopped reply could not be saved. Keep this page open and copy it before leaving.');
              }
              setMessages((prev) => {
                const stopped = prev.map((msg): ChatMessage => {
                  if (msg.id === assistantMessageId) {
                    if (saveFailed) return {
                      ...msg, id: undefined, isStreaming: false,
                      content: msg.content ? `${msg.content}\n\nReply stopped before completion.` : 'Reply stopped before completion.',
                      role: msg.content ? 'assistant' as const : 'system' as const,
                      systemType: msg.content ? undefined : 'notice' as const,
                    };
                    return {
                      ...msg,
                      id: undefined,
                      isStreaming: false,
                      content: 'Message cancelled',
                      systemType: 'cancelled',
                      cancelled: true,
                      role: 'system' as const,
                    };
                  }
                  if (msg.id === userMessageId) {
                    return { ...msg, id: undefined };
                  }
                  return msg;
                });
                if (saveFailed && currentConversationId) pinnedExchangeRef.current = {
                  conversationId: currentConversationId, message: attempt.message, priorQuestions,
                  pendingId: dispatchedPendingId, messages: stopped.slice(-2),
                };
                return stopped;
              });
              isSendingMessageRef.current = false;
            },
          },
          attempt.uploadFiles || attempt.files,
          attempt.skillLevel,
          attempt.intent,
          attempt.topicId,
          attempt.edit ? { messageId: attempt.edit.messageId, revision: attempt.edit.revision } : undefined,
          attempt.edit || !attempt.dispatchToken ? undefined : { id: attempt.logicalSendId, dispatchToken: attempt.dispatchToken },
        );
      } catch (streamError) {
        if (!(streamError instanceof ConnectionLostError) || !isCurrent()) throw streamError;
        return await recoverDroppedReply(streamError.pendingId, streamError.stopRequested);
      }
      if (!isCurrent()) return false;
      if (saveFailed) return false;
      if (!attempt.edit) {
        acceptedSend = true;
            if (readTutorDraft(initialDraftScope) === initialDraft) setCompletedSend({ message: attempt.message, files: attempt.files });
      }
      return true;
      
    } catch (err) {
      if (attempt.edit && editCommitted && isCurrent()) {
        setError(null);
        setFailedAttempt(null);
        return true;
      }
      if (err instanceof EditUnconfirmedError && attempt.edit) {
        const conversationId = attempt.conversationId!;
        let text = 'We couldn’t confirm whether your edit was saved. This is the conversation as it is saved now.';
        try {
          await queryClient.invalidateQueries({ queryKey: ['messages', conversationId, user?.id] }, { throwOnError: true });
          const saved = queryClient.getQueryData<ConversationMessage[]>(['messages', conversationId, user?.id]);
          if (!saved) throw new Error('Not loaded');
          if (isCurrent()) setMessages(toChatMessages(saved));
        } catch {
          restoreEdit();
          text = 'We couldn’t confirm whether your edit was saved. Reopen this conversation in a moment to check.';
        }
        if (isCurrent()) setEditNotice({ conversationId, text });
        return false;
      }
      restoreEdit();
      if (!(err instanceof CancelledError)) {
        console.error('Failed to send message:', err);
      }
      if (err instanceof CancelledError) {
        if (saveFailed) return false;
        if (attempt.edit) { fail('Editing stopped. Your edit is still here.'); return false; }
        return isCurrent();
      }
      failFrom(err, describeSendFailure(err));
      return false;
    } finally {
      if (reserved && !dispatchedPendingId && !attempt.edit) {
        try {
          await reconcilePendingReply(attempt.logicalSendId);
          if (user?.id) forgetPreparingSend(user.id, attempt.logicalSendId);
        } catch { /* Keep the same key available for retry; no blind refund. */ }
      }
      refreshDay(queryClient); // The question counts for today, or was given back
      if (!isCurrent()) moveAttemptDraft(attempt);
      if (isCurrent()) {
        if (!attempt.edit && user?.id && initialDraftScope) {
          const destination = tutorDraftKey(user.id, attempt.conversationId);
          if (acceptedSend && readTutorDraft(initialDraftScope) === initialDraft) {
            keepTutorDraft(initialDraftScope, { text: '', files: [] });
            keepTutorDraft(destination, { text: '', files: [] });
          } else moveAttemptDraft(attempt);
          if (acceptedSend) confirmDispatchedDraft(dispatchedPendingId || attempt.logicalSendId);
        }
        isSendingMessageRef.current = false;
        pendingAttemptRef.current = null;
        setPreparingSend(false);
        if (resumeAfterSend) resumedReply.retry();
      }

    }
  };

  useEffect(() => {
    if (queuedUrlMessage && hasProcessedUrlMessage.current && !activeConversationId && !routeConversationId) {
      hasProcessedUrlMessage.current = false;
      setQueuedUrlMessage(null);
      void handleSend(queuedUrlMessage);
    }
  // handleSend must come from the committed new-chat scope, not the URL effect.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queuedUrlMessage, activeConversationId, routeConversationId]);

  const handleNewConversation = async () => {
    const navigation = ++navigationGeneration.current;
    moveAttemptDraft(pendingAttemptRef.current);
    sendGeneration.current += 1;
    recoveryRef.current?.controller.abort();
    pendingAttemptRef.current = null;
    editAbort.current?.abort();
    setPreparingSend(false);
    setError(null);
    try {
      // Cancel any in-progress streaming to prevent callbacks from affecting new chat
      await cancelMessage(false);
      if (!mountedRef.current || navigation !== navigationGeneration.current) return;
      
      // Clear the sending flag so message loading works correctly
      isSendingMessageRef.current = false;
      
      // Don't create conversation yet - just clear messages
      // Conversation will be created when user sends first message
      setActiveConversationId(null);
      if (activeStorageKey) browserStorage.remove(activeStorageKey);
      setMessages([]);
      // Ensure switching state is cleared (prevents loading flash)
      setIsSwitchingConversation(false);
      // Always close sidebar for cleaner UX
      if (sidebarModalOpen) setSidebarOpen(false);
      navigate(appRoutes.chat({
        topicId: linkedTopic?.id,
        returnTo: topicReturnPath,
      }));
    } catch (err) {
      console.error('Failed to create conversation:', err);
    }
  };

  const handleSelectConversation = async (conversationId: string) => {
    const navigation = ++navigationGeneration.current;
    // Skip if already on this conversation
    if (conversationId === activeConversationId) {
      if (sidebarModalOpen) setSidebarOpen(false);
      return;
    }
    
    sendGeneration.current += 1;
    recoveryRef.current?.controller.abort();
    pendingAttemptRef.current = null;
    editAbort.current?.abort();
    setPreparingSend(false);
    setError(null);
    // Cancel any in-progress streaming to prevent callbacks from affecting new conversation
    await cancelMessage(false);
    if (!mountedRef.current || navigation !== navigationGeneration.current) return;
    
    // Clear the sending flag so message loading works correctly
    isSendingMessageRef.current = false;
    
    // Clear current messages immediately and show loading state
    setIsSwitchingConversation(true);
    setMessages([]);
    
    // Invalidate the messages cache to force a fresh fetch
    // This ensures we get any responses that completed while user was away
    queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
    
    setActiveConversationId(conversationId);
    if (activeStorageKey) browserStorage.set(activeStorageKey, conversationId);
    const selectedConversation = conversations.find((item) => item.id === conversationId);
    const selectedTopic = getTopic(selectedConversation?.learning_topic_id || '');
    navigate(appRoutes.conversation(conversationId, {
      topicId: selectedTopic?.id,
      returnTo: selectedTopic?.id === linkedTopic?.id ? topicReturnPath : undefined,
    }));
    
    // Always close sidebar for cleaner UX
    if (sidebarModalOpen) setSidebarOpen(false);
  };

  const handleDeleteConversation = async (conversationId: string) => {
    const navigation = navigationGeneration.current;
    try {
      await deleteConversationMutation.mutateAsync(conversationId);
      if (user?.id) forgetConversationIntent(user.id, conversationId);
      // Its link went with it.
      setSharing(current => current?.id === conversationId ? null : current);
      if (!mountedRef.current || navigation !== navigationGeneration.current) return;
      if (conversationId === scopeConversation.current) {
        setMessages([]);
        setActiveConversationId(null);
        if (activeStorageKey) browserStorage.remove(activeStorageKey);
        navigate(appRoutes.chat({
          topicId: linkedTopic?.id,
          returnTo: topicReturnPath,
        }), { replace: true });
      }
    } catch (err) {
      console.error('Failed to delete conversation:', err);
      throw err;
    }
  };

  const handleShareConversation = (conversationId: string) => {
    if (sidebarModalOpen) setSidebarOpen(false);
    setSharing(current => current?.id === conversationId ? current : { id: conversationId });
  };

  /** The same chat's window was opened again since: it shows how sharing stands now, so an older answer stays quiet. */
  const reopened = (asked: { id: string }) => sharingNow.current !== asked && sharingNow.current?.id === asked.id;

  const showNotice = (message: string, description: string, failed = false) => {
    setToastData({ message, description, failed });
    setShowToast(true);
  };

  const handleRenameConversation = async (conversationId: string, title: string) => {
    try {
      await updateConversationTitleMutation.mutateAsync({ conversationId, title });
    } catch (err) {
      console.error('Failed to rename conversation:', err);
      throw err;
    }
  };

  // Edit & Regenerate: Edit a user message and regenerate the response
  const handleEditMessage = async (messageIndex: number, newContent: string, skipUnavailableAttachments = false): Promise<boolean> => {
    const editedMessage = messages[messageIndex];
    if (!editedMessage || editedMessage.role !== 'user' || !activeConversationId
      || activeConversationId !== scopeConversation.current || isSendingMessageRef.current) return false;
    const conversationId = activeConversationId;
    const generation = ++sendGeneration.current;
    const attempt: SendAttempt = {
      logicalSendId: `tutor_${crypto.randomUUID()}`, message: newContent, conversationId, mode, intent: chatIntent,
      topicId: linkedTopic?.id, skillLevel: preferences.skill_level,
    };
    pendingAttemptRef.current = attempt;
    isSendingMessageRef.current = true;
    setPreparingSend(true);
    const controller = new AbortController();
    editAbort.current = controller;
    const current = () => mountedRef.current && generation === sendGeneration.current
      && scopeConversation.current === conversationId && !controller.signal.aborted;
    try {
      // Resolve a persisted row before editing an optimistic message. Never derive
      // a destructive boundary from the phone's clock or timezone.
      const history = await editOwner.request<{ messages: ConversationMessage[] }>(
        `${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/api/conversations/${conversationId}/messages`,
        { signal: controller.signal },
      );
      if (!current()) return false;
      const ordinal = messages.slice(0, messageIndex + 1).filter(item => item.role === 'user').length - 1;
      const original = history.messages.filter(item => item.role === 'user')[ordinal];
      if (!original || original.content !== editedMessage.content
        || (editedMessage.id && /^\d+$/.test(editedMessage.id) && String(original.id) !== editedMessage.id)) {
        throw new Error('This conversation changed. Reopen it before editing.');
      }
      if (original.edit_protocol !== 'atomic-v1' || !original.edit_revision) {
        throw new Error('Editing is temporarily unavailable. Your original conversation is unchanged.');
      }
      // Reopen only attachments belonging to this owned persisted exchange.
      // Read through the authenticated API instead of a signed storage URL.
      const storedFiles = original.file_urls?.length ? original.file_urls
        : original.image_url ? [{ url: original.image_url, filename: 'attachment', content_type: undefined }] : [];
      const displayedFiles = editedMessage.file_urls?.length ? editedMessage.file_urls
        : editedMessage.imageUrl ? [{ url: editedMessage.imageUrl, filename: 'attachment', content_type: undefined }] : [];
      const matchingRecovery = unavailableAttachments?.conversationId === conversationId
        && unavailableAttachments.messageIndex === messageIndex && unavailableAttachments.persistedId === original.id;
      const skipAll = skipUnavailableAttachments && matchingRecovery && unavailableAttachments.skipAll;
      // Background persistence can finish after the reply. Never silently drop
      // a live attachment just because its stored reference has not arrived yet.
      if (displayedFiles.length > storedFiles.length && !skipAll) {
        setUnavailableAttachments({ conversationId, messageIndex, persistedId: original.id,
          renderKey: editedMessage.renderKey, originalContent: editedMessage.content,
          files: displayedFiles.map((file, index) => ({ index, name: file.filename })), skipAll: true });
        return false;
      }
      const originals = skipAll ? [] : storedFiles;
      const confirmedSkips = skipUnavailableAttachments && unavailableAttachments?.conversationId === conversationId
        && unavailableAttachments.messageIndex === messageIndex && unavailableAttachments.persistedId === original.id
        ? unavailableAttachments.files : [];
      const reopened = await Promise.all(originals.map(async (file, index) => {
        if (confirmedSkips.some(skipped => skipped.index === index && skipped.name === file.filename)) return { skipped: true };
        try {
          const blob = await editOwner.request<Blob>(
            `${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/api/conversations/${conversationId}/messages/${original.id}/files/${index}`,
            { signal: controller.signal }, response => response.blob(),
          );
          if (blob.size > 20 * 1024 * 1024) return { unavailable: { index, name: file.filename } };
          return { file: new File([blob], file.filename, { type: file.content_type || blob.type }) };
        } catch (error) {
          const status = error && typeof error === 'object' && 'status' in error ? Number(error.status) : undefined;
          if (status === 404 || status === 413 || status === 502) return { unavailable: { index, name: file.filename } };
          throw error;
        }
      }));
      if (!current()) return false;
      const missing = reopened.flatMap(item => item.unavailable ? [item.unavailable] : []);
      if (missing.length) {
        setUnavailableAttachments({ conversationId, messageIndex, persistedId: original.id,
          renderKey: editedMessage.renderKey, originalContent: editedMessage.content, files: missing });
        return false;
      }
      setUnavailableAttachments(null);
      const files = reopened.flatMap(item => item.file ? [item.file] : []);
      if (files.reduce((size, file) => size + file.size, 0) > 50 * 1024 * 1024) throw new Error('These attachments are too large to resend.');
      if (!current()) return false;
      if (!await tryUse('chat')) {
        if (current()) setShowUpgradePrompt(true);
        return false;
      }
      if (!current()) return false;
      attempt.files = files.length ? files : undefined;
      attempt.edit = { messageId: original.id, revision: original.edit_revision, messageIndex, originalMessages: messages, scrollTop: messagesContainerRef.current?.scrollTop || 0 };
      isSendingMessageRef.current = false;
      // The server replaces the suffix only when the complete new exchange persists.
      // Keep the original render identity and a private recovery snapshot until then.
      return await handleSend(newContent, attempt.files, linkedTopic?.id, attempt, true);
    } catch (error) {
      if (current()) console.error('Could not update message:', error);
      return false;
    } finally {
      if (current()) {
        isSendingMessageRef.current = false;
        pendingAttemptRef.current = null;
        setPreparingSend(false);
      }
      if (editAbort.current === controller) editAbort.current = null;
    }
  };

  // Stable prop identity lets memoized history messages skip streaming renders.
  const editMessageRef = useRef(handleEditMessage);
  useEffect(() => { editMessageRef.current = handleEditMessage; });
  const editMessage = useCallback((newContent: string, index?: number, skipUnavailableAttachments?: boolean) => {
    return index !== undefined ? editMessageRef.current(index, newContent, skipUnavailableAttachments) : Promise.resolve(false);
  }, []);

  const handleExportChat = (format: 'txt' | 'json') => {
    if (messages.length === 0) return;

    const exportData = {
      exportedAt: new Date().toISOString(),
      sessionId: browserStorage.get('chamorro_session_id'),
      messageCount: messages.length,
      mode: mode,
      messages: messages.map(msg => ({
        role: msg.role,
        content: msg.content,
        timestamp: msg.timestamp ? new Date(msg.timestamp).toISOString() : null,
        sources: msg.sources,
        used_rag: msg.used_rag,
        used_web_search: msg.used_web_search,
        response_time: msg.response_time,
      })),
    };

    if (format === 'txt') {
      // Create text format
      const textContent = `Chamorro Language Tutor - Chat Export
Exported: ${new Date().toLocaleString()}
Session: ${browserStorage.get('chamorro_session_id')}
Total Messages: ${messages.length}
Mode: ${mode}

${'='.repeat(60)}

${messages.map((msg) => {
  const time = msg.timestamp ? new Date(msg.timestamp).toLocaleString() : 'Unknown';
  const role = msg.role === 'user' ? 'You' : 'Assistant';
  let content = `[${time}] ${role}:\n${msg.content}\n`;
  
  if (msg.sources && msg.sources.length > 0) {
    content += `\nSources: ${msg.sources.map(s => `${s.name}${typeof s.page === 'number' ? ` (p. ${s.page})` : ''}${s.url ? ` — ${s.url}` : ''}`).join(', ')}\n`;
  }
  
  if (msg.response_time) {
    content += `Response time: ${msg.response_time.toFixed(2)}s\n`;
  }
  
  return content;
}).join('\n' + '-'.repeat(60) + '\n\n')}

${'='.repeat(60)}
End of Export
`;

      const blob = new Blob([textContent], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `chamorro-chat-${Date.now()}.txt`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } else {
      // JSON format
      const jsonBlob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
      const jsonUrl = URL.createObjectURL(jsonBlob);
      const jsonA = document.createElement('a');
      jsonA.href = jsonUrl;
      jsonA.download = `chamorro-chat-${Date.now()}.json`;
      document.body.appendChild(jsonA);
      jsonA.click();
      document.body.removeChild(jsonA);
      URL.revokeObjectURL(jsonUrl);
    }

    setShowExportModal(false);
  };

  const handleStop = () => {
    if (resumedReply.pending) { void resumedReply.stop(); return; }
    const recovery = recoveryRef.current;
    if (recovery) {
      if (recovery.settled || recovery.cancelled) return;
      const cancellation = cancelPendingReply(recovery.pendingId).catch(() => false);
      recovery.cancelled = cancellation;
      void cancellation.then(confirmed => {
        if (recoveryRef.current !== recovery || recovery.settled || recovery.cancelled !== cancellation) return;
        if (!confirmed) { recovery.cancelled = undefined; return; }
        recovery.stopRequested = true;
        setMessages(prev => prev.map(msg => msg.recovery ? { ...msg, recovery: 'stopping' as const } : msg));
      });
      return;
    }
    void cancelMessage();
  };

  const dismissFailure = () => {
    setError(null);
    setFailedAttempt(null);
  };

  const handleCopyUnsent = async () => {
    if (!failedAttempt) return;
    // What is in the field now, if it was changed since.
    const typed = failedAttempt.edit ? '' : readTutorDraft(composerScope).text;
    try {
      await navigator.clipboard.writeText(typed.trim() ? typed : failedAttempt.message);
      setCopiedMessage('yes');
    } catch (copyError) {
      console.error('Failed to copy the message:', copyError);
      setCopiedMessage('no');
    }
  };

  const handleSignInAgain = async () => {
    const here = window.location.href;
    try {
      // Clerk won't open its window while it still holds the old sign-in.
      if (clerk.session) await clerk.signOut(() => undefined);
      clerk.openSignIn({ forceRedirectUrl: here, signUpForceRedirectUrl: here });
    } catch (signInError) {
      console.error('Failed to start signing in again:', signInError);
      setError(describeSendFailure(signInError));
    }
  };

  const handleRetry = () => {
    if (failedAttempt && failedAttempt.conversationId === activeConversationId) {
      void handleSend(failedAttempt.message, failedAttempt.files, failedAttempt.topicId, failedAttempt);
    }
  };

  const draftScopeRef = useRef<string | undefined>(undefined);
  const composerScope = isSendingMessageRef.current ? draftScopeRef.current
    : user?.id ? tutorDraftKey(user.id, activeConversationId) : GUEST_DRAFT_SCOPE;
  draftScopeRef.current = composerScope;

  const conversationTitle = resolvedConversationRecord?.title
    || conversations.find(item => item.id === activeConversationId)?.title
    || 'New conversation';
  const compactKeyboard = viewport.keyboardOpen && viewport.height < 260;
  const inlineComposer = viewport.keyboardOpen && viewport.height < 160;
  // Reserve the visible header, navigation, toolbar and safe-area padding before expanding a draft.
  const composerBodyRoom = viewport.height - (compactKeyboard ? 0 : viewport.keyboardOpen ? 72 : 142) - (inlineComposer ? 28 : 100);
  // The menu measures itself; the keyboard takes its place.
  const menuRoom = viewport.keyboardOpen ? '0px' : '(var(--top-menu) + var(--tab-bar))';
  const composerBodyHeight = lowView
    ? `max(40px, calc(${composerBodyRoom}px - ${menuRoom} - ${compactKeyboard ? '0px' : 'max(0px, calc(env(safe-area-inset-top, 0px) - 16px))'} - ${inlineComposer ? '0px' : 'max(0px, calc(env(safe-area-inset-bottom, 0px) - 16px))'}))`
    : undefined;
  const viewportStyle: CSSProperties & { '--chat-viewport-height': string; '--chat-viewport-top': string } = {
    '--chat-viewport-height': `${viewport.height}px`,
    '--chat-viewport-top': `${viewport.top}px`,
    ...(viewport.isMobile || viewport.keyboardOpen || lowView ? {
    top: viewport.keyboardOpen ? viewport.top : `calc(${viewport.top}px + var(--top-menu))`,
    height: viewport.keyboardOpen ? viewport.height : `calc(${viewport.height}px - ${menuRoom})`,
    } : {}),
  };

  const headerTitle = activeConversationId ? conversationTitle : linkedTopic?.title || 'Tutor';
  const showTaskTabs = !viewport.keyboardOpen && !routeConversationId && !activeConversationId && !resumedReply.pending;

  const welcome = (
    <WelcomeMessage onSelect={handleStarterSelect} onPrompt={prompt => isSignedIn ? void handleSend(prompt) : prefillComposer(prompt)} disabled={loading || preparingSend} intent={chatIntent} onStartPractice={() => {
      const practicePrompt = linkedTopic ? `Help me practice ${linkedTopic.title}` : 'Help me practice introducing myself';
      if (isSignedIn) void handleSend(practicePrompt, undefined, linkedTopic?.id || 'greetings');
      else prefillComposer(practicePrompt);
    }} />
  );

  const accountLine = (
    <p className="mx-auto flex max-w-3xl flex-wrap items-center justify-center gap-x-2 pt-1 text-center bigtext:justify-start bigtext:text-left text-base text-muted">
      <span>You need a free account to send a message.</span>
      <span className="-mx-2 flex flex-wrap justify-center bigtext:mx-[-14px] bigtext:justify-start">
        <button type="button" onClick={handleSignUpClick} className="inline-flex min-h-11 items-center bigtext:text-left rounded-lg px-2 font-semibold text-coral-700 underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-500">Create a free account</button>
        <button type="button" onClick={handleSignInClick} className="inline-flex min-h-11 items-center rounded-lg px-2 font-semibold text-coral-700 underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-coral-500">Sign in</button>
      </span>
    </p>
  );

  return (
    <main id="main-content" style={viewportStyle}
      className={`flex min-h-0 overflow-hidden bg-surface text-ink ${viewport.isMobile || viewport.keyboardOpen || lowView ? 'fixed left-0 right-0 z-40' : 'relative h-[calc(100dvh-var(--top-menu))] lowdesk:min-h-[16rem]'}`}>
      {/* Sidebar - Only show if signed in */}
      {isSignedIn && (
        <ConversationSidebar
          conversations={conversations}
          activeConversationId={activeConversationId}
          onSelectConversation={handleSelectConversation}
          onNewConversation={handleNewConversation}
          onDeleteConversation={handleDeleteConversation}
          onRenameConversation={handleRenameConversation}
          onShareConversation={handleShareConversation}
          isOpen={sidebarOpen}
          onToggle={() => setSidebarOpen(!sidebarOpen)}
          isLoading={conversationsLoading}
          onModalChange={setSidebarModalOpen}
        />
      )}

      {/* Main chat area */}
      <div {...(sidebarModalOpen ? { inert: '' } : {})} className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {/* Header stays in the chat column's layout so messages can never slide underneath it. */}
        <header
          data-testid="chat-header"
          data-area="tutor"
          hidden={compactKeyboard}
          className={`${compactKeyboard ? 'hidden' : ''} page-bar relative z-40 flex-shrink-0 pt-[env(safe-area-inset-top)]`}
        >
          <div className="mx-auto flex min-h-[3.75rem] w-full max-w-[50rem] items-center gap-2 px-4 py-2 short:!min-h-[52px] short:!py-[4px] short:!flex-nowrap upto-[359px]:flex-wrap upto-[359px]:gap-y-0.5 bigtext:min-h-0 bigtext:flex-wrap bigtext:gap-y-[2px] bigtext:py-[8px]">
            <div className="flex min-w-0 flex-1 basis-0 items-center gap-2 upto-[359px]:contents bigtext:contents">
              {linkedTopic && <Link replace to={topicReturnPath} aria-label={`Back to ${linkedTopic.title}`} title={`Back to ${linkedTopic.title}`} className="flex h-11 w-11 bigtext:h-[52px] bigtext:w-[52px] shrink-0 items-center justify-center rounded-full bg-surface text-ink short:!h-[44px] short:!w-[44px]"><ArrowLeft className="h-5 w-5" aria-hidden="true" /></Link>}
              {isSignedIn && <button type="button" onClick={() => setSidebarOpen(!sidebarOpen)} aria-expanded={sidebarOpen}
                aria-label={sidebarOpen ? 'Close sidebar' : 'Open sidebar'} title="View conversations"
                className="flex h-11 min-w-11 bigtext:h-[52px] bigtext:min-w-[52px] shrink-0 items-center justify-center gap-2 rounded-full bg-surface px-3 text-ink short:!h-[44px] short:!min-w-[44px] sm:px-4">
                <Menu className="h-5 w-5" aria-hidden="true" /><span className="hidden text-base font-semibold sm:inline">Chats</span>
              </button>}
              <h1 className={`min-w-0 flex-1 break-words px-1 font-bold leading-tight line-clamp-2 sm:text-xl short:!text-[min(1.25rem,3vw)] ${headerTitle.length > 14 ? 'text-base' : 'text-lg'} ${activeConversationId || linkedTopic ? 'upto-[359px]:order-last upto-[359px]:basis-full bigtext:order-last bigtext:basis-full short:!order-none short:!basis-0' : 'bigtext:sr-only'}`} title={headerTitle}>
                {headerTitle}
              </h1>
            </div>
            <div className="flex shrink-0 items-center justify-end gap-1.5 upto-[359px]:ml-auto bigtext:ml-auto bigtext:gap-[4px]">
              {isSignedIn && activeConversationId && <button type="button" onClick={() => void handleNewConversation()} aria-label="New chat" title="New chat"
                className="flex h-11 w-11 bigtext:h-[52px] bigtext:w-[52px] shrink-0 items-center justify-center rounded-full bg-surface text-ink short:!h-[44px] short:!w-[44px]">
                <Plus className="h-5 w-5" aria-hidden="true" />
              </button>}
              {/* A menu at the top carries the account control. */}
              <div className="bar-controls shrink-0 topmenu:hidden"><AuthButton /></div>
              <button type="button" onClick={() => setShowOptions(true)} aria-label="Tutor options" aria-haspopup="dialog" aria-expanded={showOptions}
                className="flex h-11 w-11 bigtext:h-[52px] bigtext:w-[52px] shrink-0 items-center justify-center rounded-full bg-surface text-ink short:!h-[44px] short:!w-[44px]">
                <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
          </div>
      </header>

      {/* The header gutter lives outside the scroller so Safari cannot consume it. */}
      <div
        data-testid="chat-messages-viewport"
        className={`${viewport.keyboardOpen && viewport.height < 160 ? 'hidden' : ''} min-h-0 flex-1 pt-3 sm:pt-4 short:!pt-[4px]`}
      >
        <div
          ref={messagesContainerRef}
          data-testid="chat-messages"
          tabIndex={0}
          aria-label="Conversation messages"
          className="h-full min-h-0 overflow-y-auto overscroll-y-contain overflow-x-hidden px-4 pb-3 sm:pb-5 short:!pb-[4px] custom-scrollbar"
        >
          <div className="mx-auto w-full max-w-3xl">
          {/* Loading skeleton while initializing */}
          {savedConversationRequiresSignIn ? (
            <PageNotice title="Sign in to open this saved chat" action={<Button size="large" onClick={handleSignInClick}>Sign in</Button>}>
              <p>Saved conversations are private to their owner.</p>
            </PageNotice>
          ) : conversationUnavailable ? (
            <PageNotice title="Conversation unavailable" action={(
              <>
                <Button size="large" onClick={() => void Promise.all([refetchConversation(), refetchMessages()])}><RefreshCw className="h-5 w-5" aria-hidden="true" />Try again</Button>
                <Link to={appRoutes.chat()} className="action-button action-secondary min-h-12">Start a new chat</Link>
              </>
            )}>
              <p>It may have been deleted, or it may belong to another account.</p>
            </PageNotice>
          ) : conversationsLoading || (!!routeConversationId && conversationLoading) ? (
            <PageLoading label="Loading your conversations…" />
          ) : isSwitchingConversation ? (
            <PageLoading label="Loading conversation…" />
          ) : messages.length === 0 && !loading && !resumedReply.pending ? (
            <div className="pb-4">
              {/* A new chat shows all three tasks, and the chosen one opens with its questions. Once chatting, the composer's task menu takes over. */}
              {showTaskTabs
                ? <ModeSelector intent={chatIntent} onIntentChange={handleStarterSelect} disabled={loading || preparingSend}>{welcome}</ModeSelector>
                : welcome}
              {/* With large text, or on a phone held sideways, there is no room for this at the field. */}
              {!isSignedIn && crowded && <div className="mt-3">{accountLine}</div>}
              <p className="mt-3 hidden text-base text-muted bigtext:block">HåfaGPT can make mistakes. Check important info.</p>
            </div>
          ) : (
            <>
              {messages.map((message, index) => {
                // Determine if this user message can be edited
                // Can edit if: it's a user message, not currently streaming, and not a cancelled message
                const isUserMessage = message.role === 'user';
                const isNotStreaming = !loading && !isCurrentlyStreaming && !replyPending;
                const canEditMessage = isUserMessage && isNotStreaming && !message.cancelled;

                return (
                  <Message 
                    // A conversation log row can produce both the user and assistant
                    // message, so its database id is only unique together with role.
                    key={message.renderKey || (message.id ? `${message.id}-${message.role}` : index)}
                    // Messages added during this visit carry a local render key; loaded history does not.
                    animateIn={Boolean(message.renderKey)}
                    role={message.role}
                    content={message.content}
                    imageUrl={message.imageUrl}
                    file_urls={message.file_urls}
                    sources={message.sources}
                    used_rag={message.used_rag}
                    used_web_search={message.used_web_search}
                    response_time={message.response_time}
                    timestamp={message.timestamp}
                    systemType={message.systemType}
                    mode={message.mode}
                    onImageClick={setSelectedImage}
                    messageId={message.id}
                    conversationId={activeConversationId || undefined}
                    cancelled={message.cancelled}
                    isStreaming={message.isStreaming}
                    statusText={message.statusText}
                    recovery={message.recovery}
                    canEdit={canEditMessage}
                    onEdit={editMessage}
                    unavailableAttachments={unavailableAttachments?.messageIndex === index
                      && (message.id === String(unavailableAttachments.persistedId)
                        || Boolean(unavailableAttachments.renderKey) && message.renderKey === unavailableAttachments.renderKey && message.content === unavailableAttachments.originalContent)
                      ? unavailableAttachments.files.map(file => file.name) : undefined}
                    acceptedEdit={completedEdit?.renderKey === (message.renderKey || (message.id ? `${message.id}-${message.role}` : String(index))) ? completedEdit : undefined}
                    messageIndex={index}
                  />
                );
              })}
              {/* Only show loading indicator when not streaming (fallback for non-streaming requests) */}
              {loading && !isCurrentlyStreaming && <LoadingIndicator />}

            </>
          )}

          </div>
        </div>
      </div>

      {/* The composer owns its actual height; the scroller uses the remaining space. */}
      <div data-testid="chat-composer" className="relative z-20 shrink-0 border-t border-cream-300 bg-surface dark:border-brown-700">
        {resumedReply.notice && <div role="status" className="mx-auto flex max-w-4xl items-center gap-3 px-4 pt-3 text-base">
          <p className="min-w-0 flex-1">{resumedReply.notice}</p>
          {resumedReply.canRetry && <button type="button" onClick={resumedReply.retry} className="min-h-11 shrink-0 rounded-xl px-3 font-semibold text-coral-700">Check again</button>}
          {resumedReply.canRetry && <button type="button" onClick={() => void handleNewConversation()} className="min-h-11 shrink-0 rounded-xl px-3 font-semibold text-coral-700">Start over</button>}
        </div>}
        {!isSignedIn && !viewport.keyboardOpen && !crowded && <div className="px-4">{accountLine}</div>}
        <MessageInput
          key={composerScope}
          draftScope={composerScope}
          onSend={handleSend}
          compact={lowView || lowComputer}
          inline={inlineComposer}
          bodyMaxHeight={composerBodyHeight}
          sendError={failedAttempt?.reservationPending ? (
            <div role="status" className="mb-2 flex items-center gap-3 rounded-2xl bg-surface-subtle px-3 py-2 text-base">
              <p className="min-w-0 flex-1">Your earlier send is still being checked. Your draft is still here.</p>
              <button type="button" onClick={handleRetry} disabled={preparingSend || loading || replyPending} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl bg-action px-3 text-base font-semibold text-white hover:bg-action-hover disabled:opacity-50">
                <RefreshCw className="h-4 w-4" aria-hidden="true" />Check again
              </button>
            </div>
          ) : error && failedAttempt ? (
          <div role="alert" className={`mb-2 flex items-start gap-x-3 gap-y-1 overflow-y-auto ${viewport.keyboardOpen ? 'max-h-24' : 'max-h-[168px] flex-wrap bigtext:max-h-[132px] bigtext:!py-[8px] sm:flex-nowrap sm:items-center'} rounded-2xl bg-red-50 px-3 py-2 text-base text-red-900 dark:bg-red-950/40 dark:text-red-200`}>
            <div className={`min-w-0 flex-1 ${viewport.keyboardOpen ? '' : 'basis-full bigtext:contents sm:basis-0'}`}>
              <p className="font-semibold bigtext:basis-full bigtext:text-[min(1rem,7.5vw)] bigtext:leading-tight">{failureTitle}</p>
              <p className={`truncate ${failedAttempt.signInExpired ? 'bigtext:hidden' : 'bigtext:order-last bigtext:basis-full'}`} title={failedAttempt.message}>{failedAttempt.message}{failedAttempt.files?.length ? ` · ${failedAttempt.files.length} file${failedAttempt.files.length === 1 ? '' : 's'}` : ''}</p>
              {/* With large text the buttons come before the message they send and the reason. "Sign in" says what to do by itself. */}
              <p className={failedAttempt.signInExpired && copiedMessage !== 'no' ? 'bigtext:hidden' : 'bigtext:order-last bigtext:basis-full'}>{failedAttempt.signInExpired && copiedMessage === 'no' ? 'We couldn’t copy it. Select your message and copy it, then sign in again.' : error}</p>
            </div>
            {failedAttempt.signInExpired
              ? <>
                <button type="button" onClick={() => void handleCopyUnsent()} className="inline-flex min-h-11 flex-1 items-center justify-center whitespace-nowrap rounded-xl border border-danger px-3 font-semibold hover:bg-red-100 dark:hover:bg-red-900/40 sm:min-w-[9rem] sm:flex-none bigtext:min-h-[52px] bigtext:text-[min(1rem,8vw)]">{copiedMessage === 'yes' ? 'Copied' : <span>Copy<span className="bigtext:sr-only"> message</span></span>}</button>
                <button type="button" onClick={() => void handleSignInAgain()} className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-danger sm:flex-none px-3 font-semibold text-white hover:bg-danger-hover bigtext:min-h-[52px] bigtext:whitespace-nowrap bigtext:text-[min(1rem,8vw)]">Sign in</button>
              </>
              : <button type="button" onClick={handleRetry} disabled={preparingSend || loading || replyPending} className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-danger sm:flex-none px-3 font-semibold text-white hover:bg-danger-hover disabled:opacity-50 bigtext:whitespace-nowrap bigtext:text-[min(1rem,8vw)]">
                <RefreshCw className="h-4 w-4 bigtext:hidden" aria-hidden="true" />{failedAttempt.edit ? 'Retry' : 'Send again'}
              </button>}
            <button type="button" onClick={dismissFailure} aria-label="Dismiss" className={`${failedAttempt.signInExpired ? 'bigtext:hidden' : ''} -mr-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-red-800 hover:bg-red-100 dark:text-red-200 dark:hover:bg-red-900/40`}>
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
          ) : editNotice && editNotice.conversationId === activeConversationId ? (
            <div role="status" className="mb-2 flex items-center gap-3 rounded-2xl bg-surface-subtle px-3 py-2 text-base">
              <p className="min-w-0 flex-1">{editNotice.text}</p>
              <button type="button" onClick={() => setEditNotice(null)} aria-label="Dismiss" className="-mr-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg hover:bg-cream-200 dark:hover:bg-brown-700">
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : error && unsavedReply ? <div role="alert" className="mb-2 rounded-2xl bg-amber-100 px-3 py-2 text-base text-amber-950 dark:bg-amber-950 dark:text-amber-100">{error}</div> : undefined}
          completedSend={completedSend}
          disabled={loading || replyPending || preparingSend || failedAttempt?.reservationPending || savedConversationRequiresSignIn || conversationUnavailable}
          inputRef={messageInputRef}
          placeholder={intentPlaceholder}
          shortPlaceholder={getShortChatIntentPlaceholder(chatIntent)}
          prefill={composerPrefill}
          requireAccount={!isSignedIn ? handleSignInClick : undefined}
          taskControl={activeConversationId || routeConversationId || messages.length > 0
            ? <TaskMenu intent={chatIntent} onIntentChange={handleStarterSelect} disabled={loading || preparingSend || replyPending} brief={canScrollDown} />
            : undefined}
          scrollControl={canScrollDown && (
            // In the composer's own row, so it never covers a message or its buttons.
            <button type="button" onClick={handleScrollDown} aria-label="Scroll to bottom" title="Scroll to bottom"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-brown-300 text-ink touch-manipulation short:!h-[44px] short:!w-[44px] bigtext:h-[52px] bigtext:w-[min(52px,13.75vw)] dark:border-brown-500 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-cream-200 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:bg-brown-700">
              <ArrowDown className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
          showDisclaimer={messages.length === 0}
          onDisabledClick={!isSignedIn ? handleSignInClick : undefined}
          loading={loading || recoveringReply || resumedReply.pending}
          onCancel={handleStop}
        />
      </div>

      <ResponsiveSheet open={showOptions} onClose={() => setShowOptions(false)} title="Tutor options" titleId="tutor-options-title"
        closeLabel="Close tutor options" viewport={viewport}>
        <label className="block text-base font-semibold" htmlFor="tutor-answer-language">Answer language</label>
        <span className="relative mt-2 block">
        <select id="tutor-answer-language" value={mode} disabled={loading || preparingSend}
          onChange={event => setMode(event.target.value as SendAttempt['mode'])}
          className="field pr-11">
          <option value="english">English</option><option value="learn">Both languages</option><option value="chamorro">Chamorro</option>
        </select>
        <ChevronDown className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" aria-hidden="true" />
        </span>
        <p className="mb-3 mt-2 text-base leading-snug text-muted">For replies in this chat. You can type in either language.</p>
        <div className="-mx-3 grid text-base font-semibold bigtext:mx-0">
          <button type="button" onClick={toggleTheme} className="flex min-h-12 items-center gap-3 rounded-xl px-3 text-left [@media(hover:hover)_and_(pointer:fine)]:hover:bg-cream-200 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:bg-brown-700">
            {theme === 'light' ? <Moon className="h-5 w-5 text-coral-700" aria-hidden="true" /> : <Sun className="h-5 w-5 text-coral-700" aria-hidden="true" />}Use {theme === 'light' ? 'dark' : 'light'} theme
          </button>
          {isSignedIn && <button type="button" onClick={() => { setShowOptions(false); void handleNewConversation(); }}
            className="flex min-h-12 items-center gap-3 rounded-xl px-3 text-left [@media(hover:hover)_and_(pointer:fine)]:hover:bg-cream-200 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:bg-brown-700"><Plus className="h-5 w-5 text-coral-700" aria-hidden="true" />New chat</button>}
          <button type="button" disabled={!isSignedIn || !activeConversationId || messages.length === 0}
            onClick={() => { setShowOptions(false); if (activeConversationId) void handleShareConversation(activeConversationId); }}
            className="flex min-h-12 items-center gap-3 rounded-xl px-3 text-left disabled:opacity-40 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-cream-200 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:bg-brown-700"><Share2 className="h-5 w-5 text-coral-700" aria-hidden="true" />Share conversation</button>
          <button type="button" disabled={messages.length === 0} onClick={() => { setShowOptions(false); setShowExportModal(true); }}
            className="flex min-h-12 items-center gap-3 rounded-xl px-3 text-left disabled:opacity-40 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-cream-200 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:bg-brown-700"><Download className="h-5 w-5 text-coral-700" aria-hidden="true" />Export chat</button>
          {isSignedIn && <Link to="/settings" onClick={() => setShowOptions(false)} className="flex min-h-12 items-center gap-3 rounded-xl px-3 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-cream-200 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:bg-brown-700"><Settings className="h-5 w-5 text-coral-700" aria-hidden="true" />Settings</Link>}
          <Link to="/" onClick={() => setShowOptions(false)} className="flex min-h-12 items-center gap-3 rounded-xl px-3 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-cream-200 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:bg-brown-700"><ArrowLeft className="h-5 w-5 text-coral-700" aria-hidden="true" />Back to My day</Link>
        </div>
      </ResponsiveSheet>

      {/* Export Modal */}
      {showExportModal && (
        <div className="fixed left-0 right-0 bg-black/50 flex items-center justify-center p-4 z-50" style={{ top: viewport.top, height: viewport.height }} role="presentation">
          <div
            ref={exportDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="export-chat-title"
            tabIndex={-1}
            style={{ maxHeight: Math.max(0, viewport.height - 32) }}
            className="w-full max-w-sm overflow-y-auto overscroll-y-contain rounded-3xl bg-surface p-6 text-ink shadow-xl"
          >
            <h2 id="export-chat-title" className="text-[min(1.5rem,8vw)] font-bold leading-tight tracking-tight">Export chat history</h2>
            <p className="mt-1 text-base text-muted">Choose your preferred format to download your conversation.</p>
            <ul className="my-4">
              {([['txt', FileText, 'Text file (.txt)', 'Readable format'], ['json', Braces, 'JSON file (.json)', 'Structured data']] as const).map(([format, Icon, name, detail]) => (
                <li key={format} className="border-b border-cream-300 last:border-b-0 dark:border-brown-700">
                  <button type="button" onClick={() => handleExportChat(format)} className="flex min-h-[4.5rem] w-full items-center gap-3 rounded-xl py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-role">
                    <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-coral-100 text-coral-700 bigtext:hidden"><Icon className="h-6 w-6" aria-hidden="true" /></span>
                    <span className="min-w-0 flex-1 break-words"><span className="block text-lg font-bold leading-snug">{name}</span> <span className="block text-base leading-snug text-muted">{detail}</span></span>
                    <Download className="h-5 w-5 flex-none text-coral-700" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
            <Button ref={exportCancelRef} variant="secondary" size="large" onClick={() => setShowExportModal(false)} className="w-full">Cancel</Button>
          </div>
        </div>
      )}

      {sharing && (
        <ShareWindow
          key={sharing.id}
          conversationId={sharing.id}
          viewport={viewport}
          onClose={() => setSharing(null)}
          onStopped={() => {
            setSharing(current => current === sharing ? null : current);
            if (!reopened(sharing)) showNotice('Stopped sharing', 'The link no longer works.');
          }}
          onStopFailed={() => !reopened(sharing) && showNotice('This chat may still be shared', 'We couldn’t confirm that sharing stopped. Open Share and try again.', true)}
        />
      )}

    </div>

      {/* Toast Notification */}
      {showToast && toastData && (
        <Toast
          message={toastData.message}
          description={toastData.description}
          failed={toastData.failed}
          onClose={() => setShowToast(false)}
        />
      )}

      {/* Image Modal */}
      {selectedImage && (
        <ImageModal
          imageUrl={selectedImage}
          onClose={() => setSelectedImage(null)}
        />
      )}

      {/* Upgrade Prompt Modal */}
      {showUpgradePrompt && (
        <UpgradePrompt
          feature="chat"
          onClose={() => setShowUpgradePrompt(false)}
          usageLimit={getLimit('chat')}
        />
      )}
    </main>
  );
}
