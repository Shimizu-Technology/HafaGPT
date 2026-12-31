import { describe, expect, it } from 'vitest';
import { judgeAnswer, type QuizQuestion } from './quizData';

const two: QuizQuestion = {
  id: 'q1', wordId: 'revised-word-v1-dos', type: 'type_answer', question: "How do you say 'two' in Chamorro?",
  correctAnswer: 'dos', acceptableAnswers: ['dos', 'hugua'], closeAnswers: [],
};
const older: QuizQuestion = { ...two, correctAnswer: 'fatfat', acceptableAnswers: ['fatfat'], closeAnswers: ['kuåttru'] };

describe('a typed dictionary answer', () => {
  it.each([
    [two, 'dos', 'correct'], [two, ' Hugua ', 'correct'], [two, 'huguas', 'close'], [two, 'tres', 'incorrect'],
    [older, 'fatfat', 'correct'], [older, 'kuattru', 'close'], [older, 'fatfut', 'close'],
  ] as const)('%#: %o', (question, typed, verdict) => {
    expect(judgeAnswer(question, typed)).toBe(verdict);
  });

  it('is judged the same way when an older API sends no close answers', () => {
    expect(judgeAnswer({ ...two, closeAnswers: undefined }, 'huguas')).toBe('close');
  });
});

it('judges the guided quizzes as before, small slips included', () => {
  const guided: QuizQuestion = { id: 'fam-1', type: 'type_answer', question: 'Mother?', correctAnswer: 'Nåna' };
  expect(judgeAnswer(guided, 'nana')).toBe('correct');
  expect(judgeAnswer({ ...guided, correctAnswer: 'Familia' }, 'Famila')).toBe('correct');
});
