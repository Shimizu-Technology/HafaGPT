import { useId, useRef } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { LearningPreferenceOption } from '../../data/learningPreferences';
import { PreferenceChoice } from './PreferenceChoice';

/** A setting on one line with what is chosen. Its choices open under it, and close again after one is taken. */
export function PreferenceRow<T extends string | number>({ id, label, options, icons, chosen, other, unknown, open, onOpen, onChoose, disabled, children }: {
  id: string;
  label: string;
  options: LearningPreferenceOption<T>[];
  icons: Record<T, LucideIcon> | LucideIcon;
  chosen: T;
  /** What to call a saved value that is no longer among the options. */
  other?: string;
  /** Said in place of the choice while it can't be known. Then nothing can be chosen either. */
  unknown?: string;
  open: boolean;
  onOpen: (open: boolean) => void;
  onChoose: (id: T) => void;
  disabled: boolean;
  children?: React.ReactNode;
}) {
  const choices = useId();
  const row = useRef<HTMLButtonElement>(null);
  const iconFor = (one: T) => (typeof icons === 'object' && one in icons ? (icons as Record<T, LucideIcon>)[one] : icons as LucideIcon);
  const Icon = iconFor(chosen);
  const shown = open && !unknown;
  return (
    <li className="border-b border-cream-300 last:border-b-0 dark:border-brown-700">
      <button ref={row} id={id} type="button" aria-expanded={shown} aria-controls={shown ? choices : undefined} disabled={Boolean(unknown)} onClick={() => onOpen(!open)}
        className="flex min-h-[4.5rem] w-full items-center gap-3 rounded-xl py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-role bigtext:flex-wrap">
        <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-coral-100 text-coral-700 bigtext:h-[44px] bigtext:w-[44px]"><Icon className="h-6 w-6 bigtext:h-[24px] bigtext:w-[24px]" aria-hidden="true" /></span>
        <span className="min-w-0 flex-1 break-words bigtext:basis-[calc(100%-68px)]">
          <span className="block text-base leading-snug text-muted">{label}</span>
          <span className="block text-lg font-bold leading-snug">{unknown ?? options.find(one => one.id === chosen)?.title ?? other}</span>
        </span>
        {!unknown && <span className="flex-none text-base font-semibold text-coral-700 bigtext:ml-[calc(44px+1.5rem)]">{shown ? 'Close' : 'Change'}</span>}
      </button>
      {shown && (
        <div id={choices} role="group" aria-label={label} className="grid gap-2 pb-4 pt-1 sm:grid-cols-2 bigtext:!grid-cols-1">
          {options.map(option => (
            <PreferenceChoice key={option.id} {...option} icon={iconFor(option.id)} selected={option.id === chosen} disabled={disabled}
              onSelect={next => { onChoose(next); onOpen(false); row.current?.focus({ preventScroll: true }); }} />
          ))}
        </div>
      )}
      {children}
    </li>
  );
}
