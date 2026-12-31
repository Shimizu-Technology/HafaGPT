import { expect, it } from 'vitest';
import { askedTopic, playAgainPath } from './playAgain';

it.each([
  [{ game_type: 'falling_words', category_id: 'family', mode: 'beginner' }, '/games/falling?play=family'],
  [{ game_type: 'hangman', category_id: 'body-parts', mode: 'challenge' }, '/games/hangman?play=body-parts&words=dictionary'],
  [{ game_type: 'cultural_trivia', category_id: 'history', mode: 'challenge' }, '/games/trivia?play=history'], // There "challenge" is the clock
  [{ game_type: 'sound_match', category_id: 'animals' }, '/games/sound-match?play=animals'],
  [{ game_type: 'chamorro_wordle', category_id: 'daily', mode: 'daily' }, '/games/wordle'],
  [{ game_type: 'an_old_game', category_id: 'family' }, '/games'],
  [{ game_type: 'word_catch', category_id: 'a&words=x', mode: null }, '/games/catch?play=a%26words%3Dx'],
])('%j opens %s', (result, path) => expect(playAgainPath(result)).toBe(path));

it('reads back what it wrote, and nothing from another address', () => {
  expect(askedTopic('?play=body-parts&words=dictionary')).toEqual({ id: 'body-parts', dictionary: true });
  expect(askedTopic('?play=family')).toEqual({ id: 'family', dictionary: false });
  expect(askedTopic('?topic=greetings&category=greetings&source=lesson')).toBeNull();
  expect(askedTopic('?play=')).toBeNull();
});
