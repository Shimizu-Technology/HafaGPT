import { describe, expect, it } from 'vitest';
import { findPhrases, SAY_IT } from '../data/sayIt';
import manifest from '../../public/audio_manifest.json';
import { colorSample, glosses, mainGloss } from './gloss';

describe('meanings', () => {
  it('splits a definition into its short meanings', () => {
    expect(glosses('noun. water; liquid.')).toEqual(['water', 'liquid']);
    expect(glosses('green (color)')).toEqual(['green']);
  });
  it('offers a meaning to compare by only when it is short', () => {
    expect(mainGloss('water, liquid')).toBe('water');
    expect(mainGloss('used only in a phrase such as buenas noches')).toBe('');
    expect(mainGloss('')).toBe('');
  });
  it.each([['red', '#c9302c'], ['green (color)', '#3c8a4e'], ['brown color, brownish color', '#7a4a2b'], ['blue, azure', '#2b6cb8'], ['blueish, containing blue color', '#a9c6e3'], ['to paint', undefined]])('shows %s as %s', (definition, color) => {
    expect(colorSample(definition)).toBe(color);
  });
});

describe('phrases in dictionary search', () => {
  it.each([['good night', 'Buenas noches'], ['how do you say thank you', "Si Yu'os Ma'åse'"], ['buenas dias', 'Buenas dias'], ['mannge', "Månnge'"], ["let's go", 'Nihi ta hånåo']])('finds %s', (query, chamorro) => {
    expect(findPhrases(query).map(phrase => phrase.chamorro)).toContain(chamorro);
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
