import { describe, expect, it } from 'vitest';
import canonical from '../../../api/language_content/canonical_vocabulary.json';
import { readFileSync } from 'node:fs';
import audio from '../../public/audio_manifest.json';
import { DAY_MOMENTS, DAY_NUMBERS, EVERYDAY_PHRASES, STAR_WORD, guamNow, hasScene } from './day';

const entries = new Map(canonical.entries.map(entry => [entry.id, entry]));
const words = [...DAY_MOMENTS.flatMap(moment => [moment.phrase, ...(hasScene(moment) ? moment.objects : [])]), ...DAY_NUMBERS];

describe('the words on Home and in the day', () => {
  it.each(words.map(word => [word.chamorro, word] as const))('%s matches a reviewed entry and has a recording', (_text, word) => {
    const entry = entries.get(word.entryId);
    expect(entry?.recommended_teaching_term).toBe(word.chamorro);
    expect(['verified', 'source_backed']).toContain(entry?.review_status);
    expect(Object.keys(audio.words)).toContain(word.chamorro);
  });

  it.each(EVERYDAY_PHRASES)('$chamorro matches a reviewed entry and has a recording', phrase => {
    const entry = entries.get(phrase.entryId);
    expect(entry?.recommended_teaching_term).toBe(phrase.chamorro);
    expect(['verified', 'source_backed']).toContain(entry?.review_status);
    expect(Object.keys(audio.words)).toContain(phrase.soundKey);
  });

  it('takes the word for star from both dictionaries, and has its recording', () => {
    const source = (file: string) => JSON.parse(readFileSync(`../api/dictionary_data/${file}`, 'utf8'));
    expect(source('chamorro_english_dictionary_TOD.json')[STAR_WORD.chamorro.toLowerCase()].df).toBe('star');
    expect(source('chamoru_info_dictionary.json')[STAR_WORD.chamorro.toLowerCase()]).toMatch(/^noun\. a star\./);
    expect((audio.words as Record<string, { english: string }>)[STAR_WORD.chamorro].english).toBe(STAR_WORD.english);
  });

  it('keeps every tap target at 44px or more on a 320px screen', () => {
    for (const { box } of DAY_MOMENTS.filter(hasScene).flatMap(moment => moment.objects)) {
      expect(box[2]).toBeGreaterThanOrEqual(46);
      expect(box[3]).toBeGreaterThanOrEqual(46);
    }
  });
});

describe('guamNow', () => {
  it.each([
    ['2026-10-05T20:20:00Z', '6:20 AM', 0],
    ['2026-10-05T22:00:00Z', '8:00 AM', 1],
    ['2026-10-05T08:00:00Z', '6:00 PM', 2],
    ['2026-10-05T10:30:00Z', '8:30 PM', 3],
    ['2026-10-05T14:05:00Z', '12:05 AM', 3],
  ])('reads %s as %s on Guam', (iso, time, index) => {
    const now = guamNow(new Date(iso));
    expect(now.time.replace(/\s/g, ' ')).toBe(time);
    expect(now.index).toBe(index);
  });
});
