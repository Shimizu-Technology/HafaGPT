/** The Wordle keyboard, with the Chamorro letters. A word that needs any other letter can't be typed. */
export const WORDLE_KEYBOARD_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'Å', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'Ñ', 'C', 'V', 'B', 'N', 'M', "'"],
];

const WORDLE_KEYS = WORDLE_KEYBOARD_ROWS.flat();

/** A phone's keyboard writes the glottal stop as a curly quote. In the games it is always the straight one. */
export const typedLetters = (text: string) => text.toUpperCase().replace(/[‘’ʼʻ`´]/g, "'");

export function canSpell(word: string, letters: readonly string[]): boolean {
  return word.length > 0 && [...word.toUpperCase()].every(letter => letters.includes(letter));
}

/** Words of this length that the Wordle keyboard can type. */
export function wordleWords<T extends { word: string }>(entries: readonly T[], length: number): T[] {
  return entries.filter(entry => entry.word.length === length && canSpell(entry.word, WORDLE_KEYS));
}
