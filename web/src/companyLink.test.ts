import { describe, expect, it } from 'vitest';

// Our address has a hyphen. The name without it isn't ours, so nothing may link there.
const files = import.meta.glob<string>('./**/*.{ts,tsx,css,json}', { query: '?raw', import: 'default', eager: true });
const notOurs = new RegExp(['shimizu', 'technology\\.com'].join(''), 'i');

describe('the company address', () => {
  it('is never written without its hyphen', () => {
    expect(Object.keys(files).length).toBeGreaterThan(100);
    expect(Object.keys(files).filter(name => notOurs.test(files[name]))).toEqual([]);
  });

  it.each(['./components/AboutPage.tsx', './components/SupportPage.tsx'])('is linked from %s', name => {
    expect(files[name]).toContain('href="https://shimizu-technology.com"');
  });
});
