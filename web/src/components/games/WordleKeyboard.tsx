import { memo } from 'react';
import { CornerDownLeft, Delete } from 'lucide-react';
import { WORDLE_KEYBOARD_ROWS } from '../../lib/gameLetters';
import type { Mark } from '../../lib/wordle';
import { MARK_STYLE, WORDLE_FEEDBACK } from './wordleFeedback';

interface WordleKeyboardProps {
  onLetter: (letter: string) => void;
  onEnter: () => void;
  onDelete: () => void;
  marks: Partial<Record<string, Mark>>;
}

const KEY = 'flex h-12 min-w-0 flex-col items-center justify-center rounded-lg border-2 text-lg font-bold leading-none bigtext:text-[min(1.125rem,6.2vw)] short:h-11 lg:h-14 lg:text-xl';

/** The letters in the order of a phone's keyboard, with å, ñ and the glottal stop. A tried letter shows its best mark. */
export const WordleKeyboard = memo(function WordleKeyboard({ onLetter, onEnter, onDelete, marks }: WordleKeyboardProps) {
  return (
    <div role="group" aria-label="Letters" className="mx-auto flex w-full max-w-xl flex-col gap-1 lg:gap-1.5">
      {WORDLE_KEYBOARD_ROWS.map((row, at) => (
        <div key={at} className="flex gap-[3px] lg:gap-1.5">
          {at === 2 && <button type="button" onClick={onEnter} aria-label="Submit guess" className={`${KEY} flex-[1.6] border-action bg-action text-white`}><CornerDownLeft className="h-5 w-5" aria-hidden="true" /></button>}
          {row.map(letter => {
            const mark = marks[letter];
            const { label, mark: sign } = WORDLE_FEEDBACK[mark ?? 'unused'];
            return (
              <button key={letter} type="button" onClick={() => onLetter(letter)} aria-label={`${letter}, ${label}`} className={`${KEY} flex-1 ${mark ? MARK_STYLE[mark] : 'border-cream-300 bg-surface dark:border-brown-700'}`}>
                <span aria-hidden="true">{letter}</span>{sign && <span aria-hidden="true" className="text-xs leading-none">{sign}</span>}
              </button>
            );
          })}
          {at === 2 && <button type="button" onClick={onDelete} aria-label="Delete letter" className={`${KEY} flex-[1.6] border-cream-300 bg-cream-100 dark:border-brown-700 dark:bg-brown-800`}><Delete className="h-5 w-5" aria-hidden="true" /></button>}
        </div>
      ))}
    </div>
  );
});
