import { expect, it } from 'vitest';
import { sentence } from './sentence';

it.each([['It means Hello', 'It means Hello.'], ['It means What is your name?', 'It means What is your name?'], ['It means My name is...', 'It means My name is...'], ['It means Hey!', 'It means Hey!'], ['It means dance (Guam)', 'It means dance (Guam).']])('%s', (text, whole) => {
  expect(sentence(text)).toBe(whole);
});
