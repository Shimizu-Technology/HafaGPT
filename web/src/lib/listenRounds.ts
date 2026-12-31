export interface Round<T> { word: T; options: T[] }

export function shuffle<T>(items: readonly T[]): T[] {
  const mixed = [...items];
  for (let at = mixed.length - 1; at > 0; at--) {
    const other = Math.floor(Math.random() * (at + 1));
    [mixed[at], mixed[other]] = [mixed[other], mixed[at]];
  }
  return mixed;
}

/** One question: the word that is played, among three others. */
export const askFor = <T,>(word: T, words: readonly T[]): Round<T> => ({ word, options: shuffle([word, ...shuffle(words.filter(other => other !== word)).slice(0, 3)]) });

/** Every word comes once before one comes again, and never twice in a row. */
export function dealRounds<T>(words: readonly T[], count: number, ask = (word: T) => askFor(word, words)): Round<T>[] {
  const asked: T[] = [];
  while (asked.length < count) {
    const next = shuffle(words);
    if (next[0] === asked[asked.length - 1]) next.push(next.shift()!);
    asked.push(...next);
  }
  return asked.slice(0, count).map(ask);
}
