import { useEffect, useRef, type ReactNode } from 'react';
import { ArrowRight, RotateCcw } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import type { HeardWord } from '../../data/listeningWords';
import type { GameRun } from '../../hooks/useGameRun';
import { useTodaySessionProgress } from '../../hooks/useTodaySession';
import { getTopic } from '../../data/learningPath';
import { gamePetals, petalRule, type Round } from '../../lib/gamePetals';
import { getLearningGameReturn, readLearningGameContext, type LearningGameReturn } from '../../lib/lessonPractice';
import { activityStep, nextTodayActivity, withTodayStep } from '../../lib/todaySession';
import { Bloom } from '../day/DayScenes';
import '../day/day.css';
import { WIDE } from '../LearnerPage';
import { mainAction, secondAction, thirdAction } from '../study/DeckFinished';
import { GameSaveStatus } from './GameSaveStatus';
import { WordsToHear } from './WordsToHear';

/** The plan's next step, with the way back to the plan under it. */
function NextInPlan({ back, canPlay }: { back: LearningGameReturn; canPlay: boolean }) {
  const { session } = useTodaySessionProgress();
  const next = nextTodayActivity(session, useLocation().pathname, canPlay);
  const lesson = next?.kind === 'lesson' ? getTopic(next.id.replace(/^lesson-/, '')) : undefined;
  return (
    <>
      {next && <Link to={withTodayStep(next.to, activityStep(next))} replace className={mainAction}>{lesson ? `Continue to ${lesson.title}` : next.title} <ArrowRight className="h-5 w-5 flex-none" aria-hidden="true" /></Link>}
      <Link to={back.to} replace className={next ? secondAction : mainAction}>{back.label}</Link>
    </>
  );
}

/** How a game went, what can be done next, and its words to hear once more. Started from the day's plan, the plan's next step comes first. */
export function GameEnd({ title, detail, round, words = [], aside, run, again = 'Play again', onAgain, children }: {
  title: string;
  detail: ReactNode;
  /** What the petals are counted from, as it is saved. */
  round: Round;
  words?: HeardWord[];
  /** Beside the score, instead of words. */
  aside?: ReactNode;
  run: GameRun;
  /** The main button, when it does something else than the same again. */
  again?: string;
  onAgain: () => void;
  /** Between "Play again" and the way out. */
  children?: ReactNode;
}) {
  const context = readLearningGameContext(useLocation().search);
  const back = getLearningGameReturn(context);
  const planned = context?.source === 'today';
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  return (
    <main className={`mx-auto grid gap-8 px-4 py-6 short:!py-3 lg:py-10 ${words.length || aside ? `lg:grid-cols-[1fr_1.1fr] lg:gap-16 ${WIDE}` : 'max-w-xl'}`}>
      <div className="min-w-0 text-center">
        <div aria-hidden="true"><Bloom petals={gamePetals(round) ?? 0} className="mx-auto !h-36 !w-36 bigtext:!h-24 bigtext:!w-24 short:!h-20 short:!w-20" /></div>
        <h2 ref={heading} tabIndex={-1} className="mt-2 text-3xl font-extrabold tracking-tight focus:outline-none">{title}</h2>
        <div className="mt-1 text-lg">{detail}</div>
        <p className="mt-1 text-base text-muted">{petalRule(round)}</p>
        {run.save && <div className="min-h-9"><GameSaveStatus mutation={run.save} /></div>}
        <div className="mx-auto mt-4 max-w-xl space-y-3">
          {run.noneLeft && <p className="text-base">{run.allowance}</p>}
          {planned && <NextInPlan back={back} canPlay={!run.noneLeft} />}
          {run.noneLeft
            ? <Link to="/stories" className={planned ? secondAction : mainAction}>Read a free story <ArrowRight className="h-5 w-5" aria-hidden="true" /></Link>
            : <button type="button" onClick={onAgain} disabled={run.unresolved || run.startStatus.pending} className={planned ? secondAction : mainAction}><RotateCcw className="h-6 w-6" aria-hidden="true" /> {again}</button>}
          {children}
          {!planned && <Link to={back.to} replace className={thirdAction}>{back.label === 'Back to games' ? 'More games' : back.label}</Link>}
          <p className="min-h-6 text-center text-base text-muted">{run.noneLeft ? <Link to="/pricing" className="text-link">Play without a limit</Link> : run.allowance}</p>
        </div>
      </div>
      {aside && <div className="min-w-0">{aside}</div>}
      {words.length > 0 && <WordsToHear title="Words to hear again" words={words} />}
    </main>
  );
}
