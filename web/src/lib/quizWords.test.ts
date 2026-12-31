import { describe, expect, it } from 'vitest';
import { QUIZ_CATEGORIES } from '../data/quizData';
import { answersInChamorro, questionParts } from './quizWords';

const said = (question: string) => questionParts(question).filter(part => part.chamorro).map(part => part.text);

describe('quiz words', () => {
  it.each([
    ['How do you say "Thank you" in Chamorro?', true],
    ['Type the Chamorro word for "Goodbye"', true],
    ['What is the famous Chamorro coconut crab called?', true],
    ['Complete: "Buenas ___" (Good morning)', true],
    ['Complete the sequence: Unu, Dos, ___', true],
    ["How do you say 'I don't know' in Chamorro?", true],
    ['What does "Håfa Adai" mean?', false],
    ['What is "Karabao" in English?', false],
    ['What number is "Sinko"?', false],
    ["What does 'na'an' mean?", false],
    ["What does 'Chamorro' mean?", false],
  ])('knows which language answers %s', (question, chamorro) => {
    expect(answersInChamorro(question)).toBe(chamorro);
  });

  it('picks out only the Chamorro a question quotes', () => {
    expect(said('What does "Petta" (or "Potta") mean?')).toEqual(['Petta', 'Potta']);
    expect(said("What does 'na'an' mean?")).toEqual(["na'an"]);
    expect(said('Complete: "Håfa ___" (Hello)')).toEqual(['Håfa ___']);
    expect(said('How do you say "Thank you" in Chamorro?')).toEqual([]);
    expect(questionParts('What is "Paluma"?').map(part => part.text).join('')).toBe('What is Paluma?');
  });

  it('never takes a Chamorro answer for English', () => {
    const missed = QUIZ_CATEGORIES.flatMap(category => category.questions)
      .filter(item => /[åÅñÑ]/.test(item.correctAnswer) && !item.correctAnswer.includes('Hagåtña') && !answersInChamorro(item.question));
    expect(missed.map(item => item.question)).toEqual([]);
  });
});
