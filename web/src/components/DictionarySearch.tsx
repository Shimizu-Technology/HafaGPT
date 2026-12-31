import { Search, X } from 'lucide-react';

/** The one search field of the dictionary: whole dictionary on its front page, one topic inside a topic. */
export function DictionarySearch({ value, onChange, label, clearLabel, placeholder }: {
  value: string; onChange: (query: string) => void; label: string; clearLabel: string; placeholder: string;
}) {
  return (
    <div className="relative max-w-xl">
      <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted bigtext:hidden" aria-hidden="true" />
      <input
        type="text"
        enterKeyHint="search"
        autoComplete="off"
        maxLength={200}
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="field min-h-14 !pl-12 !pr-14 text-lg bigtext:!px-4 bigtext:text-base bigtext:placeholder:text-[0.8em]"
      />
      {value && (
        <button type="button" onClick={() => onChange('')} aria-label={clearLabel} className="absolute right-1.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-muted hover:bg-surface-subtle">
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
