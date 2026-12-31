import { games } from '../data/gameCatalog';

/** The page of each game, by the name its results are saved under. */
const PAGES: Record<string, string> = {
  chamorro_wordle: 'wordle', color_touch: 'color-touch', cultural_trivia: 'trivia', falling_words: 'falling', hangman: 'hangman', memory_match: 'memory',
  number_tap: 'number-tap', picture_pairs: 'picture-pairs', simon_says: 'simon-says', sound_match: 'sound-match', word_catch: 'catch', word_scramble: 'scramble',
};

/** The game a saved result belongs to. A name we don't know still reads as words. */
export function savedGame(gameType: string): { to: string; title: string } {
  const to = `/games/${PAGES[gameType] ?? ''}`;
  return { to, title: games.find(game => game.to === to)?.title ?? gameType.replace(/_/g, ' ').replace(/\b\w/g, letter => letter.toUpperCase()) };
}
