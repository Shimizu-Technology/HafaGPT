import { ExternalLink } from 'lucide-react';

/** Say plainly that the meaning shown is not the whole answer, and link to the rest. */
export function MoreMeaningsNote({ url, hasMeaning = true, className = '' }: { url: string; hasMeaning?: boolean; className?: string }) {
  return (
    <p className={`text-base text-ink ${className}`}>
      {hasMeaning ? 'This word has other meanings.' : 'We don’t have this word’s meaning.'}{' '}
      <a href={url} target="_blank" rel="noopener noreferrer" className="text-link">
        See {hasMeaning ? 'them' : 'it'} in the Revised Dictionary
        <ExternalLink className="ml-1 inline h-4 w-4" aria-hidden="true" />
      </a>
    </p>
  );
}
