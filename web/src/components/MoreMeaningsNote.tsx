import { ExternalLink } from 'lucide-react';

/** Say plainly that the meaning shown is not the whole answer, and link to the rest. */
export function MoreMeaningsNote({ url, hasMeaning = true, className = '' }: { url: string; hasMeaning?: boolean; className?: string }) {
  return (
    <p className={`text-base text-brown-800 dark:text-cream-100 ${className}`}>
      {hasMeaning ? 'This word has other meanings.' : 'We don’t have this word’s meaning.'}{' '}
      <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1 font-semibold text-coral-700 underline underline-offset-2">
        See {hasMeaning ? 'them' : 'it'} in the Revised Dictionary
        <ExternalLink className="h-4 w-4" aria-hidden="true" />
      </a>
    </p>
  );
}
