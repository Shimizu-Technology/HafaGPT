import { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, Plus, Trash2, Pencil, BarChart3, SunMedium, X, Share2, MoreHorizontal } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { Button } from './Button';
import { Conversation } from '../hooks/useConversationsQuery';
import { useSubscription } from '../hooks/useSubscription';
import { useModalAccessibility } from '../hooks/useModalAccessibility';

interface ConversationSidebarProps {
  conversations: Conversation[];
  activeConversationId: string | null;
  onSelectConversation: (id: string) => void;
  onNewConversation: () => void;
  onDeleteConversation: (id: string) => Promise<void> | void;
  onRenameConversation: (id: string, title: string) => Promise<void>;
  onShareConversation?: (id: string) => void;
  isOpen: boolean;
  onToggle: () => void;
  isLoading?: boolean;
  onModalChange?: (open: boolean) => void;
}

export function ConversationSidebar({ conversations, activeConversationId, onSelectConversation,
  onNewConversation, onDeleteConversation, onRenameConversation, onShareConversation,
  isOpen, onToggle, isLoading = false, onModalChange }: ConversationSidebarProps) {
  const { isChristmasTheme, isNewYearTheme } = useSubscription();
  const [isDesktop, setIsDesktop] = useState(() => window.matchMedia?.('(min-width: 64rem)').matches ?? false);
  const [search, setSearch] = useState('');
  const visibleConversations = conversations.filter(item => item.title.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const deletingRef = useRef(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const savingRef = useRef(false);
  const renameGeneration = useRef(0);
  const [actionsId, setActionsId] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const closeSidebarRef = useRef<HTMLButtonElement>(null);
  const deleteDialogRef = useRef<HTMLDivElement>(null);
  const deleteCancelRef = useRef<HTMLButtonElement>(null);
  const deleteFocusRef = useRef<string | null>(null);
  const deleteSucceededRef = useRef(false);
  const newChatRef = useRef<HTMLButtonElement>(null);
  const actionButtonRefs = useRef(new Map<string, HTMLButtonElement>());
  const restoreFocusRef = useRef<string | null>(null);

  useEffect(() => {
    const query = window.matchMedia?.('(min-width: 64rem)');
    if (!query) return;
    const update = () => setIsDesktop(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useLayoutEffect(() => {
    onModalChange?.(isOpen && !isDesktop);
    return () => onModalChange?.(false);
  }, [isOpen, isDesktop, onModalChange]);

  const closeActions = (restoreFocus = false) => {
    if (restoreFocus && actionsId) actionButtonRefs.current.get(actionsId)?.focus();
    setActionsId(null);
  };
  useModalAccessibility({
    isOpen: isOpen && !isDesktop,
    onClose: () => {
      if (editingId) { renameGeneration.current += 1; restoreFocusRef.current = editingId; setEditingId(null); return; }
      if (actionsId) { closeActions(true); return; }
      onToggle();
    },
    dialogRef: sidebarRef,
    initialFocusRef: closeSidebarRef,
  });
  useModalAccessibility({ isOpen: deleteConfirmId !== null, onClose: () => { if (!deletingRef.current) setDeleteConfirmId(null); },
    dialogRef: deleteDialogRef, initialFocusRef: deleteCancelRef });

  useEffect(() => {
    if (deleteConfirmId) deleteFocusRef.current = deleteConfirmId;
    else if (deleteFocusRef.current) {
      const previousRow = actionButtonRefs.current.get(deleteFocusRef.current);
      (deleteSucceededRef.current ? newChatRef.current : previousRow || newChatRef.current)?.focus();
      deleteSucceededRef.current = false;
      deleteFocusRef.current = null;
    }
  }, [deleteConfirmId]);

  useEffect(() => {
    if (editingId) { inputRef.current?.focus(); inputRef.current?.select(); }
    else if (restoreFocusRef.current) {
      actionButtonRefs.current.get(restoreFocusRef.current)?.focus();
      restoreFocusRef.current = null;
    }
  }, [editingId]);
  useEffect(() => {
    if (!isOpen) { renameGeneration.current += 1; setActionsId(null); setEditingId(null); setRenameError(null); }
  }, [isOpen]);
  useEffect(() => {
    if (!actionsId) return;
    const handleOutside = (event: MouseEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest('[data-conversation-actions]')) setActionsId(null);
    };
    document.addEventListener('click', handleOutside);
    return () => document.removeEventListener('click', handleOutside);
  }, [actionsId]);

  const startRename = (conversation: Conversation) => {
    renameGeneration.current += 1;
    setEditingTitle(conversation.title); setEditingId(conversation.id); setRenameError(null); setActionsId(null);
  };
  const saveRename = async (id: string) => {
    if (savingRef.current || editingId !== id) return;
    const title = editingTitle.trim();
    if (!title) { setRenameError('Enter a name for this conversation.'); return; }
    savingRef.current = true;
    const generation = renameGeneration.current;
    try {
      if (title !== conversations.find(item => item.id === id)?.title) await onRenameConversation(id, title);
      if (generation !== renameGeneration.current) return;
      restoreFocusRef.current = id;
      setEditingId(null); setRenameError(null);
    } catch {
      if (generation !== renameGeneration.current) return;
      setRenameError('Could not rename this conversation. Please try again.');
      inputRef.current?.focus();
    } finally { savingRef.current = false; }
  };
  const confirmDelete = async () => {
    if (!deleteConfirmId || deletingRef.current) return;
    const id = deleteConfirmId;
    deletingRef.current = true; setDeleting(true); setDeleteError(null);
    try {
      await onDeleteConversation(id);
      deleteSucceededRef.current = true;
      setDeleteConfirmId(current => current === id ? null : current);
    } catch { setDeleteError('Could not delete this conversation. Please try again.'); }
    finally { deletingRef.current = false; setDeleting(false); }
  };
  const actionClass = 'flex min-h-12 items-center gap-2.5 rounded-xl px-3 text-base font-semibold [@media(hover:hover)_and_(pointer:fine)]:hover:bg-cream-200 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:bg-brown-700';

  return <>
    {isOpen && <>
      {!isDesktop && <div className="fixed inset-0 z-[70] bg-black/40" onClick={onToggle} aria-hidden="true" />}
      <div ref={sidebarRef} role={isDesktop ? 'complementary' : 'dialog'} aria-modal={isDesktop ? undefined : true}
        aria-label="Conversations" tabIndex={-1}
        style={isDesktop ? undefined : { top: 'var(--chat-viewport-top, 0px)' }}
        className="fixed left-0 z-[80] flex w-[min(88vw,21.25rem)] flex-col border-r border-cream-300 bg-surface text-ink bigtext:overflow-y-auto dark:border-brown-700 lg:relative lg:z-auto h-[var(--chat-viewport-height,100dvh)] lg:h-full lg:w-80 lg:flex-none">
        <div className="p-3 safe-area-top lg:!pt-3">
          <div className="mb-3 flex items-center justify-between gap-2">
            <Link to="/" onClick={onToggle} className="flex min-h-11 items-center gap-2.5 rounded-xl whitespace-nowrap pr-2 text-[min(1.125rem,5.2vw)] font-bold">
              <BrandMark className="h-8 w-8" seasonal={isChristmasTheme ? 'christmas' : isNewYearTheme ? 'newyear' : null} /> HåfaGPT
            </Link>
            <button ref={closeSidebarRef} type="button" onClick={onToggle} aria-label="Close sidebar"
              className="flex h-11 w-11 bigtext:h-[52px] bigtext:w-[52px] flex-none items-center justify-center rounded-full text-muted [@media(hover:hover)_and_(pointer:fine)]:hover:bg-cream-200 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:bg-brown-700"><X className="h-5 w-5" /></button>
          </div>
          <Button ref={newChatRef} size="large" onClick={onNewConversation} className="w-full"><Plus className="h-5 w-5" aria-hidden="true" />New chat</Button>
        </div>
        <div className="px-3">
          <input type="search" aria-label="Search conversations" placeholder="Search chats" value={search} onChange={event => setSearch(event.target.value)} className="field" />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain p-2 bigtext:flex-none bigtext:overflow-visible">
          {isLoading ? <div role="status" aria-label="Loading conversations" className="space-y-2 motion-safe:animate-pulse">
            {[1, 2, 3, 4, 5].map(item => <div key={item} className="h-14 rounded-xl bg-surface-subtle" />)}
          </div> : conversations.length === 0 ? <p className="px-4 py-8 text-center text-base text-muted">No conversations yet</p>
            : visibleConversations.length === 0 ? <p className="px-4 py-8 text-center text-base text-muted">No chats match your search</p> : <ul className="space-y-0.5">{visibleConversations.map(conversation => <li key={conversation.id}
              className={`rounded-xl px-2 ${activeConversationId === conversation.id ? 'bg-coral-100' : '[@media(hover:hover)_and_(pointer:fine)]:hover:bg-surface-subtle dark:[@media(hover:hover)_and_(pointer:fine)]:hover:bg-surface-subtle'}`}
              onContextMenu={event => { event.preventDefault(); setActionsId(conversation.id); }}
              onKeyDown={event => { if (event.key === 'Escape' && actionsId === conversation.id) { event.preventDefault(); event.stopPropagation(); closeActions(true); } }}>
              <div className="flex items-center gap-1">
                {editingId === conversation.id ? <input ref={inputRef} value={editingTitle} onChange={event => { renameGeneration.current += 1; setEditingTitle(event.target.value); }}
                  onBlur={() => void saveRename(conversation.id)} aria-label={`Rename ${conversation.title}`}
                  onKeyDown={event => {
                    if (event.key === 'Enter') { event.preventDefault(); void saveRename(conversation.id); }
                    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); renameGeneration.current += 1; restoreFocusRef.current = conversation.id; setEditingId(null); setRenameError(null); }
                  }}
                  className="field my-1 min-w-0 flex-1 !px-3" />
                  : <button type="button" onClick={() => onSelectConversation(conversation.id)}
                    aria-current={activeConversationId === conversation.id ? 'true' : undefined} title={conversation.title}
                    className="flex min-h-14 min-w-0 flex-1 items-center gap-2.5 rounded-xl py-2 pl-1 text-left text-base font-semibold leading-snug">
                    <MessageSquare className="h-5 w-5 flex-none bigtext:hidden text-coral-700" aria-hidden="true" />
                    <span className="min-w-0 break-words line-clamp-2">{conversation.title}</span>
                  </button>}
                {editingId !== conversation.id && <button type="button" ref={element => {
                  if (element) actionButtonRefs.current.set(conversation.id, element); else actionButtonRefs.current.delete(conversation.id);
                }} data-conversation-actions aria-label={`Actions for ${conversation.title}`} aria-expanded={actionsId === conversation.id}
                  aria-controls={`conversation-actions-${conversation.id}`} onClick={() => setActionsId(actionsId === conversation.id ? null : conversation.id)}
                  className="flex h-11 w-11 bigtext:h-[52px] bigtext:w-[52px] flex-none items-center justify-center rounded-full text-muted [@media(hover:hover)_and_(pointer:fine)]:hover:bg-cream-200 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:bg-brown-700"><MoreHorizontal className="h-5 w-5" /></button>}
              </div>
              {editingId === conversation.id && renameError && <p role="alert" className="pb-2 text-base font-semibold text-danger dark:text-red-300">{renameError}</p>}
              {actionsId === conversation.id && <div id={`conversation-actions-${conversation.id}`} data-conversation-actions role="group" aria-label={`Actions for ${conversation.title}`}
                onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeActions(true); } }}
                className="grid border-t border-cream-300 py-1 dark:border-brown-700">
                {onShareConversation && <button type="button" className={actionClass} onClick={() => { closeActions(true); onShareConversation(conversation.id); }}><Share2 className="h-5 w-5" aria-hidden="true" />Share</button>}
                <button type="button" className={actionClass} onClick={() => startRename(conversation)}><Pencil className="h-5 w-5" aria-hidden="true" />Rename</button>
                <button type="button" className={`${actionClass} text-red-700 dark:text-red-300`} onClick={() => { closeActions(); setDeleteError(null); setDeleteConfirmId(conversation.id); }}><Trash2 className="h-5 w-5" aria-hidden="true" />Delete</button>
              </div>}
            </li>)}</ul>}
        </div>
        <div className="mt-auto flex gap-2 border-t border-cream-300 p-2 bigtext:gap-0 bigtext:p-[4px] pb-[max(.5rem,env(safe-area-inset-bottom))] dark:border-brown-700">
          <Link to="/" onClick={onToggle} className={`${actionClass} flex-1 justify-center bigtext:!px-[4px] bigtext:text-[min(1rem,7vw)]`}><SunMedium className="h-5 w-5 bigtext:hidden" aria-hidden="true" />My day</Link>
          <Link to="/dashboard" onClick={onToggle} className={`${actionClass} flex-1 justify-center bigtext:!px-[4px] bigtext:text-[min(1rem,7vw)]`}><BarChart3 className="h-5 w-5 bigtext:hidden" aria-hidden="true" />Progress</Link>
        </div>
      </div>
    </>}
    {deleteConfirmId && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4" onClick={() => { if (!deletingRef.current) setDeleteConfirmId(null); }} role="presentation">
      <div ref={deleteDialogRef} role="alertdialog" aria-modal="true" aria-labelledby="delete-conversation-title" aria-describedby="delete-conversation-description" tabIndex={-1}
        className="w-full max-w-sm rounded-3xl bg-surface p-6 text-ink shadow-xl" onClick={event => event.stopPropagation()}>
        <h2 id="delete-conversation-title" className="mb-2 text-[min(1.5rem,8vw)] font-bold leading-tight tracking-tight">Delete conversation?</h2>
        <p id="delete-conversation-description" className="mb-6 text-base text-muted">This removes the chat from your history. You can’t undo this here.</p>
        {deleteError && <p role="alert" className="mb-4 text-base font-semibold text-danger dark:text-red-300">{deleteError}</p>}
        <div className="flex flex-wrap gap-3">
          <Button ref={deleteCancelRef} variant="secondary" size="large" disabled={deleting} onClick={() => setDeleteConfirmId(null)} className="flex-1">Cancel</Button>
          <Button variant="danger" size="large" disabled={deleting} onClick={() => void confirmDelete()} className="flex-1">{deleting ? 'Deleting…' : 'Delete'}</Button>
        </div>
      </div>
    </div>}
  </>;
}
