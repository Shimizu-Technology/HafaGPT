import { describe, expect, it } from 'vitest';
import { findPhrases, mainWord, SAY_IT } from '../data/sayIt';
import manifest from '../../public/audio_manifest.json';
import { colorSample, shortMeaning, glosses } from './gloss';

describe('meanings', () => {
  it('splits a definition into its short meanings', () => {
    expect(glosses('noun. water; liquid.')).toEqual(['water', 'liquid']);
    expect(glosses('green (color)')).toEqual(['green']);
  });
  it.each([['red', '#c9302c'], ['green (color)', '#3c8a4e'], ['brown color, brownish color', '#7a4a2b'], ['blue, azure', '#2b6cb8'], ['blueish, containing blue color', '#a9c6e3'], ['to paint', undefined]])('shows %s as %s', (definition, color) => {
    expect(colorSample(definition)).toBe(color);
  });
});

describe('phrases in dictionary search', () => {
  it.each([['good night', 'Buenas noches'], ['how do you say thank you', "Si Yu'os Ma'åse'"], ['buenas dias', 'Buenas dias'], ['mannge', "Månnge'"], ["let's go", 'Nihi ta hånåo'], ['lets go', 'Nihi ta hånåo'],
    ['How would you say good night in Chamorro?', 'Buenas noches'], ['what does buenas noches mean', 'Buenas noches'], ['say that again', 'Atgun sumångan ennåo'], ['good nigh', 'Buenas noches'],
    ['I love you', 'Hu guaiya hao'], ['how do you say I love you', 'Hu guaiya hao'], ['my name is', "I na'ån-hu si…"], ['how do you say my name is', "I na'ån-hu si…"], ['how are you', 'Håfa tatatmånu hao?'], ['hi', 'Håfa Adai']])('finds %s', (query, chamorro) => {
    expect(findPhrases(query).map(phrase => phrase.chamorro)).toContain(chamorro);
  });
  it.each(['no', 'no thank you', 'thank you no', 'not good night', 'noc', 'di', 'go od', 'is'])('does not answer "%s" with a phrase that only looks like it', query => {
    expect(findPhrases(query)).toEqual([]);
  });
  it('makes nothing up', () => {
    // No source we have gives the whole question.
    expect(findPhrases('where is the bathroom')).toEqual([]);
    expect(findPhrases('a')).toEqual([]);
    expect(findPhrases('')).toEqual([]);
  });
  it('answers "hello" with Håfa Adai first', () => {
    expect(findPhrases('hello')[0].chamorro).toBe('Håfa Adai');
  });
  it('has a recording for every phrase that offers one', () => {
    for (const { soundKey } of SAY_IT) if (soundKey) expect(manifest.words).toHaveProperty([soundKey]);
    expect(SAY_IT.filter(({ soundKey }) => !soundKey).map(({ entryId }) => entryId)).toEqual(['greetings.my_name_is']);
  });
});

describe('the word to look up from a sentence we do not have', () => {
  it.each([
    ['where is the bathroom', 'bathroom'], ['Where is the bathroom?', 'bathroom'], ['I want to go home', 'home'],
    ['can I have some water please', 'water'], ['how do I say grandmother', 'grandmother'], ["I'm hungry", 'hungry'],
    ['bathroom', undefined], ['how are you', undefined], ['', undefined],
  ])('%s: %s', (query, word) => expect(mainWord(query)).toBe(word));
});

it.each([
  ['fish (generic)', 'fish', '(generic)'], ['stomach, belly, abdomen', 'stomach', 'belly, abdomen'], ['read (antipassive); also say prayers, pray', 'read', '(antipassive); also say prayers, pray'],
  ['do (something) to each other', 'do (something) to each other', ''], ['one (used with things, not people); a', 'one', '(used with things, not people); a'], ['1,000', '1,000', ''], ['(Rota)', '(Rota)', ''], ['four', 'four', ''],
])('puts the first meaning of %j in front', (meaning, main, rest) => expect(shortMeaning(meaning)).toEqual({ main, rest }));
