import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { quizSpot, Spot } from '../SpotArt';

/** The drawing of a row. */
const rowArt = '!h-14 !w-14 flex-none upto-[359px]:!h-10 upto-[359px]:!w-10 bigtext:!h-[48px] bigtext:!w-[48px]';

/** One thing in a list: its drawing, its whole name, and a line about it. */
export function PictureRow({ to, art, title, end, children }: {
  to: string;
  art: ReactNode;
  title: string;
  /** What to show before the arrow. */
  end?: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className="border-b border-cream-300 dark:border-brown-700">
      <Link to={to} className="group flex min-h-20 items-center gap-4 rounded-xl py-2.5 upto-[359px]:gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-role bigtext:flex-wrap bigtext:gap-[12px]">
        {art}
        <span className="min-w-0 flex-1 break-words bigtext:basis-[calc(100%-60px)]">
          <span className="block text-lg bigtext:text-[min(1.125rem,8.2vw)] font-semibold leading-snug">{title}</span>
          <span className="block text-base text-muted">{children}</span>
        </span>
        {end && <span className="flex-none bigtext:ml-[60px] bigtext:min-w-0 bigtext:flex-1 bigtext:basis-[calc(100%-60px)]">{end}</span>}
        <ArrowRight className="h-5 w-5 flex-none text-coral-700 transition-transform bigtext:hidden motion-reduce:transition-none [@media(hover:hover)]:group-hover:translate-x-1" aria-hidden="true" />
      </Link>
    </li>
  );
}

/** One quiz in a list. `quiz` is its id, for its drawing. */
export function QuizRow({ quiz, ...row }: Omit<Parameters<typeof PictureRow>[0], 'art'> & { quiz: string }) {
  return <PictureRow {...row} art={<Spot name={quizSpot(quiz)} className={rowArt} />} />;
}
