import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, BookOpen, GraduationCap, MessageCircle, Moon, Search, Sun } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme';

export const ROOT = '/preview/day';
export const CTA = 'action-button action-primary min-h-[3.25rem] w-full px-5 text-[1.0625rem]';
export const QUIET = 'inline-flex min-h-11 items-center gap-2 rounded-xl font-semibold text-coral-700 underline decoration-1 underline-offset-4';

export function ThemeButton() {
  const { theme, toggleTheme } = useTheme();
  return (
    <button type="button" onClick={toggleTheme} aria-label={theme === 'light' ? 'Use dark colors' : 'Use light colors'} className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-surface/90 text-ink">
      {theme === 'light' ? <Moon className="h-5 w-5" aria-hidden="true" /> : <Sun className="h-5 w-5" aria-hidden="true" />}
    </button>
  );
}

export function BackLink({ to, children }: { to: string; children: string }) {
  return <Link to={to} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-surface/90 pl-3 pr-4 text-base font-semibold text-ink"><ArrowLeft className="h-5 w-5" aria-hidden="true" />{children}</Link>;
}

/* The one navigation -------------------------------------------------------- */

const PLACES = [
  { to: '/vocabulary', label: 'Dictionary', icon: BookOpen },
  { to: '/learning', label: 'Lessons', icon: GraduationCap },
  { to: '/chat', label: 'Tutor', icon: MessageCircle },
] as const;

/** In the header on a wide screen. */
export function TopNav() {
  return (
    <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
      {PLACES.map(({ to, label }) => <Link key={to} to={to} className="inline-flex min-h-11 items-center rounded-xl px-4 text-base font-semibold hover:bg-surface-subtle">{label}</Link>)}
    </nav>
  );
}

/** Docked to the bottom of a phone. */
export function TabBar() {
  const tab = 'flex min-h-14 flex-col items-center justify-center gap-0.5 text-sm';
  return (
    <nav aria-label="Main" className="sticky bottom-0 z-20 grid grid-cols-4 border-t border-cream-300 bg-surface pb-[env(safe-area-inset-bottom)] dark:border-brown-700 lg:hidden">
      <Link to={ROOT} aria-current="page" className={`${tab} font-bold text-coral-700`}><Sun className="h-6 w-6" aria-hidden="true" />My day</Link>
      {PLACES.map(({ to, label, icon: Icon }) => <Link key={to} to={to} className={`${tab} font-medium text-muted`}><Icon className="h-6 w-6" aria-hidden="true" />{label}</Link>)}
    </nav>
  );
}

export function LookUp() {
  const navigate = useNavigate();
  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const word = String(new FormData(event.currentTarget).get('q') ?? '').trim();
    navigate(word ? `/vocabulary?q=${encodeURIComponent(word)}` : '/vocabulary');
  };
  return (
    <form role="search" onSubmit={search} className="relative">
      <input name="q" type="search" enterKeyHint="search" autoComplete="off" aria-label="Look up a word in Chamorro or English" placeholder="Look up any word" className="h-12 w-full appearance-none rounded-xl border border-brown-300 bg-surface pl-4 pr-14 text-base text-ink placeholder:text-muted dark:border-brown-500" />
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
  return first ? <Honesty /> : <Link to={`${ROOT}#words`} className={QUIET}>About the words and the voice</Link>;
}

/** Home always says it in full, so arriving there counts. */
export function useTold() {
  useEffect(() => { told = true; }, []);
}
