import { useId, useState, type ReactNode } from 'react';
import { ChevronDown, Volume2 } from 'lucide-react';
import { VOICE_NOTE } from '../../lib/voiceNote';

/** The line about the voice, always in view, and everything else worth knowing about the page behind it. */
export function VoiceNote({ line = VOICE_NOTE, className = 'mt-4', children }: { line?: string; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className={`text-base text-muted ${className}`}>
      <button type="button" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(now => !now)}
        className="flex min-h-11 w-full items-start gap-2 rounded-lg py-2 text-left leading-snug focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-role">
        <Volume2 className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
        <span className="min-w-0 max-w-prose">{line}</span>
        <ChevronDown className={`mt-0.5 h-5 w-5 flex-none transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && <div id={id} className="space-y-2 pb-2 pl-6">{children}</div>}
    </div>
  );
}
