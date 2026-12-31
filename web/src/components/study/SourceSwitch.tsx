/** Two sources of cards or questions, one shown at a time. */
export function SourceSwitch<T extends string>({ label, names, value, onChange }: { label: string; names: Record<T, string>; value: T; onChange: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className="grid w-full max-w-md flex-none grid-cols-2 gap-1 rounded-2xl bg-cream-200 p-1 dark:bg-brown-900 bigtext:grid-cols-1">
      {(Object.keys(names) as T[]).map(option => (
        <button key={option} type="button" aria-pressed={value === option} onClick={() => onChange(option)}
          className={`min-h-11 rounded-xl px-3 text-base font-semibold ${value === option ? 'bg-surface text-ink shadow-sm dark:bg-brown-700' : 'text-muted'}`}>{names[option]}</button>
      ))}
    </div>
  );
}
