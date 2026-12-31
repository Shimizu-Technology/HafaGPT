import { DAY_MOMENTS, EVERYDAY_PHRASES, type DayWord } from './day';

/** Short sourced phrases with a recording. The dictionary has words only, so its search looks here too. */
export const SAY_IT: (DayWord & { soundKey: string })[] = [
  ...DAY_MOMENTS.map(({ phrase }) => ({ ...phrase, soundKey: phrase.chamorro })),
  ...EVERYDAY_PHRASES,
];

/** Lowercase words without marks, so "mannge" finds "Månnge'" and "lets go" finds "Let's go". */
const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f'’`]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** The words around a phrase when someone asks for it: "how do you say thank you in Chamorro". */
const BEFORE = /^(?:how (?:do (?:you|i|we)|can i|to) say|how would (?:you|i) say|what is|whats|what does|translate|say) /;
const AFTER = / (?:in (?:chamorro|chamoru)|mean)$/;

/** Shorter than this, a word has to match whole: "no" is not the start of "noches". */
const PARTIAL_LENGTH = 4;

/** Phrases that hold every word asked for, in order. The last word may be unfinished once it is long enough. */
export function findPhrases(query: string) {
  const asked = plain(query).replace(BEFORE, '').replace(AFTER, '').split(' ');
  if (asked.join('').length < 2) return [];
  const last = asked.length - 1;
  const matches = (word: string, index: number) => word === asked[index]
    || (index === last && asked[index].length >= PARTIAL_LENGTH && word.startsWith(asked[index]));
  return SAY_IT.filter(({ chamorro, english }) => [chamorro, english].some(text => {
    const words = plain(text).split(' ');
    return words.some((_, start) => start + asked.length <= words.length && asked.every((__, index) => matches(words[start + index], index)));
  }));
}
