import { describe, expect, it } from 'vitest';
import { DEFAULT_FLASHCARD_DECKS } from '../data/defaultFlashcards';
import { ALL_TOPICS, getTopic } from '../data/learningPath';
import { judgeAnswer, QUIZ_CATEGORIES } from '../data/quizData';
import { answersInChamorro } from './quizWords';
import { asTap, cardQuestion, cardSet, tapQuiz } from './tapQuestions';

const cards = (category: string) => DEFAULT_FLASHCARD_DECKS[category].cards;

describe('a lesson to hear and tap', () => {
  it('splits every deck into even sets of five to seven cards, and leaves no card out', () => {
    for (const topic of ALL_TOPICS) {
      const count = cards(topic.flashcardCategory).length;
      const seen: number[] = [];
      for (let at = 0; at < count; at = cardSet(count, at).to) {
        const { from, to } = cardSet(count, at);
        expect([topic.id, from]).toEqual([topic.id, at]);
        expect(to - from, topic.id).toBeGreaterThanOrEqual(5);
        expect(to - from, topic.id).toBeLessThanOrEqual(7);
        for (let card = from; card < to; card++) { seen.push(card); expect(cardSet(count, card)).toEqual({ from, to }); }
      }
      expect(seen).toEqual(cards(topic.flashcardCategory).map((_, index) => index));
    }
  });

  it('asks five questions to tap about each set, with one right choice among four', () => {
    for (const topic of ALL_TOPICS) {
      const deck = cards(topic.flashcardCategory);
      for (let at = 0; at < deck.length; at = cardSet(deck.length, at).to) {
        const quiz = tapQuiz(topic, at);
        expect(quiz.length, topic.id).toBe(5);
        expect(new Set(quiz.map(({ id }) => id)).size).toBe(5);
        for (const question of quiz) {
          const label = `${question.id}: ${question.options?.join(' | ')}`;
          expect(question.type, label).toBe('multiple_choice');
          expect(new Set(question.options).size, label).toBe(question.options!.length);
          expect(question.options!.length, label).toBeGreaterThanOrEqual(3);
          expect(question.options!.filter(option => judgeAnswer(question, option) === 'correct'), label).toEqual([question.correctAnswer]);
        }
      }
    }
  });

  it('offers only the lesson\'s own words, none of them right or nearly right by typing', () => {
    for (const topic of ALL_TOPICS) {
      const sides = cards(topic.flashcardCategory).flatMap(card => [card.front, card.back]);
      for (const question of QUIZ_CATEGORIES.find(({ id }) => id === topic.quizCategory)!.questions.filter(({ type }) => type === 'type_answer')) {
        const tap = asTap(question, topic);
        const label = `${question.question} ${tap.options!.join(' | ')}`;
        expect(tap.options, label).toHaveLength(4);
        expect(tap.question, label).not.toMatch(/type/i);
        expect(answersInChamorro(tap.question), label).toBe(answersInChamorro(question.question));
        for (const option of tap.options!) {
          expect(judgeAnswer(question, option), label).toBe(option === tap.correctAnswer ? 'correct' : 'incorrect');
          if (option !== tap.correctAnswer) expect(sides, label).toContain(option);
        }
      }
    }
  });

  it('offers no second choice with the same meaning', () => {
    const meanings = (option: string) => option.toLowerCase().split(/ \/ /);
    for (const topic of ALL_TOPICS) cards(topic.flashcardCategory).forEach((_, index) => {
      const { correctAnswer, options } = cardQuestion(`card:${topic.flashcardCategory}:${index}`, topic)!;
      for (const option of options!.filter(one => one !== correctAnswer)) expect(meanings(option).filter(one => meanings(correctAnswer).includes(one)), `${correctAnswer} | ${option}`).toEqual([]);
    });
  });

  it('keeps the choices in place when the same question comes back', () => {
    const topic = getTopic('greetings')!;
    for (const question of tapQuiz(topic, 7)) {
      const again = cardQuestion(question.id, topic) ?? asTap(QUIZ_CATEGORIES.flatMap(category => category.questions).find(({ id }) => id === question.id)!, topic);
      expect(again).toEqual(question);
    }
    expect(cardQuestion('card:colors:1', topic)).toBeUndefined();
    expect(cardQuestion('card:greetings:99', topic)).toBeUndefined();
  });
});
