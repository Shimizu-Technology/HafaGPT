import type { ReactNode } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { quizSpot, Spot } from '../SpotArt';

/** The drawing of a row. */
const rowArt = '!h-14 !w-14 flex-none max-[359px]:!h-10 max-[359px]:!w-10';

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
      <Link to={to} className="group flex min-h-20 items-center gap-4 rounded-xl py-2.5 max-[359px]:gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-role bigtext:flex-wrap bigtext:gap-[12px]">
        {art}
        <span className="min-w-0 flex-1 break-words bigtext:order-last bigtext:basis-full">
          <span className="block text-lg font-semibold leading-snug">{title}</span>
          <span className="block text-base text-muted">{children}</span>
        </span>
        {end && <span className="flex-none bigtext:ml-auto">{end}</span>}
        <ArrowRight className="h-5 w-5 flex-none text-coral-700 transition-transform motion-reduce:transition-none [@media(hover:hover)]:group-hover:translate-x-1" aria-hidden="true" />
      </Link>
    </li>
  );
}

/** One quiz in a list. `quiz` is its id, for its drawing. */
export function QuizRow({ quiz, ...row }: Omit<Parameters<typeof PictureRow>[0], 'art'> & { quiz: string }) {
  return <PictureRow {...row} art={<Spot name={quizSpot(quiz)} className={rowArt} />} />;
}
