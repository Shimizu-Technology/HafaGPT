import { beforeEach, expect, it } from 'vitest';
import { clearGuestLessons } from './browserStorage';
import { clearRecentWords, keepRecentWord, recentWords } from './recentWords';

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
const ids = (owner?: string) => recentWords(owner).map(word => word.id);

it.each([['an account', 'a'], ['a visitor', undefined]])('keeps the last eight words of %s, each once and newest first', (_who, owner) => {
  for (let at = 1; at <= 10; at += 1) keepRecentWord({ id: `w${at}`, chamorro: `word ${at}` }, owner);
  keepRecentWord({ id: 'w5', chamorro: 'word 5' }, owner);
  expect(ids(owner)).toEqual(['w5', 'w10', 'w9', 'w8', 'w7', 'w6', 'w4', 'w3']);
  clearRecentWords(owner);
  expect(ids(owner)).toEqual([]);
});

it('shows nobody the words of another person in the same browser', () => {
  keepRecentWord({ id: 'mine', chamorro: 'mine' }, 'a');
  expect(ids('b')).toEqual([]); expect(ids()).toEqual([]);
  keepRecentWord({ id: 'theirs', chamorro: 'theirs' }, 'b'); keepRecentWord({ id: 'visitor', chamorro: 'visitor' });
  expect([ids('a'), ids('b'), ids()]).toEqual([['mine'], ['theirs'], ['visitor']]);
  clearRecentWords('b');
  expect([ids('a'), ids('b'), ids()]).toEqual([['mine'], [], ['visitor']]);
  clearGuestLessons(); // Somebody signs in
  expect([ids('a'), ids()]).toEqual([['mine'], []]);
});

it.each(['{', '{}', '[1,null,{"id":"a"}]'])('reads %s in the browser as no words', kept => {
  localStorage.setItem('hafagpt_recent_words_v1_a', kept);
  expect(recentWords('a')).toEqual([]);
});
