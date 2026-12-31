import { describe, expect, it } from 'vitest';
import { annotateStoryText } from '../lib/storyText';
import { conversationScenarios } from './conversationScenarios';
import { countStoryWords, STORY_CATEGORIES } from './storyData';

const stories = STORY_CATEGORIES.flatMap((category) => category.stories);
const paragraphs = stories.flatMap((story) => story.paragraphs);

describe('story text', () => {
  it('counts the words a story really has', () => {
    expect(countStoryWords(stories.find((story) => story.id === 'hafa-adai-maria')!)).toBe(17);
  });

  it('keeps every word gloss on a word that is still in its paragraph', () => {
    for (const paragraph of paragraphs) {
      const shown = annotateStoryText(paragraph.chamorro, paragraph.words).map((part) => part.word).filter(Boolean);
      expect(paragraph.words.filter((word) => !shown.some((other) => other!.chamorro.toLowerCase() === word.chamorro.toLowerCase()))).toEqual([]);
    }
  });

  it('marks only wording the reader can see', () => {
    const marked = paragraphs.filter((paragraph) => paragraph.needsCheck);
    expect(marked.length).toBeGreaterThan(0);
    for (const paragraph of marked) {
      for (const words of paragraph.needsCheck!) expect(paragraph.chamorro).toContain(words);
    }
  });

  it('does not teach the lines our dictionaries contradict', () => {
    const text = paragraphs.map((paragraph) => paragraph.chamorro).join(' ');
    expect(text).not.toMatch(/Hu na'an-hu|manelebra|mañetne|haligi i pilon|Manrespeta/);
    const phrases = conversationScenarios.flatMap((scenario) => scenario.usefulPhrases);
    expect(phrases.filter(({ chamorro, english }) => (chamorro === "agupa'" && english === 'right') || english === 'What do you have?' || english === 'straight')).toEqual([]);
  });
});
