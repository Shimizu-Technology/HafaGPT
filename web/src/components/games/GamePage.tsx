import './games.css';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import type { LucideIcon } from 'lucide-react';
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
  return <div ref={pageRef} className="game-page"><LearnerPageShell className={fit ? 'flex min-h-[100svh] flex-col !pb-0 sm:min-h-[calc(100svh-var(--top-menu))] short:!min-h-[100svh] lg:min-h-0' : ''}>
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
