import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Moon, Search, Sun } from 'lucide-react';
import { usePlaceholder } from '../../hooks/usePlaceholder';
import { useTheme } from '../../hooks/useTheme';

/** The parts of the day live under this; the day itself is Home. */
export const ROOT = '/day';
export const CTA = 'action-button action-primary min-h-[3.25rem] w-full px-5 text-[1.0625rem]';
export const QUIET = 'inline-flex min-h-11 items-center gap-2 rounded-xl font-semibold text-coral-700 underline decoration-1 underline-offset-4';

export function ThemeButton() {
  const { theme, toggleTheme } = useTheme();
  return (
    <button type="button" onClick={toggleTheme} aria-label={theme === 'light' ? 'Use dark colors' : 'Use light colors'} className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-surface/90 text-ink bigtext:h-[60px] bigtext:w-[60px]">
      {theme === 'light' ? <Moon className="h-5 w-5" aria-hidden="true" /> : <Sun className="h-5 w-5" aria-hidden="true" />}
    </button>
  );
}

export function BackLink({ to, children }: { to: string; children: string }) {
  // Large text shows "Back"; the name holds both, so either can be spoken.
  return <Link to={to} aria-label={`Back to ${children.charAt(0).toLowerCase()}${children.slice(1)}`} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-surface/90 pl-3 pr-4 text-base font-semibold text-ink bigtext:gap-[6px] bigtext:pl-[10px] bigtext:pr-[14px]"><ArrowLeft className="h-5 w-5 flex-none bigtext:h-[26px] bigtext:w-[26px]" aria-hidden="true" /><span className="bigtext:hidden">{children}</span><span className="hidden whitespace-nowrap bigtext:inline">Back</span></Link>;
}

export function LookUp() {
  const field = usePlaceholder('Look up any word');
  const navigate = useNavigate();
  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const word = String(new FormData(event.currentTarget).get('q') ?? '').trim();
    navigate(word ? `/vocabulary?q=${encodeURIComponent(word)}` : '/vocabulary');
  };
  return (
    <form role="search" onSubmit={search} className="relative">
      <input name="q" type="search" enterKeyHint="search" autoComplete="off" aria-label="Look up a word in Chamorro or English" {...field} className="field pr-14 bigtext:!pl-3 bigtext:!pr-12" />
      <button type="submit" aria-label="Look it up" className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-xl text-coral-700"><Search className="h-5 w-5" aria-hidden="true" /></button>
    </form>
  );
}

/* What we know about the words ---------------------------------------------- */

export function Honesty({ id }: { id?: string }) {
  return (
    <div id={id} className="scroll-mt-4 space-y-3 text-base leading-relaxed text-muted">
      <p>
        <strong className="font-semibold text-ink">No fluent speaker has checked these words yet.</strong>{' '}
        They come from published Chamorro dictionaries and references, and the voice is made by AI. If your family says it another way, go with your family.
      </p>
      <p>
        <strong className="font-semibold text-ink">Spelling varies.</strong>{' '}
        Most words here are spelled as in the Chamoru.info dictionary. The Revised Chamorro-English Dictionary writes some of them differently: <span lang="ch">Buenas dihas</span> for <span lang="ch">Buenas dias</span>, <span lang="ch">Månngi'</span> for <span lang="ch">Månnge'</span>, <span lang="ch">Hånum</span> for <span lang="ch">Hånom</span>.
      </p>
    </div>
  );
}

/** Set once the reader has been shown the words above. Memory only, so a new visit says it again. */
let told = false;
export function forgetTold() { told = false; }

/** In full on the first screen of a visit. After that, one line that leads back to it. */
export function AboutWords() {
  const [first] = useState(() => !told);
  useEffect(() => { told = true; }, []);
  return first ? <Honesty /> : <Link to="/#words" className={QUIET}>About the words and the voice</Link>;
}

/** Home always says it in full, so arriving there counts. */
export function useTold() {
  useEffect(() => { told = true; }, []);
}
