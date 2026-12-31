import type { GameWords } from '../../hooks/useGameWords';
import { Choice } from './GameStart';

/** Our own everyday words, or the dictionary's. */
export function WordSourceChoice({ words: { source, setSource } }: { words: Pick<GameWords, 'source' | 'setSource'> }) {
  return (
    <ul className="mt-2 grid grid-cols-2 gap-2" aria-label="Which words">
      <li><Choice chosen={source === 'beginner'} onChoose={() => setSource('beginner')} className="min-h-14">Everyday words</Choice></li>
      <li><Choice chosen={source === 'challenge'} onChoose={() => setSource('challenge')} className="min-h-14">Dictionary words</Choice></li>
    </ul>
  );
}
