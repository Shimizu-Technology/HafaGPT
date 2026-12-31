import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Spot, type SpotName } from './SpotArt';

export interface Tool {
  to: string;
  title: string;
  description: string;
  spot: SpotName;
  /** Opens for everyone. Everything else needs a free account. */
  open?: boolean;
}

export const TOOLS = {
  flashcards: { to: '/flashcards', title: 'Flashcards & review', description: 'Learn words and revisit the ones you need.', spot: 'cards' },
  quizzes: { to: '/quiz', title: 'Quizzes', description: 'Check what you remember at your own pace.', spot: 'quiz' },
  games: { to: '/games', title: 'Games', description: 'Practice with pictures, listening, and word games.', spot: 'games' },
  stories: { to: '/stories', title: 'Stories', description: 'Read a short story and tap the words you don’t know.', spot: 'stories', open: true },
  practice: { to: '/practice', title: 'Conversation practice', description: 'Try a guided, typed conversation with useful phrases.', spot: 'speech' },
  dictionary: { to: '/vocabulary', title: 'Dictionary', description: 'Look up a word and hear it.', spot: 'dictionary', open: true },
} satisfies Record<string, Tool>;

export const PRACTICE_TOOLS: Tool[] = [TOOLS.flashcards, TOOLS.quizzes, TOOLS.games, TOOLS.stories, TOOLS.practice];

export const accessNote = (open?: boolean) => open ? 'Free, no account' : 'Free account';

/** The ways to practice, each with its drawing. A visitor is told what needs an account before the tap. */
export function ToolLinks({ tools = PRACTICE_TOOLS, guest, descriptions = false, className = '' }: {
  tools?: Tool[]; guest: boolean; descriptions?: boolean; className?: string;
}) {
  return (
    <ul className={`tool-grid grid gap-x-10 ${className}`}>
      {tools.map(({ to, title, description, spot, open }) => (
        <li key={to} className="border-b border-cream-300 dark:border-brown-700">
          <Link to={to} className="group flex min-h-[4.5rem] items-center gap-3 bigtext:gap-[12px] py-2.5">
            <Spot name={spot} className="!h-12 !w-12 bigtext:!h-[48px] bigtext:!w-[48px]" />
            <span className="min-w-0 flex-1 break-words">
              <span className="block text-lg bigtext:text-[min(1.125rem,8.2vw)] font-semibold leading-snug text-ink">{title}</span>
              {descriptions && <span className="block text-base leading-snug text-muted">{description}</span>}
              {guest && <span className="block text-base leading-snug text-muted">{accessNote(open)}</span>}
            </span>
            <ArrowRight className="h-5 w-5 flex-none text-coral-700 transition-transform bigtext:hidden group-hover:translate-x-1" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
