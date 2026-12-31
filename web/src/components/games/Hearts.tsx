import { Heart } from 'lucide-react';

/** How many misses are left. A lost heart is an outline, so it doesn't rest on color. */
export function Hearts({ left, of }: { left: number; of: number }) {
  return (
    <span role="img" aria-label={`${left} of ${of} hearts left`} className="flex flex-none gap-1">
      {Array.from({ length: of }, (_, at) => <Heart key={at} aria-hidden="true" className={`h-6 w-6 ${at < left ? 'fill-coral-600 text-coral-600' : 'text-brown-500 dark:text-brown-300'}`} />)}
    </span>
  );
}
