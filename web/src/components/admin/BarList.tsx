/** How many, as a list: each name with its number in words, and a bar under it. Every bar is the same measure, so one colour. */
export function BarList({ rows, of }: {
  rows: { name: string; value: number; note?: string }[];
  /** What a full bar stands for. Without it, the largest row. */
  of?: number;
}) {
  const full = of || Math.max(1, ...rows.map(row => row.value));
  return (
    <ul className="space-y-3">
      {rows.map(({ name, value, note }) => (
        <li key={name}>
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <span className="min-w-0 break-words text-base font-medium">{name}</span>
            <span className="text-base text-muted"><strong className="font-bold tabular-nums text-ink">{value.toLocaleString()}</strong>{note && ` · ${note}`}</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-cream-200 dark:bg-brown-700" aria-hidden="true">
            <div className="h-full rounded-full bg-teal-600" style={{ width: `${Math.min(100, (value / full) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
