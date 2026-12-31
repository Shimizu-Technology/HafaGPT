import { describe, expect, it } from 'vitest';
import { QUIZ_CATEGORIES } from '../data/quizData';
import { answersInChamorro, plainMeaning, plainOptions, plainQuestions, plainQuotes, questionParts } from './quizWords';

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

  it.each([
    ['dance (Guam)', 'dance'], ['butterfly (generic)', 'butterfly'], ['move farther east (in Saipan, Rota, Guam)', 'move farther east'],
    // The rest of the meaning needs these
    ['call (someone)', 'call (someone)'], ['smoke (food)', 'smoke (food)'], ['move north (Saipan, Rota) or east (Guam)', 'move north (Saipan, Rota) or east (Guam)'], ['(Guam)', '(Guam)'],
  ])('reads %s as %s', (meaning, plain) => expect(plainMeaning(meaning)).toBe(plain));

  it('keeps the note where two choices would be the same without it', () => {
    expect(plainOptions(['dance (Guam)', 'dance (Rota)', 'snail (generic)'])).toEqual(['dance (Guam)', 'dance (Rota)', 'snail']);
  });

  it('asks for a bee without "(generic)", unless the quiz also asks for another one', () => {
    const how = (meaning: string) => `How do you say '${meaning}' in Chamorro?`;
    expect(plainQuestions([how('bee (generic)'), how('bird (generic)'), how('bird'), how('dance (Guam)')])).toEqual([how('bee'), how('bird (generic)'), how('bird'), how('dance (Guam)')]);
    expect(plainQuestions([how('bee (generic)'), how('bee (generic)')])).toEqual([how('bee'), how('bee')]);
  });

  it.each([
    ["'na'an' means 'name (Guam)'", '"na\'an" means "name (Guam)"'], ["'to eat' in Chamorro is 'kånnu''", '"to eat" in Chamorro is "kånnu\'"'],
    ["What does 'na'an' mean?", 'What does "na\'an" mean?'], ["How do you say 'I don't know' in Chamorro?", 'How do you say "I don\'t know" in Chamorro?'],
    ["Starts with ''", "Starts with ''"], ["Starts with 'n'", 'Starts with "n"'], ["It's the child's name", "It's the child's name"],
  ])('writes %s as %s', (text, plain) => expect(plainQuotes(text)).toBe(plain));
});
