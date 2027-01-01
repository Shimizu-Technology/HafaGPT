import { useEffect, useRef, type ReactNode, type TouchEventHandler } from 'react';
import { LearnerPageHeader, LearnerPageShell, WIDE } from '../LearnerPage';
import { LearnerProgress } from '../LearnerProgress';
import { LessonDock } from '../LessonDock';
import { TTSDisclaimer } from '../TTSDisclaimer';

/** Every page of cards: the card, with the ratings held at the bottom of a phone and beside it on a computer. */
export function StudyPage({ title, subtitle, step, progress, backTo, backLabel, trailing, card, notes, ratings, status, onTouchStart, onTouchEnd }: {
  title: string; subtitle: string;
  /** Which card this is. */
  step: number;
  /** Out of 100. */
  progress: number;
  backTo?: string; backLabel?: string; trailing?: ReactNode;
  card: ReactNode; notes?: ReactNode; ratings: ReactNode;
  /** What just changed, for a screen reader. */
  status: string;
  onTouchStart?: TouchEventHandler; onTouchEnd?: TouchEventHandler;
}) {
  const study = useRef<HTMLDivElement>(null);
  const shown = useRef(step);
  // On another card, bring its top back if the page was scrolled past it.
  useEffect(() => {
    if (shown.current === step) return;
    shown.current = step;
    const bar = document.querySelector('.page-bar')?.getBoundingClientRect().bottom ?? 0;
    if (study.current && study.current.getBoundingClientRect().top < Math.max(0, bar)) document.getElementById('root')?.scrollTo({ top: 0, behavior: 'instant' });
  }, [step]);
  return (
    <LearnerPageShell className="flex min-h-[100svh] flex-col !pb-0">
      <LearnerPageHeader title={title} subtitle={subtitle} backTo={backTo} backLabel={backLabel} trailing={trailing} maxWidthClassName={WIDE}
        below={<div className="short:hidden"><LearnerProgress value={progress} label="Deck progress" /></div>} />
      <main className={`mx-auto flex w-full flex-1 flex-col px-4 pt-4 short:!pt-2 lg:grid lg:flex-none lg:grid-cols-[1.6fr_1fr] lg:gap-12 lg:pb-12 lg:pt-10 ${WIDE}`}>
        <p role="status" className="sr-only">{status}</p>
        <div ref={study} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          {card}
          <TTSDisclaimer variant="inline" className="mt-4" />
          {notes}
        </div>
        <LessonDock beside tall>{ratings}</LessonDock>
      </main>
    </LearnerPageShell>
  );
}
