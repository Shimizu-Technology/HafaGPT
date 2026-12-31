import { describe, expect, it } from 'vitest';
import guidedAnswers from './guidedAnswers.json';
import { QUIZ_CATEGORIES, judgeAnswer, type QuizQuestion } from './quizData';

const two: QuizQuestion = {
  id: 'q1', wordId: 'revised-word-v1-dos', type: 'type_answer', question: "How do you say 'two' in Chamorro?",
  correctAnswer: 'dos', acceptableAnswers: ['dos', 'hugua'], closeAnswers: [],
};
const older: QuizQuestion = { ...two, correctAnswer: 'fatfat', acceptableAnswers: ['fatfat'], closeAnswers: ['kuåttru'] };

// Daughter is håga, and håga' is blood. Kuñåo is brother-in-law, and kunao is a crib.
const daughter: QuizQuestion = { ...two, correctAnswer: 'håga', acceptableAnswers: ['håga', 'haga'], closeAnswers: ["håga'", 'iha'] };
const inLaw: QuizQuestion = { ...two, correctAnswer: 'kuñåo', acceptableAnswers: ['kuñåo', 'kuñao'], closeAnswers: ['kunao', 'kunåo'] };

describe('a typed dictionary answer', () => {
  it.each([
    [two, 'dos', 'correct'], [two, ' Hugua ', 'correct'], [two, 'huguas', 'close'], [two, 'tres', 'incorrect'],
    [older, 'fatfat', 'correct'], [older, 'kuattru', 'close'], [older, 'fatfut', 'close'],
    [daughter, 'håga', 'correct'], [daughter, 'Haga', 'correct'], [daughter, "håga'", 'close'], [daughter, 'HÅGA’', 'close'], [daughter, 'hagå', 'correct'],
    [inLaw, 'kuñao', 'correct'], [inLaw, 'kunao', 'close'], [inLaw, 'kuñaó', 'correct'],
  ] as const)('%#: %o', (question, typed, verdict) => {
    expect(judgeAnswer(question, typed)).toBe(verdict);
  });

  it('is judged the same way when an older API sends no close answers', () => {
    expect(judgeAnswer({ ...two, closeAnswers: undefined }, 'huguas')).toBe('close');
  });
});

const typed = QUIZ_CATEGORIES.flatMap(category => category.questions).filter(question => question.type !== 'multiple_choice');
const guided = (id: string) => typed.find(question => question.id === id)!;
const table: Record<string, { right: string[]; close: string[] }> = guidedAnswers;

describe('a typed answer in the hand-written quizzes', () => {
  it.each([
    // Daughter and blood are not the turtle, and hugua is the older word for two.
    ['animal-7', 'haggan', 'correct'], ['animal-7', 'Hagan', 'correct'], ['animal-7', 'håga', 'close'], ['animal-7', "håga'", 'close'],
    ['num-2', 'Hugua', 'correct'], ['num-2', 'dos', 'correct'], ['num-2', 'tres', 'incorrect'], ['num-6', 'fiti', 'correct'],
    // In a sequence the older number is the same number, but not the next word.
    ['num-4', 'tres', 'correct'], ['num-4', 'tulu', 'close'],
    // Hulu is thunder, and hulu' is up.
    ['dir-3', "hulu'", 'correct'], ['dir-3', 'hulo', 'correct'], ['dir-3', 'hulu', 'close'],
    // Marks: the sources write kånnai and månu, and the lesson does not.
    ['body-3', 'kånnai', 'correct'], ['quest-3', 'månu', 'correct'], ['greet-4', 'Ådai', 'correct'], ['days-4', 'sabalu', 'correct'],
    // The Guam and CNMI spellings fit a sentence. Another word for water may not.
    ['food-5', 'hånum', 'correct'], ['food-5', 'ågua', 'close'],
    ['place-3', 'tienda', 'correct'], ['month-4', 'Huño', 'correct'],
    ['weather-3', 'mangglo', 'close'], ['phrase-3', 'hu guaya hao', 'close'], ['sent-3', "can't", 'correct'], ['sent-3', '', 'incorrect'],
  ] as const)('%s: %s is %s', (id, answer, verdict) => {
    expect(judgeAnswer(guided(id), answer)).toBe(verdict);
  });

  it('keeps every answer written by hand', () => {
    expect(typed.length).toBeGreaterThan(45);
    for (const question of typed) {
      for (const answer of [question.correctAnswer, ...(question.acceptableAnswers ?? [])]) {
        expect([question.id, answer, judgeAnswer(question, answer)]).toEqual([question.id, answer, 'correct']);
      }
    }
  });

  it('uses the whole list the dictionaries give', () => {
    for (const [id, { right, close }] of Object.entries(table)) {
      for (const answer of right) expect([id, answer, judgeAnswer(guided(id), answer)]).toEqual([id, answer, 'correct']);
      for (const answer of close) expect([id, answer, judgeAnswer(guided(id), answer)]).toEqual([id, answer, 'close']);
    }
  });

  it('scores no other question\'s answer as right unless it means the same', () => {
    const swapped = typed.flatMap(question => typed
      .filter(other => other.correctAnswer !== question.correctAnswer && judgeAnswer(question, other.correctAnswer) === 'correct')
      .map(other => `${question.id} takes ${other.correctAnswer}`));
    expect(swapped).toEqual([]);
  });
});
