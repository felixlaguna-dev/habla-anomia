import { describe, it, expect } from 'vitest';
import { hasCategorySpread } from '$lib/types';

/** hasCategorySpread only reads categories. */
const wordWith = (categories: string[]) => ({ categories });

describe('hasCategorySpread', () => {
  it('is false for an empty list', () => {
    expect(hasCategorySpread([])).toBe(false);
  });

  it('is false when all words share one category', () => {
    expect(hasCategorySpread([
      wordWith(['food']),
      wordWith(['food']),
    ])).toBe(false);
  });

  it('is true when words span two categories', () => {
    expect(hasCategorySpread([
      wordWith(['food']),
      wordWith(['nature']),
    ])).toBe(true);
  });

  it('counts one multi-category word as a spread', () => {
    expect(hasCategorySpread([wordWith(['food', 'nature'])])).toBe(true);
  });

  it('counts words with no categories as nothing', () => {
    expect(hasCategorySpread([wordWith([]), wordWith(['food'])])).toBe(false);
  });
});
