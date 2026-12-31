import { DAY_MOMENTS, EVERYDAY_PHRASES, type DayWord } from './day';

/** Short sourced phrases with a recording. The dictionary has words only, so its search looks here too. */
export const SAY_IT: (DayWord & { soundKey: string })[] = [
  ...DAY_MOMENTS.map(({ phrase }) => ({ ...phrase, soundKey: phrase.chamorro })),
  ...EVERYDAY_PHRASES,
];

/** Lowercase words without marks, so "mannge" finds "Månnge'" and "lets go" finds "Let's go". */
const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f'’`]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Phrases that hold the whole search ("thank"), or that sit whole inside it ("how do you say thank you"). */
export function findPhrases(query: string) {
  const asked = plain(query);
  if (asked.length < 2) return [];
  return SAY_IT.filter(({ chamorro, english }) => [chamorro, english].some(text => {
    const phrase = plain(text);
    return ` ${phrase}`.includes(` ${asked}`) || (phrase.includes(' ') && ` ${asked} `.includes(` ${phrase} `));
  }));
}
