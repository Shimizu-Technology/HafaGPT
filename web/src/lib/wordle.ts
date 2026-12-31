import { WORDLE_WORDS, type WordleWord } from '../data/wordleWords';

export const TRIES = 6;
export type Mark = 'correct' | 'present' | 'absent';
export interface Cell { letter: string; state: Mark }
export type Level = 'easy' | 'medium' | 'hard';
export const LEVEL_LETTERS: Record<Level, 4 | 5 | 6> = { easy: 4, medium: 5, hard: 6 };
export const LEVELS = Object.keys(LEVEL_LETTERS) as Level[];

/** A round as it is kept on the device, so it can go on after a break. */
export interface WordleRound {
  targetWord: WordleWord;
  guesses: Cell[][];
  currentGuess: string;
  gameMode: 'daily' | 'practice';
  difficulty: Level;
  wordMode: 'beginner' | 'challenge';
  category: string;
  /** The day whose word this is, for the word of the day. */
  dailyKey: string;
  clientAttemptId?: string;
}

const guamDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Pacific/Guam', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

/** Today in Guam: its word, the same for everyone, and the key that says it was played. */
export function today(): { dailyKey: string; word: WordleWord } {
  const day = guamDay();
  const date = new Date(`${day}T00:00:00Z`);
  const dayOfYear = Math.floor((date.getTime() - Date.UTC(date.getUTCFullYear(), 0, 0)) / 86_400_000);
  return { dailyKey: `wordle-daily-${day}`, word: WORDLE_WORDS[5][dayOfYear % WORDLE_WORDS[5].length] };
}

/** How close a guess is. A letter gets no more marks than the word has of it, and right spots go first. */
export function check(guess: string, target: string): Cell[] {
  const left = [...target].filter((letter, at) => letter !== guess[at]);
  return [...guess].map((letter, at) => {
    if (letter === target[at]) return { letter, state: 'correct' };
    const found = left.indexOf(letter);
    if (found < 0) return { letter, state: 'absent' };
    left.splice(found, 1);
    return { letter, state: 'present' };
  });
}

/** The best mark each letter has had, for the keyboard. */
export function letterMarks(guesses: Cell[][]): Partial<Record<string, Mark>> {
  const best: Partial<Record<string, Mark>> = {};
  const order: Mark[] = ['absent', 'present', 'correct'];
  for (const { letter, state } of guesses.flat()) if (order.indexOf(state) > order.indexOf(best[letter]!)) best[letter] = state;
  return best;
}

const ATTEMPT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isCell = (cell: Cell) => typeof cell?.letter === 'string' && cell.letter.length === 1 && ['correct', 'present', 'absent'].includes(cell.state);

/** The round a device kept, or null when there is none to go on with. Yesterday's word of the day is over. */
export function keptRound(raw: string | null): WordleRound | null {
  if (!raw) return null;
  try {
    const kept = JSON.parse(raw) as WordleRound;
    const { word, meaning } = kept.targetWord;
    const letters = word.length;
    if (typeof word !== 'string' || typeof meaning !== 'string' || !Object.values(LEVEL_LETTERS).includes(letters as 4)
      || !Array.isArray(kept.guesses) || kept.guesses.length >= TRIES || !kept.guesses.every(row => Array.isArray(row) && row.length === letters && row.every(isCell))
      || typeof kept.currentGuess !== 'string' || kept.currentGuess.length > letters
      || !['practice', 'daily'].includes(kept.gameMode) || (kept.gameMode === 'daily' && kept.dailyKey !== today().dailyKey)) return null;
    return {
      ...kept,
      dailyKey: kept.gameMode === 'daily' ? kept.dailyKey : '',
      difficulty: LEVELS.includes(kept.difficulty) ? kept.difficulty : 'medium',
      wordMode: kept.wordMode === 'challenge' ? 'challenge' : 'beginner',
      category: typeof kept.category === 'string' && /^[a-z0-9-]{1,80}$/.test(kept.category) ? kept.category : 'greetings',
      clientAttemptId: ATTEMPT_ID.test(kept.clientAttemptId ?? '') ? kept.clientAttemptId : undefined,
    };
  } catch {
    return null; // Something else was kept there. It must not stand in the way of a new round.
  }
}

export const isWon = ({ guesses }: Pick<WordleRound, 'guesses'>) => guesses.length > 0 && guesses[guesses.length - 1].every(cell => cell.state === 'correct');
export const wordleScore = (won: boolean, tries: number) => (won ? (TRIES - tries + 1) * 100 : 0);
export const wordleStars = (won: boolean, tries: number) => (!won ? 0 : tries <= 3 ? 3 : tries <= 5 ? 2 : 1);

const SQUARES: Record<Mark, string> = { correct: '🟩', present: '🟨', absent: '⬜' };
/** What someone shares: how it went, without the word. */
export const shareText = ({ guesses, gameMode }: WordleRound) =>
  `HåfaGPT Wordle ${gameMode === 'daily' ? '(Daily)' : ''}\n${guesses.length}/${TRIES}\n\n${guesses.map(row => row.map(cell => SQUARES[cell.state]).join('')).join('\n')}`;
