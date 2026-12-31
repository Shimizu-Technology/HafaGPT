import { describe, expect, it } from 'vitest';
import { findPhrases, SAY_IT } from '../data/sayIt';
import manifest from '../../public/audio_manifest.json';
import { colorSample, glosses } from './gloss';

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
    ['How would you say good night in Chamorro?', 'Buenas noches'], ['what does buenas noches mean', 'Buenas noches'], ['say that again', 'Atgun sumångan ennåo'], ['good nigh', 'Buenas noches']])('finds %s', (query, chamorro) => {
    expect(findPhrases(query).map(phrase => phrase.chamorro)).toContain(chamorro);
  });
  it.each(['no', 'no thank you', 'thank you no', 'not good night', 'noc', 'di', 'go od', 'is'])('does not answer "%s" with a phrase that only looks like it', query => {
    expect(findPhrases(query)).toEqual([]);
  });
  it('makes nothing up', () => {
    expect(findPhrases('I love you')).toEqual([]);
    expect(findPhrases('a')).toEqual([]);
    expect(findPhrases('')).toEqual([]);
  });
  it('has a recording for every phrase', () => {
    for (const { soundKey } of SAY_IT) expect(manifest.words).toHaveProperty([soundKey]);
  });
});
