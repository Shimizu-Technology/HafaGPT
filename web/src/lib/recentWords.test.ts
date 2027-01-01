import { beforeEach, expect, it } from 'vitest';
import { clearRecentWords, keepRecentWord, recentWords } from './recentWords';

beforeEach(() => localStorage.clear());

it('keeps the last eight words, each once and newest first', () => {
  for (let at = 1; at <= 10; at += 1) keepRecentWord({ id: `w${at}`, chamorro: `word ${at}` });
  keepRecentWord({ id: 'w5', chamorro: 'word 5' });
  expect(recentWords().map(word => word.id)).toEqual(['w5', 'w10', 'w9', 'w8', 'w7', 'w6', 'w4', 'w3']);
  clearRecentWords();
  expect(recentWords()).toEqual([]);
});

it.each(['{', '{}', '[1,null,{"id":"a"}]'])('reads %s in the browser as no words', kept => {
  localStorage.setItem('hafagpt_recent_words_v1', kept);
  expect(recentWords()).toEqual([]);
});
