import { AlertTriangle } from 'lucide-react';

/** Pass on a doubt the dictionary's own editors wrote, so nobody learns the meaning as settled. */
export function SourceDoubtNote({ doubt, className = '' }: { doubt: string; className?: string }) {
  return (
    <p className={`flex items-start gap-2 text-base text-amber-950 dark:text-amber-100 ${className}`}>
      <AlertTriangle className="mt-1 h-4 w-4 flex-none" aria-hidden="true" />
      <span>{doubt}</span>
    </p>
  );
}
