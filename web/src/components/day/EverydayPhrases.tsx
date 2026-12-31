import { EVERYDAY_PHRASES } from '../../data/day';
import { PronunciationButton } from '../PronunciationButton';
import './day.css';

/** Eight short things worth saying today, each with a recording. */
export function EverydayPhrases({ className = '' }: { className?: string }) {
  return (
    <section aria-labelledby="everyday-heading" className={className}>
      <h2 id="everyday-heading" className="text-2xl font-bold tracking-tight">All day long</h2>
      <p className="mt-1 text-base text-muted">Eight things to say today. Tap to hear each one.</p>
      <ul className="mt-3 grid gap-x-12 sm:grid-cols-2 short:!grid-cols-1 beside:!grid-cols-2">
        {EVERYDAY_PHRASES.map(phrase => (
          <li key={phrase.entryId} className="flex min-h-[4.5rem] items-center justify-between gap-3 bigtext:flex-col bigtext:items-start border-b border-cream-300 py-2 dark:border-brown-700">
            <div className="min-w-0">
              <p lang="ch" className="break-words font-chamorro text-[1.375rem] font-semibold leading-tight text-ink">{phrase.chamorro}</p>
              <p className="text-base leading-snug text-muted"><span className="text-ink">{phrase.english}</span> · {phrase.when}</p>
            </div>
            <div className="day-sound day-sound--small"><PronunciationButton text={phrase.soundKey} label="Hear it" /></div>
          </li>
        ))}
      </ul>
    </section>
  );
}
