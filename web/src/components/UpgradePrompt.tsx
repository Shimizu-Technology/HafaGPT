import { useRef } from 'react';
import { ArrowRight, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useModalAccessibility } from '../hooks/useModalAccessibility';
import { FREE_TIER_LIMITS } from '../lib/planConfig';
import { Spot, type SpotName } from './SpotArt';
import { mainAction, secondAction } from './study/DeckFinished';

const FEATURES: Record<'chat' | 'game' | 'quiz', { spot: SpotName; many: string }> = {
  chat: { spot: 'speech', many: 'messages to the tutor' },
  game: { spot: 'games', many: 'games' },
  quiz: { spot: 'quiz', many: 'quizzes' },
};

/** Today's free ones are used up: when they come back, something free to do now, and the plans last. */
export function UpgradePrompt({ feature, onClose, usageLimit }: { feature: keyof typeof FEATURES; onClose: () => void; usageLimit?: number }) {
  const { spot, many } = FEATURES[feature];
  const limit = usageLimit ?? FREE_TIER_LIMITS[feature];
  const dialog = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  useModalAccessibility({ isOpen: true, onClose, dialogRef: dialog, initialFocusRef: close, restoreFallback: true });

  return (
    <div role="presentation" onClick={onClose} className="fixed inset-0 z-[100] flex animate-fade-in items-center justify-center bg-black/60 p-4">
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="limit-title" tabIndex={-1} onClick={event => event.stopPropagation()}
        className="relative max-h-[calc(100dvh-2rem)] w-full max-w-md animate-scale-in overflow-y-auto overscroll-y-contain rounded-3xl bg-surface p-5 text-center text-ink shadow-xl sm:p-6">
        <button ref={close} type="button" onClick={onClose} aria-label="Close" className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-full text-muted hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-role">
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
        <Spot name={spot} className="mx-auto !h-24 !w-24 bigtext:!h-16 bigtext:!w-16 short:!h-14 short:!w-14" />
        <h2 id="limit-title" className="mt-2 text-balance text-2xl font-extrabold leading-tight tracking-tight bigtext:text-[min(1.5rem,10vw)]">That’s all for today</h2>
        <p className="mt-1 text-lg">You have used today’s {limit} free {many}. You get {limit} more at midnight, Guam time.</p>
        <div className="mt-5 space-y-3">
          <Link to="/stories" onClick={onClose} className={mainAction}>Read a free story <ArrowRight className="h-5 w-5" aria-hidden="true" /></Link>
          <button type="button" onClick={onClose} className={secondAction}>Not now</button>
        </div>
        <p className="mt-3 text-base text-muted">Premium has no daily limits. <Link to="/pricing" onClick={onClose} className="inline-flex min-h-11 items-center font-semibold text-coral-700 underline underline-offset-4">See the plans</Link></p>
      </div>
    </div>
  );
}

export default UpgradePrompt;
