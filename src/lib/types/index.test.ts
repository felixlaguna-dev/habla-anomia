import { describe, it, expect } from 'vitest';
import { hasCategorySpread } from '$lib/types';
import type { Category } from '$lib/types';

/** Minimal word-shaped object — hasCategorySpread only reads categories. */
function wordWith(categories?: Category[], legacyCategory?: Category) {
  return { categories, category: legacyCategory };
}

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
    expect(hasCategorySpread([wordWith(), wordWith(['food'])])).toBe(false);
  });

  it('supports legacy words with only the `category` field', () => {
    expect(hasCategorySpread([
      wordWith(undefined, 'food'),
      wordWith(undefined, 'nature'),
    ])).toBe(true);
    expect(hasCategorySpread([
      wordWith(undefined, 'food'),
      wordWith(undefined, 'food'),
    ])).toBe(false);
  });
});
