import { describe, it, expect, vi, beforeEach } from 'vitest';
import { sortByDifficulty, mergeCategoryBuckets, generateSession } from './session-generator';
import { getWordsByCategory, getCategoryWordCounts } from '$lib/db/words';
import type { Category, Word } from '$lib/types';

// generateSession hits the DB layer; stub it so the category-sorting wiring
// (buckets → mergeCategoryBuckets) is testable without IndexedDB. Pure
// helpers (weightedSampleByDifficulty, shuffle) stay real.
vi.mock('$lib/db/database', () => ({ db: {} }));
vi.mock('$lib/db/words', () => ({
  getWordsByCategory: vi.fn(),
  getRandomWords: vi.fn(async () => []),
  getWordById: vi.fn(async () => undefined),
  getCategoryWordCounts: vi.fn(),
}));
vi.mock('$lib/db/attempts', () => ({
  getAccuracyByCategory: vi.fn(async () => []),
}));
vi.mock('./spaced-repetition', () => ({
  getDueWords: vi.fn(async () => []),
  getDueGeoIds: vi.fn(async () => new Set<string>()),
}));
vi.mock('./adaptive-difficulty', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./adaptive-difficulty')>();
  return { ...actual, getDifficultyLevel: vi.fn(async () => 3) };
});

/** Minimal factory for Word objects — only fields used by the sort matter. */
function makeWord(id: string, difficulty: 1 | 2 | 3 | 4 | 5, categories: Category[] = ['animals']): Word {
  return {
    id,
    word: id,
    categories,
    language: 'es',
    image_url: `/images/${id}.webp`,
    definition: '',
    features: { category: '', function: '', location: '', properties: '', associations: '' },
    phonetic: { first_sound: '', syllables: 1, rhyming_word: '', first_phonemes: '' },
    difficulty,
    tags: [],
  };
}

describe('sortByDifficulty', () => {
  it('sorts words ascending by difficulty', () => {
    const words = [
      makeWord('d5', 5),
      makeWord('d1', 1),
      makeWord('d3', 3),
      makeWord('d2', 2),
      makeWord('d4', 4),
    ];
    const result = sortByDifficulty(words);
    expect(result.map(w => w.difficulty)).toEqual([1, 2, 3, 4, 5]);
  });

  it('preserves all elements', () => {
    const words = Array.from({ length: 10 }, (_, i) => makeWord(`w${i}`, ((i % 5) + 1) as 1 | 2 | 3 | 4 | 5));
    const result = sortByDifficulty(words);
    expect(new Set(result.map(w => w.id))).toEqual(new Set(words.map(w => w.id)));
  });

  it('does not mutate the original array', () => {
    const words = [makeWord('a', 3), makeWord('b', 1)];
    const snapshot = words.map(w => w.id);
    sortByDifficulty(words);
    expect(words.map(w => w.id)).toEqual(snapshot);
  });
});

describe('mergeCategoryBuckets', () => {
  it('dedupes a multi-category word sampled into two buckets', () => {
    // A word in ['food', 'nature'] is drawn by both category pools
    const shared = makeWord('multi', 3, ['food', 'nature']);
    const a = makeWord('a', 1, ['food']);
    const b = makeWord('b', 2, ['nature']);
    const merged = mergeCategoryBuckets([[shared, a], [shared, b]], 10);
    expect(merged.filter(w => w.id === 'multi')).toHaveLength(1);
    expect(new Set(merged.map(w => w.id))).toEqual(new Set(['multi', 'a', 'b']));
  });

  it('caps the merged list at wordCount', () => {
    const merged = mergeCategoryBuckets(
      [[makeWord('a', 1)], [makeWord('b', 2)], [makeWord('c', 3)], [makeWord('d', 4)]],
      2
    );
    expect(merged).toHaveLength(2);
    expect(new Set(merged.map(w => w.id)).size).toBe(2);
  });

  it('dedupes before capping, so the cap never leaves a duplicate in', () => {
    const shared = makeWord('multi', 3, ['food', 'nature']);
    const others = ['a', 'b', 'c'].map((id, i) => makeWord(id, ((i + 1) as 1 | 2 | 3)));
    // 5 slots, 4 unique words — the duplicate must not pad the count
    const merged = mergeCategoryBuckets([[shared], [shared, ...others]], 5);
    expect(merged).toHaveLength(4);
    expect(new Set(merged.map(w => w.id)).size).toBe(4);
  });

  it('does not mutate the input buckets', () => {
    const bucket = [makeWord('a', 1), makeWord('b', 2)];
    const snapshot = bucket.map(w => w.id);
    mergeCategoryBuckets([bucket], 1);
    expect(bucket.map(w => w.id)).toEqual(snapshot);
  });

  it('returns an empty list for empty buckets', () => {
    expect(mergeCategoryBuckets([[], []], 10)).toEqual([]);
  });
});

describe("generateSession('category-sorting')", () => {
  // Pools sized <= perCat so weighted sampling returns them whole — the
  // multi-category word lands in BOTH buckets deterministically.
  const multi = makeWord('multi', 3, ['food', 'nature']);
  const foodPool = [multi, makeWord('f1', 1, ['food']), makeWord('f2', 2, ['food'])];
  const naturePool = [multi, makeWord('n1', 1, ['nature']), makeWord('n2', 2, ['nature'])];

  beforeEach(() => {
    vi.mocked(getWordsByCategory).mockImplementation(
      async (cat) => (cat === 'food' ? foodPool : naturePool)
    );
    vi.mocked(getCategoryWordCounts).mockImplementation(
      async () => new Map([['food', 3], ['nature', 3]])
    );
  });

  it('dedupes a multi-category word drawn by both category pools', async () => {
    const plan = await generateSession('es', 'category-sorting', 6);
    const ids = plan.words.map(w => w.id);
    expect(ids.filter(id => id === 'multi')).toHaveLength(1);
    expect(new Set(ids).size).toBe(ids.length);
    // 6 slots, 5 unique words — the duplicate must not pad the session
    expect(plan.words).toHaveLength(5);
  });
});
