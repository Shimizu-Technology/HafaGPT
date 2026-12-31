import { describe, expect, it } from 'vitest';
import { DEFAULT_FLASHCARD_DECKS } from '../data/defaultFlashcards';
import meaningPairs from '../test/meaningPairs.json';
import topicCards from '../test/topicCards.json';
import { cardsClash, meaningsOverlap, numberValue, withoutClashes, wrongMeanings } from './cardMeanings';

const topics = Object.entries(topicCards as unknown as Record<string, string[][]>)
  .map(([topic, cards]) => [topic, cards.map(([front, back, ...also_means]) => ({ front, back, also_means }))] as const);
const numbers = topics.find(([topic]) => topic === 'numbers')![1];
const card = (front: string) => numbers.find(item => item.front === front)!;

/** A looser reading than the app's own, to check it from outside: every piece between commas. */
const pieces = (back: string) => back.toLowerCase().replace(/\([^)]*\)/g, ' ').split(/[;,/]/)
  .map(piece => piece.trim().replace(/^(?:also |to |an? |the )+/, '').replace(/[ .!?]+$/, '')).filter(Boolean);

/** The same shuffle for the same seed, so a failure can be dealt again. */
function dealt<T>(items: readonly T[], seed: number): T[] {
  let state = seed + 1;
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    state = (state * 48271) % 2147483647;
    const j = state % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

describe('meanings kept apart', () => {
  it.each(meaningPairs as [string, string, boolean][])('%s and %s', (first, second, apart) => {
    expect(meaningsOverlap(first, second)).toBe(apart);
    expect(meaningsOverlap(second, first)).toBe(apart);
  });

  it('compares numbers by value, whatever the card calls them', () => {
    expect(cardsClash(card('hacha'), card('unu'))).toBe(true);
    expect(cardsClash(card('hugua'), card('dos'))).toBe(true);
    expect(cardsClash(card('uchenta'), card('ochenta'))).toBe(true);
    expect(cardsClash(card('unu'), card('onsi'))).toBe(false);
    expect(cardsClash({ front: 'uno', back: 'a number' }, card('hacha'))).toBe(true);
  });

  it('counts a meaning the card does not show: låhu says "walk" and also means go', () => {
    const verbs = topics.find(([topic]) => topic === 'verbs')![1];
    const [lahu, hanao] = ['låhu', 'hånåo'].map(front => verbs.find(item => item.front === front)!);
    expect(lahu.back).toBe('walk');
    expect(cardsClash(lahu, hanao)).toBe(true);
    expect(withoutClashes([lahu, hanao], 8)).toEqual([lahu]);
  });
});

describe.each(topics)('every %s card', (_, cards) => {
  it('is dealt with no second tile for the same meaning', () => {
    for (let seed = 0; seed < 60; seed++) {
      const board = withoutClashes(dealt(cards, seed), 8);
      const shown = board.flatMap(item => [...new Set([item.back, ...item.also_means].flatMap(pieces))]);
      expect(new Set(shown).size, `seed ${seed}: ${shown.join(' | ')}`).toBe(shown.length);
      const values = board.map(item => numberValue(item.back)).filter(value => value !== null);
      expect(new Set(values).size, `seed ${seed}: ${values.join(', ')}`).toBe(values.length);
    }
  });

  it('is never offered one of its own meanings as a wrong answer', () => {
    for (const item of cards) {
      const right = new Set([item.back, ...item.also_means].flatMap(pieces));
      const wrong = wrongMeanings(item, cards, 3);
      expect(wrong.length, item.front).toBeGreaterThan(0);
      for (const meaning of wrong) expect(pieces(meaning).filter(piece => right.has(piece)), `${item.front}: ${meaning}`).toEqual([]);
    }
  });
});

it('fills the hardest board from every topic that can, whatever the order', () => {
  for (const [topic, cards] of topics) {
    const sizes = new Set(Array.from({ length: 200 }, (_, seed) => withoutClashes(dealt(cards, seed), 8).length));
    expect([topic, ...sizes]).toEqual([topic, topic === 'greetings' ? 7 : 8]);
  }
});

it('leaves every guided deck enough cards for the easiest matching game', () => {
  for (const [topic, deck] of Object.entries(DEFAULT_FLASHCARD_DECKS)) {
    for (let seed = 0; seed < 40; seed++) {
      expect(withoutClashes(dealt(deck.cards, seed), 8).length, topic).toBeGreaterThanOrEqual(4);
    }
  }
});
