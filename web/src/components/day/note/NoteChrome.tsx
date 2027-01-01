import { AboutWords, BackLink, ThemeButton } from '../DayChrome';

export function NoteHeader({ back, label }: { back: string; label: string }) {
  return (
    <header className="nk-header">
      <BackLink to={back}>{label}</BackLink>
      <span className="sm:hidden short:!inline"><ThemeButton /></span>
    </header>
  );
}

/** Who has checked the words, once per visit in full, and that the note is an example. */
export function AboutNote({ className = '' }: { className?: string }) {
  return (
    <aside className={`nk-honest ${className}`} aria-label="About this note and its words">
      <p className="mb-2">The note is made up. It isn't from a real school.</p>
      <AboutWords />
    </aside>
  );
}
