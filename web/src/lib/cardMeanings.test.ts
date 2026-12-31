import { describe, expect, it } from 'vitest';
import { DEFAULT_FLASHCARD_DECKS } from '../data/defaultFlashcards';
import { cardsClash, withoutClashes, wrongMeanings } from './cardMeanings';

const eighty = [
  { front: 'ochenta', back: 'eighty' },
  { front: 'gualu na fulu', back: 'Eighty; also a score of years' },
  { front: 'sinku', back: 'five' },
  { front: 'dos', back: 'two' },
];

describe('cards that share a meaning', () => {
  it.each([
    ['eighty', 'Eighty; also a score of years', true],
    ['mother / mom', 'mom', true],
    ['go, leave', 'to go', true],
    ['hello, hi (informal greeting)', 'hi', true],
    ['cousin', 'first cousin', false],
    ['eight', 'eighty', false],
  ])('%s and %s', (first, second, clash) => {
    expect(cardsClash({ front: 'a', back: first }, { front: 'b', back: second })).toBe(clash);
  });

  it('never deals two of them together', () => {
    expect(withoutClashes(eighty).map(card => card.front)).toEqual(['ochenta', 'sinku', 'dos']);
  });

  it('never offers one as the wrong answer for the other', () => {
    for (let i = 0; i < 30; i++) {
      expect(wrongMeanings(eighty[0], eighty, 3).sort()).toEqual(['five', 'two']);
    }
  });

  it('leaves every guided deck enough cards for the easiest matching game', () => {
    for (const [topic, deck] of Object.entries(DEFAULT_FLASHCARD_DECKS)) {
      expect(withoutClashes(deck.cards).length, topic).toBeGreaterThanOrEqual(4);
    }
  });
});
