import { DAY_MOMENTS, EVERYDAY_PHRASES, type DayWord } from './day';

/**
 * Short sourced phrases. The dictionary has words only, so its search looks here too.
 * `soundKey` is the recording. A phrase without one says so instead of asking a live voice.
 */
export const SAY_IT: (DayWord & { soundKey?: string })[] = [
  { entryId: 'greetings.hello', chamorro: 'Håfa Adai', english: 'Hello, hi', soundKey: 'Håfa Adai!' },
  // Revised Chamorro-English Dictionary, under "hu": "Hu guaiya håo", I love you.
  { entryId: 'verbs.love_i', chamorro: 'Hu guaiya hao', english: 'I love you', soundKey: 'Hu guaiya hao' },
  // Revised Chamorro-English Dictionary, in the examples under Conchita and Pingki'.
  { entryId: 'greetings.my_name_is', chamorro: "I na'ån-hu si…", english: 'My name is…' },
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

/** On their own these say nothing about which phrase is wanted. */
const SMALL = new Set(['is', 'my', 'you', 'are', 'si', 'hu']);

/** Words that hold a sentence together. Looking one up doesn't help someone who asked for the whole sentence. */
const FILLER = new Set(`a an and any are am at be but by can could did do does for from get give go going got had has have he her hers him his how i id if ill im in is it its
  just let like may me mine my need of off on or our please she should so some than that the their them then there these they this those to too us very want was we were what whats
  when where wheres which who whos whose why will with would you your yours`.split(/\s+/));

/** The word to look up from a sentence the dictionary doesn't have: "where is the bathroom" gives "bathroom". */
export function mainWord(query: string) {
  const words = query.trim().split(/\s+/).map(word => word.replace(/^[^\p{L}'’]+|[^\p{L}'’]+$/gu, '')).filter(Boolean);
  if (words.length < 2) return undefined;
  return words.reverse().find(word => word.length > 2 && !FILLER.has(plain(word)));
}

/** Phrases that hold every word asked for, in order. The last word may be unfinished once it is long enough. */
export function findPhrases(query: string) {
  const asked = plain(query).replace(BEFORE, '').replace(AFTER, '').split(' ');
  if (asked.join('').length < 2 || (asked.length === 1 && SMALL.has(asked[0]))) return [];
  const last = asked.length - 1;
  const matches = (word: string, index: number) => word === asked[index]
    || (index === last && asked[index].length >= PARTIAL_LENGTH && word.startsWith(asked[index]));
  return SAY_IT.filter(({ chamorro, english }) => [chamorro, english].some(text => {
    const words = plain(text).split(' ');
    return words.some((_, start) => start + asked.length <= words.length && asked.every((__, index) => matches(words[start + index], index)));
  }));
}
