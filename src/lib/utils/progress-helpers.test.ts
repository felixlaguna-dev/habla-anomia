import { describe, expect, it } from 'vitest';
import { formatDuration } from './progress-helpers';

const MINUTE = 60_000;
const NBSP = '\u00a0';

describe('formatDuration', () => {
  it.each([
    [0, '0 min'],
    [45 * MINUTE, '45 min'],
    [220 * MINUTE, '3 h 40 min'],
    [20 * 60 * MINUTE, '20 h'],
    [20 * 60 * MINUTE - 1, '19 h 59 min'],
  ])('%d ms → %s', (ms, text) => expect(formatDuration(ms).replaceAll(NBSP, ' ')).toBe(text));

  it('keeps each number on the same line as its unit', () => {
    expect(formatDuration(220 * MINUTE)).toBe(`3${NBSP}h 40${NBSP}min`);
  });
});
