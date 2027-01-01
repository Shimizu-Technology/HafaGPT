import { Check, type LucideIcon } from 'lucide-react';

/** One answer to a question about how someone learns, in Settings and in the first setup. */
export function PreferenceChoice<T extends string | number>({ id, title, description, selected, icon: Icon, onSelect, disabled }: {
  id: T;
  title: string;
  description: string;
  selected: boolean;
  icon: LucideIcon;
  onSelect: (id: T) => void;
  disabled?: boolean;
}) {
  return (
    <button type="button" aria-pressed={selected} onClick={() => onSelect(id)} disabled={disabled}
      className={`flex min-h-16 w-full items-center gap-3 rounded-2xl border-2 px-3 py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-role focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-wait disabled:opacity-60 ${selected ? 'border-coral-600 bg-coral-100' : 'border-cream-300 bg-surface dark:border-brown-700'}`}>
      <Icon className={`h-6 w-6 flex-none bigtext:hidden ${selected ? 'text-coral-700' : 'text-muted'}`} aria-hidden="true" />
      <span className="min-w-0 flex-1 break-words">
        <span className="block text-lg font-semibold leading-snug">{title}</span>
        <span className={`block text-base leading-snug ${selected ? '' : 'text-muted'}`}>{description}</span>
      </span>
      {selected && <Check className="h-6 w-6 flex-none text-coral-700" strokeWidth={3} aria-hidden="true" />}
    </button>
  );
}
