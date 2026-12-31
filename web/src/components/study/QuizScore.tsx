import { useEffect, useRef, type ReactNode } from 'react';
import { petalsFor } from '../../lib/deckRatings';
import { Bloom } from '../day/DayScenes';
import '../day/day.css';
import { LearnerPageHeader, LearnerPageShell, WIDE } from '../LearnerPage';
import { Spot } from '../SpotArt';
import { AnswerList, type Answered } from './AnswerList';

const picture = 'mx-auto !h-32 !w-32 bigtext:!h-24 bigtext:!w-24 short:!h-20 short:!w-20 lg:!h-40 lg:!w-40';

/** A finished quiz, just now or from the history: the score and what to do next, then every answer. */
export function QuizScore({ title, chamorroTitle, subtitle, backTo, backLabel, onBack, right, total, detail, above, children, answers, noAnswers, focus = false }: {
  title: string; chamorroTitle?: boolean; subtitle: string; backTo: string; backLabel: string; onBack?: () => void;
  right: number;
  /** How many answers count. With none there is no score. */
  total: number;
  /** Under the score: when it was, or whether it is saved. */
  detail: ReactNode;
  /** Said before the score, when something about it isn't sure. */
  above?: ReactNode;
  /** The next steps. */
  children: ReactNode;
  answers: Answered[];
  /** Said instead of an empty list. */
  noAnswers?: ReactNode;
  /** Move to the score, because it took the place of the last question. */
  focus?: boolean;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!focus) return;
    document.getElementById('root')?.scrollTo({ top: 0, behavior: 'instant' });
    heading.current?.focus({ preventScroll: true });
  }, [focus]);
  return (
    <LearnerPageShell>
      <LearnerPageHeader title={title} chamorroTitle={chamorroTitle} subtitle={subtitle} backTo={backTo} backLabel={backLabel} onBack={onBack} maxWidthClassName={WIDE} />
      <main className={`mx-auto grid gap-10 px-4 py-6 short:!py-3 lg:grid-cols-[1fr_1.3fr] lg:gap-16 lg:py-10 ${WIDE}`}>
        {above && <div className="-mb-8 lg:col-span-2 lg:-mb-12">{above}</div>}
        <div className="min-w-0 text-center lg:sticky lg:top-24 lg:self-start">
          <div aria-hidden="true">{total ? <Bloom petals={petalsFor(right, total)} className={picture} /> : <Spot name="quiz" className={picture} />}</div>
          <h2 ref={heading} tabIndex={-1} className="mt-2 text-balance text-3xl font-extrabold tracking-tight focus:outline-none bigtext:text-[min(1.875rem,10.7vw)]">{total ? `${right} out of ${total} correct` : 'No score this time'}</h2>
          {detail}
          <div className="mx-auto mt-5 max-w-xl space-y-3">{children}</div>
        </div>
        <div className="min-w-0">
          <h2 className="sr-only">Your answers</h2>
          {answers.length ? <AnswerList answers={answers} /> : noAnswers}
        </div>
      </main>
    </LearnerPageShell>
  );
}
