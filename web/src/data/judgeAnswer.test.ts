import { describe, expect, it } from 'vitest';
import { DEFAULT_FLASHCARD_DECKS } from './defaultFlashcards';
import guidedAnswers from './guidedAnswers.json';
import otherWords from './otherWords.json';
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

  // Aunt, and grandmother; dinner, and can. Teha is a tile, but hanum is only the other spelling of hånom.
  it.each([
    ['tiha', 'aunt', 'biha', 'incorrect'], ['biha', 'grandmother', 'tiha', 'incorrect'], ['tihu', 'uncle', 'bihu', 'incorrect'], ['bihu', 'grandfather', 'tihu', 'incorrect'],
    ['tiha', 'aunt', 'teha', 'incorrect'], ['sena', 'dinner', 'siña', 'incorrect'], ['hånom', 'water', 'hånum', 'close'], ['tiha', 'aunt', 'tihha', 'close'],
  ] as const)('%s (%s): %s is %s', (answer, asked, said, verdict) => {
    expect(judgeAnswer({ ...two, question: `How do you say '${asked}' in Chamorro?`, correctAnswer: answer, acceptableAnswers: [answer] }, said)).toBe(verdict);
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
    // Daughter and blood are other words than the turtle, and hugua is the older word for two.
    ['animal-7', 'haggan', 'correct'], ['animal-7', 'Hagan', 'correct'], ['animal-7', 'håga', 'incorrect'], ['animal-7', "håga'", 'incorrect'], ['animal-7', 'haggen', 'close'],
    ['num-2', 'Hugua', 'correct'], ['num-2', 'dos', 'correct'], ['num-2', 'tres', 'incorrect'], ['num-6', 'fiti', 'correct'],
    // Grandfather, grandmother and uncle are one letter apart.
    ['fam-7', 'Tihu', 'correct'], ['fam-7', 'Bihu', 'incorrect'], ['fam-7', 'Tiha', 'incorrect'], ['fam-7', 'tihhu', 'close'], ['fam-5', 'tihu', 'incorrect'], ['fam-5', 'biha', 'incorrect'],
    // "Can" is the opposite of "cannot", not a slip in "can't".
    ['sent-3', 'can', 'incorrect'], ['sent-3', 'cant', 'correct'], ['sent-3', 'canot', 'close'],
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

  it.each([
    // The whole sentence with the blank filled in is the same answer.
    ['greet-4', 'Håfa Adai', 'correct'], ['greet-4', 'hafa  adai!', 'correct'], ['greet-4', 'Hafa Adi', 'close'], ['greet-4', 'Hafa Ada', 'incorrect'], ['greet-4', 'Håfa Adios', 'incorrect'], ['greet-4', 'Håfa', 'incorrect'],
    ['greet-8', 'Buenas dias', 'correct'], ['greet-8', 'Buenas noches', 'incorrect'], ['fam-5', 'bihu yan biha', 'correct'],
    ['num-4', 'Unu, Dos, Tres', 'correct'], ['num-4', 'unu dos tres', 'correct'], ['num-4', 'Unu, Dos, Tulu', 'close'],
    ['food-5', "Kao malago' hao hånom?", 'correct'], ['food-5', 'kao malago hao hanom', 'correct'], ['food-5', 'Kao malago hao ågua?', 'close'], ['food-5', 'malago hao hånom', 'incorrect'],
    ['quest-5', 'Pot håfa un hånao', 'correct'], ['verb-4', 'hu gimen', 'correct'],
    // Neither the marks, the hyphen nor the punctuation costs the point.
    ['greet-7', 'Hayi naan mu?', 'correct'], ['greet-7', 'hayi naanmu', 'correct'], ['greet-7', 'Håyi na‘ån‑mu', 'correct'], ['greet-7', 'Hayi naan', 'close'], ['greet-3', 'adios.', 'correct'], ['greet-3', '?', 'incorrect'],
  ] as const)('%s: %s is %s', (id, answer, verdict) => {
    expect(judgeAnswer(guided(id), answer)).toBe(verdict);
  });

  it('takes the whole sentence for every fill-in question', () => {
    const blanks = typed.filter(question => question.type === 'fill_blank');
    expect(blanks.length).toBeGreaterThan(20);
    for (const question of blanks) {
      const sentence = (/"([^"]*___[^"]*)"/.exec(question.question)?.[1] ?? question.question.split(':')[1]).replace('___', question.correctAnswer);
      expect([question.id, sentence, judgeAnswer(question, sentence)]).toEqual([question.id, sentence, 'correct']);
      const plain = sentence.normalize('NFD').replace(/[\u0300-\u036f'?,]/g, '');
      expect([question.id, plain, judgeAnswer(question, plain)]).toEqual([question.id, plain, 'correct']);
    }
  });

  it('never takes a point for a mark that was left out', () => {
    for (const question of typed) {
      const plain = question.correctAnswer.normalize('NFD').replace(/[\u0300-\u036f'?-]/g, '');
      expect([question.id, plain, judgeAnswer(question, plain)]).toEqual([question.id, plain, 'correct']);
    }
  });

  it('never calls another real word close, unless it shares the meaning or the letters', () => {
    const letters = (text: string) => text.normalize('NFD').toLowerCase().replace(/[\u0300-\u036f'.,!?]/g, '');
    const spelling = (text: string) => letters(text).replace(/u/g, 'o').replace(/i/g, 'e');
    const shared = (word: string, answer: string) => [...word].reduce(({ left, count }, letter) => left.includes(letter)
      ? { left: left.replace(letter, ''), count: count + 1 } : { left, count }, { left: answer, count: 0 }).count;
    const decks = Object.values(DEFAULT_FLASHCARD_DECKS).flatMap(deck => deck.cards.map(card => card.front));
    const options = QUIZ_CATEGORIES.flatMap(category => category.questions).flatMap(question => question.options ?? []);
    const words = [...new Set([...otherWords.words, ...[...decks, ...options, ...typed.map(question => question.correctAnswer)].map(letters)])];
    expect(words.length).toBeGreaterThan(2000);
    const wrong = typed.flatMap(question => {
      const right = [question.correctAnswer, ...(question.acceptableAnswers ?? []), ...(table[question.id]?.right ?? [])];
      const near = (table[question.id]?.close ?? []).map(letters);
      // Quick to count: with more than a quarter of the letters missing (and one to spare), a word can't be close.
      const sized = words.filter(word => right.some(answer => shared(word, letters(answer)) >= Math.max(answer.length, word.length) * 0.75 - 1));
      return sized.filter(word => judgeAnswer(question, word) === 'close' && !near.includes(word) && !right.some(answer => spelling(answer) === spelling(word)))
        .map(word => `${question.id} calls ${word} close`);
    });
    expect(wrong).toEqual([]);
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
