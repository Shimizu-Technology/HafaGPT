import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Check, ChevronDown, GraduationCap, Languages, MessageCircle } from 'lucide-react';
import type { ChatIntent } from '../lib/chatIntent';

const TASKS = [
  { id: 'translate' as const, label: 'Translate', detail: 'Phrases, messages, photos of notices', icon: Languages },
  { id: 'explain' as const, label: 'Explain', detail: 'Words, grammar and life in Guam', icon: MessageCircle },
  { id: 'practice' as const, label: 'Practice', detail: 'Short guided conversations', icon: GraduationCap },
];

interface ModeSelectorProps {
  intent: ChatIntent;
  onIntentChange: (intent: ChatIntent, fromKeyboard?: boolean) => void;
  disabled?: boolean;
}

/** The three tasks of a new chat, one under another. The chosen one opens with `children`, its questions. */
export function ModeSelector({ intent, onIntentChange, disabled, children }: ModeSelectorProps & { children?: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-label="Tutor task">
      {TASKS.map(({ id: task, label, detail, icon: Icon }) => {
        const chosen = intent === task;
        return (
          <div key={task} className="border-b border-cream-300 last:border-b-0 dark:border-brown-700">
            <button type="button" disabled={disabled} onClick={event => onIntentChange(task, event.detail === 0)} aria-expanded={chosen} aria-controls={chosen && children ? `${id}-questions` : undefined} aria-labelledby={`${id}-${task}`} aria-describedby={chosen ? undefined : `${id}-${task}-detail`}
              className="flex min-h-[4.25rem] w-full items-center gap-3 rounded-xl py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-role disabled:opacity-50">
              <span className={`flex h-11 w-11 flex-none items-center justify-center rounded-full bigtext:hidden ${chosen ? 'bg-action text-white' : 'bg-coral-100 text-coral-700'}`}><Icon className="h-6 w-6" aria-hidden="true" /></span>
              <span className="min-w-0 flex-1 break-words">
                <span id={`${id}-${task}`} className="block text-lg font-bold leading-snug">{label}</span>
                {!chosen && <span id={`${id}-${task}-detail`} className="block text-base leading-snug text-muted">{detail}</span>}
              </span>
              {!chosen && <ChevronDown className="h-5 w-5 flex-none text-muted" aria-hidden="true" />}
            </button>
            {chosen && children && <div id={`${id}-questions`} className="-mt-3 pb-2 pl-14 bigtext:mt-0 bigtext:pl-0">{children}</div>}
          </div>
        );
      })}
    </div>
  );
}

/** Compact task switcher for the composer once a conversation has started. */
export function TaskMenu({ intent, onIntentChange, disabled, brief = false }: ModeSelectorProps & {
  /** Only the icon on a narrow phone, while another button needs the room. */
  brief?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const menuId = useId();
  const current = TASKS.find(task => task.id === intent) || TASKS[1];
  const CurrentIcon = current.icon;

  useEffect(() => {
    if (!open) return;
    itemRefs.current[TASKS.findIndex(task => task.id === intent)]?.focus();
    const close = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open, intent]);

  const choose = (next: ChatIntent) => {
    setOpen(false);
    buttonRef.current?.focus();
    if (next !== intent) onIntentChange(next);
  };

  const onMenuKeyDown = (event: KeyboardEvent) => {
    const index = itemRefs.current.findIndex(item => item === document.activeElement);
    if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      buttonRef.current?.focus();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      itemRefs.current[(index + step + TASKS.length) % TASKS.length]?.focus();
    } else if (event.key === 'Tab') {
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className="min-w-0">
      <button ref={buttonRef} type="button" disabled={disabled} onClick={() => setOpen(value => !value)}
        aria-haspopup="menu" aria-expanded={open} aria-controls={open ? menuId : undefined}
        aria-label={`Task: ${current.label}. Change task`}
        className="flex h-11 min-w-0 bigtext:h-[52px] items-center gap-1.5 bigtext:gap-[2px] rounded-xl px-[10px] [@media(max-width:339px)]:gap-1 [@media(max-width:339px)]:px-[6px] text-base font-semibold text-ink disabled:opacity-40 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-cream-200 dark:[@media(hover:hover)_and_(pointer:fine)]:hover:bg-brown-700">
        <CurrentIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span className={`truncate bigtext:hidden ${brief ? '[@media(max-width:389px)]:hidden' : ''}`}>{current.label}</span>
        <ChevronDown className={`h-4 w-4 bigtext:h-[16px] bigtext:w-[16px] shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div id={menuId} role="menu" aria-label="Tutor task" onKeyDown={onMenuKeyDown}
          className="absolute bottom-full left-0 z-50 mb-2 w-80 max-w-[calc(100vw-3rem)] rounded-2xl border border-cream-300 bg-surface p-1.5 shadow-lg dark:border-brown-700">
          {TASKS.map(({ id, label, detail, icon: Icon }, index) => (
            <button key={id} ref={element => { itemRefs.current[index] = element; }} type="button" role="menuitemradio"
              aria-checked={intent === id} onClick={() => choose(id)}
              className="flex min-h-14 w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-cream-200 focus:bg-cream-200 focus:outline-none dark:hover:bg-brown-700 dark:focus:bg-brown-700">
              <Icon className="h-5 w-5 shrink-0 text-coral-700" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-base font-bold leading-snug">{label}</span>
                <span className="block text-base leading-snug text-muted">{detail}</span>
              </span>
              {intent === id && <Check className="h-5 w-5 shrink-0 text-coral-700" strokeWidth={3} aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
