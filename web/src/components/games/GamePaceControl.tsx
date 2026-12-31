import { Choice } from './GameStart';

interface Props {
  pace: 'relaxed' | 'challenge';
  setPace: (pace: 'relaxed' | 'challenge') => void;
  reduced: boolean;
  /** What "Fast" does in this game. */
  fast: string;
}

/** Take your time, or play against it. */
export function GamePaceControl({ pace, setPace, reduced, fast }: Props) {
  return (
    <>
      <ul className="mt-2 grid grid-cols-2 gap-2" aria-label="How fast">
        <li><Choice chosen={pace === 'relaxed'} onChoose={() => setPace('relaxed')} className="min-h-14">Relaxed <span className="text-sm font-normal">Take your time</span></Choice></li>
        <li><Choice chosen={pace === 'challenge'} disabled={reduced} onChoose={() => setPace('challenge')} className="min-h-14">Fast <span className="text-sm font-normal">{fast}</span></Choice></li>
      </ul>
      {reduced && <p className="mt-2 text-base text-muted">Your device asks for less motion, so this game keeps still.</p>}
    </>
  );
}
