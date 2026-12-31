import { describe, expect, it } from 'vitest';
import { canSpell } from './gameLetters';
import { GUESS_LETTERS, NO_GUESSES, guess, hidden, isOver, triesLeft, type GuessGame } from './wordGuess';

const words = [{ chamorro: "Guma'", english: 'House' }, { chamorro: 'Ta-ta', english: 'Two parts' }];
const tryAll = (game: GuessGame, letters: string) => [...letters].reduce((now, letter) => guess(now, { letter }), game);
const start = guess(NO_GUESSES, { words });

describe('Word Guess', () => {
  it('has every letter of a Chamorro word, and leaves out words it can’t spell', () => {
    expect(['Ñålang', "Guma'", 'Chotda'].every(word => canSpell(word, GUESS_LETTERS))).toBe(true);
    expect(['Kafé', 'Métkoles', 'Abrít'].some(word => canSpell(word, GUESS_LETTERS))).toBe(false);
  });

  it('counts a word once, more for fewer wrong letters, and less for shown ones', () => {
    const found = tryAll(start, "XGUMA'");
    expect([found.right, found.score, triesLeft(found)]).toEqual([1, 600, 5]);
    expect(tryAll(found, 'GZ')).toBe(found); // Over: nothing more counts
    const shown = guess(tryAll(start, 'GUMA'), { letter: "'", hint: true });
    expect([shown.score, shown.hints]).toEqual([675, 1]);
  });

  it('gives six tries, and none back for the same letter', () => {
    const nearly = tryAll(start, 'XYZWVXYZWV');
    expect([triesLeft(nearly), isOver(nearly)]).toEqual([1, false]);
    const lost = tryAll(nearly, 'KG');
    expect([triesLeft(lost), isOver(lost), lost.right, lost.score]).toEqual([0, true, 0, 0]);
  });

  it('starts the next word clean and never asks for a hyphen', () => {
    const second = guess(tryAll(start, "GUMA'"), 'next');
    expect(triesLeft(second)).toBe(6);
    expect(hidden(second)).toEqual(['T', 'A', 'T', 'A']);
    expect(tryAll(second, 'TA')).toMatchObject({ right: 2, score: 1400 });
  });
});
