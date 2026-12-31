import { useEffect, useRef, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import type { HeardWord } from '../../data/listeningWords';
import type { GameRun } from '../../hooks/useGameRun';
import { getLearningGameReturn, readLearningGameContext } from '../../lib/lessonPractice';
import { Bloom } from '../day/DayScenes';
import '../day/day.css';
import { WIDE } from '../LearnerPage';
import { PronunciationButton } from '../PronunciationButton';
import { mainAction, thirdAction } from '../study/DeckFinished';
import { GameSaveStatus } from './GameSaveStatus';
import { WordArt } from './WordArt';

/** How a game went, what can be done next, and its words to hear once more. */
export function GameEnd({ title, detail, petals, words = [], aside, run, again = 'Play again', onAgain, children }: {
  title: string;
  detail: ReactNode;
  petals: number;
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
  const back = getLearningGameReturn(readLearningGameContext(useLocation().search));
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, []);
  return (
    <main className={`mx-auto grid gap-8 px-4 py-6 short:!py-3 lg:py-10 ${words.length || aside ? `lg:grid-cols-[1fr_1.1fr] lg:gap-16 ${WIDE}` : 'max-w-xl'}`}>
      <div className="min-w-0 text-center">
        <div aria-hidden="true"><Bloom petals={petals} className="mx-auto !h-36 !w-36 bigtext:!h-24 bigtext:!w-24 short:!h-20 short:!w-20" /></div>
        <h2 ref={heading} tabIndex={-1} className="mt-2 text-3xl font-extrabold tracking-tight focus:outline-none">{title}</h2>
        <div className="mt-1 text-lg">{detail}</div>
        {run.save && <div className="min-h-9"><GameSaveStatus mutation={run.save} /></div>}
        <div className="mx-auto mt-4 max-w-xl space-y-3">
          <button type="button" onClick={onAgain} disabled={run.unresolved || run.startStatus.pending} className={mainAction}><RotateCcw className="h-6 w-6" aria-hidden="true" /> {again}</button>
          {children}
          <Link to={back.to} replace className={thirdAction}>{back.label === 'Back to games' ? 'More games' : back.label}</Link>
          <p className="min-h-6 text-center text-base text-muted">{run.allowance}</p>
        </div>
      </div>
      {aside && <div className="min-w-0">{aside}</div>}
      {words.length > 0 && (
        <section aria-labelledby="game-words" className="min-w-0">
          <h2 id="game-words" className="text-xl font-bold">Words to hear again</h2>
          <ul className="mt-2 divide-y divide-cream-300 dark:divide-brown-700">
            {words.map(word => (
              <li key={word.chamorro} className="flex items-center gap-4 py-3">
                <WordArt word={word} className="!h-14 !w-14 flex-none" />
                <span className="min-w-0 flex-1"><span lang="ch" className="block break-words font-chamorro text-xl font-semibold leading-tight">{word.chamorro}</span> <span className="block text-base text-muted">{word.english}</span></span>
                <PronunciationButton text={word.chamorro} label="Hear it" />
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
