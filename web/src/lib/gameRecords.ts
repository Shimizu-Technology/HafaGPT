import { games } from '../data/gameCatalog';

/** The page of each game, by the name its results are saved under. */
const PAGES: Record<string, string> = {
  chamorro_wordle: 'wordle', color_touch: 'color-touch', cultural_trivia: 'trivia', falling_words: 'falling', hangman: 'hangman', memory_match: 'memory',
  number_tap: 'number-tap', picture_pairs: 'picture-pairs', simon_says: 'simon-says', sound_match: 'sound-match', word_catch: 'catch', word_scramble: 'scramble',
};

/** The game a saved result belongs to. A name we don't know still reads as words, and leads to all games. */
export function savedGame(gameType: string): { to: string; title: string } {
  const game = PAGES[gameType] && games.find(({ to }) => to === `/games/${PAGES[gameType]}`);
  return game || { to: '/games', title: gameType.replace(/_/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase()) };
}

/** Every game with saved results, by name. */
export const SAVED_GAMES = Object.keys(PAGES).map(type => ({ type, title: savedGame(type).title })).sort((a, b) => a.title.localeCompare(b.title));

const count = (many: number, one: string, more = `${one}s`) => `${many} ${many === 1 ? one : more}`;

/** What happened in a round. `moves` and `pairs` mean something else in each game, so each says it in its own words. */
export function roundInWords({ game_type, moves, pairs }: { game_type: string; moves?: number | null; pairs?: number | null }): string {
  switch (game_type) {
    case 'memory_match': return moves && pairs ? `${count(pairs, 'pair')} in ${count(moves, 'turn')}` : '';
    case 'picture_pairs': return !moves ? '' : pairs ? `${count(pairs, 'pair')} in ${count(moves, 'turn')}` : `Done in ${count(moves, 'turn')}`;
    case 'chamorro_wordle': return pairs === 0 ? 'Not found this time' : pairs && moves ? `Found in ${count(moves, 'try', 'tries')}` : '';
    case 'word_scramble': case 'hangman': return pairs != null ? `${count(pairs, 'word')} right` : '';
    case 'falling_words': return moves != null ? `${count(moves, 'word')} right${pairs ? `, up to level ${pairs}` : ''}` : '';
    case 'word_catch': return moves != null ? `${count(moves, 'word')} caught${pairs && pairs > 1 ? `, ${pairs} in a row at best` : ''}` : '';
    case 'cultural_trivia': return pairs != null ? `${count(pairs, 'answer')} right` : '';
    // The listening games.
    default: return pairs != null && moves ? `${pairs} of ${moves} right` : '';
  }
}

/** The games that ask for a level. The others save one that nobody chose, and so does Trivia without a time limit. */
const LEVELED = new Set(['memory_match', 'picture_pairs', 'falling_words', 'word_catch', 'cultural_trivia']);
const LEVELS: Record<string, string> = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
export const roundLevel = ({ game_type, difficulty, mode }: { game_type: string; difficulty?: string | null; mode?: string | null }): string => (LEVELED.has(game_type) && !(game_type === 'cultural_trivia' && mode !== 'challenge') && LEVELS[difficulty ?? '']) || '';
