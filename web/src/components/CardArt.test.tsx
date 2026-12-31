import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DEFAULT_FLASHCARD_DECKS } from '../data/defaultFlashcards';
import { cardArt } from './CardArt';

const without = (deck: string) => DEFAULT_FLASHCARD_DECKS[deck].cards.filter(card => !cardArt({ ...card, colors: deck === 'colors' })).map(card => card.back);

describe('the picture on a card', () => {
  it.each([
    ['numbers', []], ['colors', []], ['animals', []], ['food', []],
    ['family', ['Female cousin', 'Male cousin', 'Uncle', 'Aunt']], // Nobody could tell these from the others
    ['body', ['Neck / Nape', 'Stomach / Belly']],
    ['verbs', ['I do / I make', 'I know / I understand']],
    ['weather', ['Weather / Time', 'Dry Season']],
  ])('is there for every word in %s but these', (deck, abstract) => expect(without(deck)).toEqual(abstract));

  it('is the color itself on a color card, also on one from the dictionary', () => {
    const filled = (back: string, colors = true) => {
      const { container } = render(<>{cardArt({ front: 'x', back, colors })}</>);
      return container.querySelector('rect')?.getAttribute('fill');
    };
    const fills = DEFAULT_FLASHCARD_DECKS.colors.cards.map(card => filled(card.back));
    expect(new Set(fills).size).toBe(fills.length);
    expect(filled('green (color), not ripe')).toBe(filled('Green'));
    expect(filled('orange', false)).toBeUndefined();
  });

  it('is not there for a word in the dictionary that only looks like one of these', () => {
    expect(cardArt({ front: 'x', back: 'hand (something to someone)' })).toBeNull();
    expect(cardArt({ front: 'constructor', back: 'toString' })).toBeNull();
  });
});
