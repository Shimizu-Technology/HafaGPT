import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DEFAULT_FLASHCARD_DECKS } from '../data/defaultFlashcards';
import { ALL_TOPICS } from '../data/learningPath';
import { askedMeaning } from '../lib/quizWords';
import { cardSet, tapQuiz } from '../lib/tapQuestions';
import { answerArt, cardArt, meaningArt } from './CardArt';

const without = (deck: string) => DEFAULT_FLASHCARD_DECKS[deck].cards.filter(card => !cardArt({ ...card, colors: deck === 'colors' })).map(card => card.back);

describe('the picture on a card', () => {
  it.each([
    ['numbers', []], ['colors', []], ['animals', []], ['food', []], ['family', []], ['body', []],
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

describe('the pictures in a child\'s quiz', () => {
  const drawing = (art: React.ReactNode) => render(<>{art}</>).container.innerHTML;

  it('belong to the card of the lesson that an answer is about, and no drawing is there twice', () => {
    const greetings = DEFAULT_FLASHCARD_DECKS.greetings.cards;
    const adios = greetings.find(card => card.front === 'Adios')!;
    expect(drawing(meaningArt('Goodbye', greetings, false))).toBe(drawing(cardArt(adios)));
    expect(answerArt(['Goodbye', 'Hello / Hi', 'Thank you', 'Good night'], greetings, false)).toHaveLength(4);
    const counts: Record<string, number> = {};
    for (const topic of ALL_TOPICS) {
      const deck = DEFAULT_FLASHCARD_DECKS[topic.flashcardCategory].cards;
      const colors = topic.flashcardCategory === 'colors';
      for (let at = 0; at < deck.length; at = cardSet(deck.length, at).to) for (const { question, options } of tapQuiz(topic, at)) {
        const asked = askedMeaning(question);
        const art = asked ? null : answerArt(options!, deck, colors);
        if (art) expect(new Set(art.map(drawing)).size, options!.join(' | ')).toBe(art.length);
        if (art || (asked && meaningArt(asked, deck, colors))) counts[topic.id] = (counts[topic.id] ?? 0) + 1;
      }
    }
    for (const topic of ['numbers', 'colors', 'family', 'body-parts']) expect(counts[topic], topic).toBe(5 * (DEFAULT_FLASHCARD_DECKS[ALL_TOPICS.find(({ id }) => id === topic)!.flashcardCategory].cards.length > 7 ? 2 : 1));
  });
});
