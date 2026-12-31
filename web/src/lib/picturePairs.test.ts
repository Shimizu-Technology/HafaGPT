import { describe, expect, it, vi } from 'vitest';
import { NEW_BOARD, minutes, pairsScore, pairsStars, secondsSince, turnCard, type Board } from './picturePairs';

const [dog, cat] = [{ chamorro: "Ga'lågu", english: 'Dog' }, { chamorro: 'Katu', english: 'Cat' }];
const cards = [dog, cat, dog, cat];
const turned = (...places: number[]) => places.reduce<Board>((board, at) => turnCard(board, { at, cards }), NEW_BOARD);

describe('a board of picture pairs', () => {
  it('keeps two different cards up until another is turned', () => {
    expect(turned(0, 1)).toEqual({ up: [0, 1], found: [], turns: 1 });
    expect(turned(0, 1, 3)).toEqual({ up: [3], found: [], turns: 1 });
    expect(turned(0, 1, 0)).toEqual({ up: [0], found: [], turns: 1 });
  });

  it('keeps a pair', () => {
    expect(turned(0, 1, 0, 2)).toEqual({ up: [], found: [dog], turns: 2 });
    expect(turned(0, 2, 1, 3)).toEqual({ up: [], found: [dog, cat], turns: 2 });
  });

  it('counts nothing for a card that is up or found already', () => {
    expect(turned(0, 0)).toEqual(turned(0));
    expect(turned(0, 2, 2)).toEqual(turned(0, 2));
  });

  it('starts over', () => {
    expect(turnCard(turned(0, 1), 'new')).toBe(NEW_BOARD);
  });
});

it('scores as before: ten off for each extra turn, five for every ten seconds', () => {
  expect([pairsScore(4, 9, 4), pairsScore(6, 25, 4), pairsScore(90, 0, 4)]).toEqual([400, 370, 0]);
  expect([pairsStars(5, 4), pairsStars(8, 4), pairsStars(9, 4)]).toEqual([3, 2, 1]);
  expect(minutes(65)).toBe('1:05');
});

it('never counts a time below zero', () => {
  vi.spyOn(Date, 'now').mockReturnValue(10_000);
  expect([secondsSince(7_200), secondsSince(10_000), secondsSince(60_000)]).toEqual([2, 0, 0]);
  vi.restoreAllMocks();
});
