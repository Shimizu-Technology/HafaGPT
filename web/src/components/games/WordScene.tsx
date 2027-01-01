import { useEffect, useRef, type ReactNode, type Ref } from 'react';
import { Pause, Play } from 'lucide-react';
import { Button } from '../Button';
import { Hearts } from './Hearts';

/** Sky and sand, where the words of a game move or stand still. The sand says how it goes and keeps the hearts. */
export function WordScene({ sky, line, hearts, of, paused, onResume, className = '', children }: {
  sky?: Ref<HTMLDivElement>;
  line: string;
  hearts: number;
  of: number;
  paused: boolean;
  onResume: () => void;
  /** Where the words stand in the sky. */
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className="fall-scene relative flex min-w-0 flex-col rounded-3xl bg-teal-100 dark:bg-teal-900/50">
      <div ref={sky} tabIndex={-1} aria-hidden={paused || undefined} className={`relative flex min-h-0 flex-1 justify-center px-3 focus:outline-none ${className}`}>
        <svg className="fall-sky" viewBox="0 0 400 240" preserveAspectRatio="xMidYMin" aria-hidden="true"><path d="M44 74 a18 18 0 0 1 32 -14 a24 24 0 0 1 44 6 a15 15 0 0 1 2 30 H52 a13 13 0 0 1 -8 -22 Z M284 44 a13 13 0 0 1 24 -10 a18 18 0 0 1 33 5 a11 11 0 0 1 1 22 H290 a10 10 0 0 1 -6 -17 Z" /></svg>
        <svg className="fall-shore" viewBox="0 0 400 14" preserveAspectRatio="none" aria-hidden="true"><path d="M0 6 Q100 -2 200 5 T400 3 V14 H0 Z" /></svg>
        {children}
      </div>
      <div className="fall-ground relative flex min-h-14 flex-none items-center justify-between gap-3 px-4 py-2 bigtext:flex-wrap text-brown-950 dark:text-cream-100">
        <p className="line-clamp-2 min-w-0 bigtext:line-clamp-none break-words text-base font-semibold leading-snug">{line}</p>
        <Hearts left={hearts} of={of} />
      </div>
      {paused && <Paused onResume={onResume} className="absolute inset-0 z-10" />}
    </div>
  );
}

/** Stands where the game was, so that a pause isn't extra time to look at it. */
export function Paused({ onResume, className }: { onResume: () => void; className: string }) {
  const resume = useRef<HTMLButtonElement>(null);
  useEffect(() => { resume.current?.focus({ preventScroll: true }); }, []);
  return (
    <div className={`flex flex-col items-center justify-center gap-3 bg-teal-100 dark:bg-teal-950 ${className}`}>
      <p className="text-2xl font-bold">Paused</p>
      <Button ref={resume} size="large" onClick={onResume}>Resume</Button>
    </div>
  );
}

/** In the bar while a round goes on: stop the clock, or end a round that has none. */
export function PauseButton({ paused, onToggle }: { paused: boolean; onToggle: () => void }) {
  const Sign = paused ? Play : Pause;
  return <button type="button" onClick={onToggle} aria-label={paused ? 'Resume game' : 'Pause game'} className="flex h-11 w-11 items-center justify-center rounded-full bg-surface"><Sign className="h-5 w-5" aria-hidden="true" /></button>;
}
export function FinishRoundButton({ onFinish }: { onFinish: () => void }) {
  return <button type="button" onClick={onFinish} aria-label="Finish round" className="min-h-11 rounded-full bg-surface px-4 text-base font-semibold">Finish</button>;
}
