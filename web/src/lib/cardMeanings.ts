import LIST from '../data/answerWords.json';

/**
 * Two cards clash when a learner could read one's meaning inside the other's: "two" and "the number two",
 * "fish" and "fish soup". Dealing or offering both would make a right answer look wrong.
 *
 * api/api/answer_meanings.py keeps quiz choices apart by the same rule and the same word list. The pairs
 * in src/test/meaningPairs.json are checked by both.
 */

export interface WordCard {
  front: string;
  back: string;
  /** Meanings either dictionary gives this word that the card doesn't show. They keep it from other cards. */
  also_means?: string[];
}

const SMALL_WORDS = new Set(
  "a an the to of in on at by for from with and or as is be it its one's oneself someone something somebody also esp etc e.g i.e used".split(' '),
);
const LABEL = /^(?:noun|verb|adjective|adverb|pronoun|interjection|conjunction|preposition)\. /;
const englishNumbers = new Map<string, number>(Object.entries(LIST.english));
const scales = new Map<string, number>(Object.entries(LIST.scales));
const chamorroNumbers = new Map<string, number>(Object.entries(LIST.chamorro));

/** The text without its case, punctuation or "noun." label. */
function plain(text: string): string {
  return text.trim().toLowerCase().replace(LABEL, '').replace(/’/g, "'")
    .replace(/[^\p{L}\p{N}_' -]/gu, ' ').split(/\s+/).filter(Boolean).join(' ').replace(/^[ '-]+|[ '-]+$/g, '');
}

function spelledNumber(text: string): number | null {
  const words = text.split(/[\s-]+/).filter(word => word && word !== 'and');
  if (!words.length) return null;
  let total = 0;
  let current = 0;
  for (const word of words) {
    const value = /^\d+$/.test(word) ? Number(word) : englishNumbers.get(word);
    const scale = scales.get(word);
    if (value !== undefined) current += value;
    else if (scale !== undefined) {
      current = (current || 1) * scale;
      if (word !== 'hundred') { total += current; current = 0; }
    } else return null;
  }
  return total + current;
}

/** The number a whole meaning stands for ("two hundred", "21", "thousand, one thousand"), or null. */
export function numberValue(meaning: string): number | null {
  const parts = meaning.trim().toLowerCase().split(/\s+/).join(' ').replace(LABEL, '')
    .replace(/^(?:the )?(?:indigenous|ancient) chamorro word for the number /, '')
    .replace(/ \(number\)[^\p{L}\p{N}]*$/u, '')
    .replace(/(\d),(?=\d{3})/g, '$1')
    .replace(/^(?:the )?number /, '')
    .split(/,| or |[()]/).map(part => part.replace(/^[ .!]+|[ .!]+$/g, '')).filter(Boolean);
  const found = new Set(parts.map(spelledNumber));
  return found.size === 1 ? [...found][0] : null;
}

/** The words that carry the meaning, with a plain plural folded: "ribs" and "rib" are one. */
function meaningWords(text: string): Set<string> {
  return new Set(plain(text).split(' ')
    // "good-bye" is good and bye, and also goodbye.
    .flatMap(token => [...token.split('-'), token.replace(/-/g, '')]).map(word => word.replace(/^['-]+|['-]+$/g, ''))
    .filter(word => word && !SMALL_WORDS.has(word))
    .map(word => (word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word)));
}

interface Meaning {
  value: number | null;
  /** The whole text without its leading article. */
  whole: string;
  words: Set<string>;
  /** The words of each short meaning: "go, leave" holds go and leave. */
  parts: { words: string[]; key: string }[];
}

const keyOf = (words: Iterable<string>) => [...words].sort().join(' ');
const read = new Map<string, Meaning>();

/** Reads a meaning once. A game compares every card with every other, many times a minute. */
function readMeaning(text: string): Meaning {
  let meaning = read.get(text);
  if (!meaning) {
    meaning = {
      value: numberValue(text),
      whole: plain(text).replace(/^(?:(?:a|an|the) )+/, ''),
      words: meaningWords(text),
      parts: text.replace(/\([^)]*\)/g, ' ').split(/[;,/.]|--+/).map(part => [...meaningWords(part)])
        .filter(words => words.length > 0).map(words => ({ words, key: keyOf(words) })),
    };
    read.set(text, meaning);
  }
  return meaning;
}

const keptApart = new Set(Object.entries(LIST.apart).flatMap(([word, others]) => others.flatMap(other => {
  const [one, two] = [keyOf(meaningWords(word)), keyOf(meaningWords(other))];
  return [`${one}|${two}`, `${two}|${one}`];
})));
const broadWords = new Set(LIST.broad.map(word => keyOf(meaningWords(word))));

function overlap(first: Meaning, second: Meaning): boolean {
  if (first.value !== null && second.value !== null) return first.value === second.value;
  if (first.whole === second.whole) return true;
  if (first.parts.some(part => part.words.every(word => second.words.has(word)))) return true;
  if (second.parts.some(part => part.words.every(word => first.words.has(word)))) return true;
  return first.parts.some(one => second.parts.some(two => keptApart.has(`${one.key}|${two.key}`)));
}

/** True when one meaning can be read inside the other. Two numbers overlap only when they are equal. */
export function meaningsOverlap(first: string, second: string): boolean {
  return overlap(readMeaning(first), readMeaning(second));
}

/** Each whole meaning on a card: "Eleven; also harness, yoke" holds two. */
function cardMeanings(card: WordCard): Meaning[] {
  const value = chamorroNumbers.get(card.front.trim().toLowerCase());
  return [...card.back.split('; also '), ...(card.also_means ?? []), ...(value === undefined ? [] : [String(value)])].map(readMeaning);
}

export function cardsClash(first: WordCard, second: WordCard): boolean {
  if (first.front.trim().toLowerCase() === second.front.trim().toLowerCase()) return true;
  const others = cardMeanings(second);
  return cardMeanings(first).some(meaning => others.some(other => overlap(meaning, other)));
}

/** "Animal" or "food": a dog is an animal too, so neither is a fair tile or wrong choice beside it. */
const isBroad = (card: WordCard) => cardMeanings(card).some(meaning => meaning.parts.some(part => broadWords.has(part.key)));

/** Adds cards to `kept` up to `limit`: none clashes with another, and none is so broad it covers the rest. */
function addApart<T extends WordCard>(kept: T[], cards: readonly T[], limit = Infinity): T[] {
  for (const card of cards) {
    if (kept.length >= limit) break;
    if (!isBroad(card) && !kept.some(other => cardsClash(other, card))) kept.push(card);
  }
  return kept;
}

/**
 * Up to `count` cards, in order, without any that clashes with one already kept. A card with many clashes
 * can use up the board, so when the order falls short, the cards with the fewest go first.
 */
export function withoutClashes<T extends WordCard>(cards: readonly T[], count: number): T[] {
  const inOrder = addApart<T>([], cards, count);
  if (inOrder.length >= count) return inOrder;
  const clashes = new Map(cards.map(card => [card, cards.filter(other => cardsClash(card, other)).length]));
  const fewestFirst = addApart<T>([], [...cards].sort((one, other) => clashes.get(one)! - clashes.get(other)!), count);
  return fewestFirst.length > inOrder.length ? fewestFirst : inOrder;
}

function shuffled<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Up to `count` different meanings that would be wrong for this card. */
export function wrongMeanings(card: WordCard, pool: readonly WordCard[], count: number): string[] {
  return addApart([card], shuffled(pool), count + 1).slice(1).map(other => other.back);
}
