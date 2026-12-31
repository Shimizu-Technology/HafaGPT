import type { KeyboardEvent } from 'react';
import { TRIES, type Cell } from '../../lib/wordle';
import { MARK_STYLE, WORDLE_FEEDBACK } from './wordleFeedback';

/** The six rows. The one being written is a text field too, for a device's own keyboard and for dictation. */
export function WordleBoard({ guesses, typed, letters, over, onType, onEnter }: {
  guesses: Cell[][];
  typed: string;
  letters: number;
  over: boolean;
  onType: (text: string) => void;
  onEnter: () => void;
}) {
  const enter = (event: KeyboardEvent) => { if (event.repeat && event.key === 'Enter') event.preventDefault(); };
  return (
    <div className="wordle-board" style={{ maxWidth: `${letters * 4}rem` }}>
      {Array.from({ length: TRIES }, (_, row) => {
        const writing = !over && row === guesses.length;
        return (
          <div key={row} className="flex min-h-0 gap-1.5">
            {Array.from({ length: letters }, (_, at) => {
              const cell = guesses[row]?.[at];
              const letter = cell?.letter ?? (writing ? typed[at] ?? '' : '');
              const { label, mark } = WORDLE_FEEDBACK[cell?.state ?? 'empty'];
              return (
                <div key={at} role="img" aria-label={`Row ${row + 1}, position ${at + 1}: ${letter || 'blank'}, ${label}`}
                  className={`flex min-w-0 flex-1 flex-col items-center justify-center rounded-lg border-2 font-bold leading-none ${cell ? MARK_STYLE[cell.state] : letter ? 'border-brown-500' : writing ? 'border-brown-400' : 'border-cream-300 dark:border-brown-700'}`}>
                  <span aria-hidden="true">{letter}</span>
                  {mark && <span aria-hidden="true" className="text-[.65em] leading-none">{mark}</span>}
                </div>
              );
            })}
          </div>
        );
      })}
      {!over && ( // One field for all rows, so a phone's keyboard stays open from row to row
        <form onSubmit={event => { event.preventDefault(); onEnter(); }} className="absolute inset-x-0" style={{ top: `calc((100% + .375rem) / ${TRIES} * ${guesses.length})`, height: `calc((100% + .375rem) / ${TRIES} - .375rem)` }}>
          <input aria-label="Type your guess" type="text" autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} enterKeyHint="go" value={typed}
            onKeyDown={enter} onChange={event => onType(event.target.value)} className="h-full w-full cursor-pointer rounded-lg bg-transparent text-base text-transparent caret-transparent selection:bg-transparent" />
        </form>
      )}
    </div>
  );
}
