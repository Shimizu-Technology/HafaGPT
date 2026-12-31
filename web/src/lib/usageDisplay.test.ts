import { describe, expect, it } from 'vitest';
import { formatUsageSummary } from './usageDisplay';

describe('formatUsageSummary', () => {
  it('never exposes an unlimited sentinel', () => {
    expect(formatUsageSummary(4, -1)).toBe('Unlimited today');
    expect(formatUsageSummary(4, Number.POSITIVE_INFINITY)).toBe('Unlimited today');
  });

  it('keeps its line but says nothing until the limit is known', () => {
    expect(formatUsageSummary(4, undefined)).toBe('\u00a0');
  });

  it('formats bounded usage honestly', () => {
    expect(formatUsageSummary(2, 10)).toBe('2/10 used today');
  });
});
