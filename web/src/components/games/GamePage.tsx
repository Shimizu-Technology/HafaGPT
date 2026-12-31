import './games.css';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { Trophy, type LucideIcon } from 'lucide-react';
import { LearnerPageHeader, LearnerPageShell } from '../LearnerPage';
import { TTSDisclaimer } from '../TTSDisclaimer';
import { getLearningGameReturn, readLearningGameContext } from '../../lib/lessonPractice';

interface GamePageProps {
  children: ReactNode;
  guard?: { dialog: ReactNode };
  startStatus?: { pending: boolean; error: string | null };
  stage?: string;
  /** The page is as tall as the screen, and its content fills it. */
  fit?: boolean;
}

export function GamePage({ children, guard, startStatus, stage, fit = false }: GamePageProps) {
  const pageRef = useRef<HTMLDivElement>(null);
  const previousStage = useRef(stage);
  useLayoutEffect(() => {
    const previous = previousStage.current;
    previousStage.current = stage;
    if (stage === previous || !['playing', 'complete', 'won', 'lost'].includes(stage || '')) return;
    const heading = pageRef.current?.querySelector('h1');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
    document.getElementById('root')?.scrollTo({ top: 0, behavior: 'instant' });
  }, [stage]);
  return <div ref={pageRef} className="game-page"><LearnerPageShell className={fit ? 'flex min-h-[100svh] flex-col !pb-0 sm:min-h-[calc(100svh-57px)] short:!min-h-[100svh] lg:min-h-0' : ''}>
    {startStatus?.pending && <p role="status" className="animate-fade-in fixed bottom-[calc(env(safe-area-inset-bottom)+1rem)] left-1/2 z-40 -translate-x-1/2 rounded-full bg-brown-900 px-4 py-2 text-sm font-semibold text-white shadow-lg dark:bg-brown-700">Starting your round…</p>}
    {startStatus?.error && <p role="alert" className="mx-auto max-w-2xl rounded-xl bg-amber-50 p-4 text-amber-900 dark:bg-amber-950 dark:text-amber-100">{startStatus.error}</p>}
    {children}{guard?.dialog}</LearnerPageShell></div>;
}

interface GamePageHeaderProps {
  title: string;
  subtitle: string;
  icon: LucideIcon;
  hasSpeech?: boolean;
  trailing?: ReactNode;
  onBack?: () => void;
  below?: ReactNode;
  maxWidthClassName?: string;
}

export function GamePageHeader({ title, subtitle, icon, hasSpeech = false, trailing, onBack, below, maxWidthClassName = 'max-w-2xl' }: GamePageHeaderProps) {
  const location = useLocation();
  const gameReturn = getLearningGameReturn(readLearningGameContext(location.search));
  const trailingContent = hasSpeech || trailing ? (
    <div className="flex items-center gap-1">
      {hasSpeech && <TTSDisclaimer variant="tooltip" />}
      {trailing}
    </div>
  ) : undefined;

  return (
    <LearnerPageHeader
      title={title}
      subtitle={subtitle}
      icon={icon}
      backTo={gameReturn.to}
      backLabel={gameReturn.label}
      onBack={onBack}
      maxWidthClassName={maxWidthClassName}
      below={below}
      trailing={trailingContent}
    />
  );
}

interface GameProgressProps {
  current: number;
  total: number;
  score: number;
  streak?: number;
}

export function GameProgress({ current, total, score, streak = 0 }: GameProgressProps) {
  const progress = total > 0 ? Math.min(100, Math.max(0, (current / total) * 100)) : 0;

  return (
    <section className="mb-6" aria-label={`Round ${current} of ${total}. Score ${score}.`}>
      <div className="mb-2 flex items-center justify-between gap-3 text-sm">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-brown-700 dark:text-cream-200">Round {current} of {total}</span>
          {streak >= 2 && (
            <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-bold text-orange-700 dark:bg-orange-950/50 dark:text-orange-300">
              {streak} in a row
            </span>
          )}
        </div>
        <span className="flex items-center gap-1 font-bold text-brown-950 dark:text-cream-100">
          <Trophy className="h-4 w-4 text-amber-500" aria-hidden="true" /> {score}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-cream-200 dark:bg-brown-700">
        <div className="h-full rounded-full bg-action transition-transform" style={{ width: '100%', transformOrigin: 'left', transform: `scaleX(${(progress) / 100})` }} />
      </div>
    </section>
  );
}
