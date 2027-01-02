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

  it('teaches the lines Leon approved, word for word', () => {
    const page = (story: string, id: string) => stories.find((other) => other.id === story)!.paragraphs.find((paragraph) => paragraph.id === id)!;
    const taps = (paragraph: ReturnType<typeof page>) => Object.fromEntries(paragraph.words.map(({ chamorro, english }) => [chamorro, english]));
    for (const [story, id, line, meanings] of [
      ['i-familia-hu', 'p1', "I na'ån-hu si Juan. Guåhu ginen Guåhan.", { I: 'the', "na'ån-hu": 'my name' }],
      ['i-fiesta', 'p2', 'Kada songsong gai patron santos-ña. Kada såkkan, ma silebra i fiesta.', { ma: 'they', silebra: 'celebrate' }],
      ['i-fiesta', 'p1', 'I fiesta un impottånte na tradision.', { fiesta: 'fiesta/celebration' }],
      ['i-latte-stones', 'p1', "I Latte siha un antigu na estruktura gi Islas Mariånas. Manmafa'tinas ni' i mañainå-ta.", { estruktura: 'structure' }],
      ['i-latte-stones', 'p2', 'Dos påtte gi Latte: i haligi yan i tasa. I tasa i ulu.', {}],
      ['i-latte-stones', 'p4', 'I Latte un simbolo para i Chamorro siha. Ta rispeta i kutturå-ta.', { Ta: 'we (all of us)', rispeta: 'respect' }],
      ['i-taotaomona', 'p2', "Yanggen un hånao para i halom tåno', debi di un fanggågao lisensa.", { fanggågao: 'ask for' }],
    ] as const) {
      expect(page(story, id).chamorro).toBe(line);
      expect(taps(page(story, id))).toMatchObject(meanings);
    }
    const phrases = conversationScenarios.flatMap((scenario) => scenario.usefulPhrases.map(({ chamorro, english }) => `${chamorro} = ${english}`));
    expect(phrases).toContain('Kao guaha? = Is there? / Do you have?');
    expect(phrases).toContain("agapa' = right");
    const opening = (id: string) => conversationScenarios.find((scenario) => scenario.id === id)!.openingLine.chamorro;
    expect(opening('ordering-food')).toMatch(/^Håfa Adai! Buen binidu gi /);
    expect(opening('phone-call')).toBe('Håfa Adai! Hågu guihi? Este si Tiha Rosa. Håfa tatatmånu hao, neni?');
    expect(phrases.filter((phrase) => phrase === 'Håfa tatatmånu hao? = How are you?')).toHaveLength(2);
    expect(phrases).toContain('Kuånto bali-ña este? = How much is this?');
    expect(conversationScenarios.filter((scenario) => !scenario.titleChamorro).map((scenario) => scenario.id)).toEqual(['meeting-someone', 'market-shopping']);
  });

  it('shows the old forms nowhere in the app', () => {
    // The files hold escaped apostrophes, so read them as the learner would.
    const files = import.meta.glob(['../**/*.{ts,tsx,json}', '!../**/*.test.*', '!../test/**'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    expect(Object.keys(files).length).toBeGreaterThan(200);
    const oldForms = /hu na'an-hu|manelebra|mañetne|\bpilon\b|manrespeta|estuktut|fangågao|agupa'\W+(english: ')?right\b|tatatmånu\?\W+(english: ')?what do you have|chamorro: 'tuhu'/i;
    for (const [path, source] of Object.entries(files)) expect(source.replace(/\\'|’/g, "'").match(oldForms)?.[0], path).toBeUndefined();
  });
});
