import { describe, it, expect, vi, beforeEach } from 'vitest';
import { resetDb } from '../../../tests/test-db';
import type { Category, SpacedRepetitionEntry, Word } from '$lib/types';

// Real scheduler + real session generator over a real database, so the due
// queue and the session's category filter are tested together.
vi.mock('./adaptive-difficulty', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./adaptive-difficulty')>()),
  getDifficultyLevel: vi.fn(async () => 1),
}));

import { addDays } from './spaced-repetition';
import { generateSession } from './session-generator';
import { getDueGeoIds, getDueWords } from '$lib/db/cards';
import { getGeoBank } from '$lib/data/geo/geo-session';
import { WORDS_ES } from '$lib/data/words-es';

const PAST = new Date(2020, 0, 1);
const FUTURE = addDays(new Date(), 1);

function word(id: string, category: Category): Word {
  return {
    id,
    word: id,
    categories: [category],
    language: 'es',
    image_url: `/images/${id}.webp`,
    definition: '',
    features: { category, function: '', location: '', properties: '', associations: '' },
    phonetic: { first_sound: '', syllables: 1, rhyming_word: '', first_phonemes: '' },
    difficulty: 3,
    tags: [],
  };
}

function card(word_id: string, next_review: Date): SpacedRepetitionEntry {
  return { word_id, next_review, interval: 1, ease_factor: 2.5, language: 'es' };
}

const many = (prefix: string, category: Category, n: number) =>
  Array.from({ length: n }, (_, i) => word(`${prefix}${i}`, category));

const seed = (words: Word[], spacedRepetition: SpacedRepetitionEntry[]) =>
  resetDb({ words, spacedRepetition });

describe('due words in a category session', () => {
  const animals = many('animal', 'animals', 10);
  const food = many('food', 'food', 20);

  beforeEach(async () => {
    // Ten due animals come first in the queue; three foods are due after them.
    await seed(
      [...animals, ...food],
      [
        ...animals.map((w) => card(w.id, PAST)),
        ...food.map((w, i) => card(w.id, i >= 17 ? PAST : FUTURE)),
      ]
    );
  });

  it('includes every due word of the category even when other categories fill the queue', async () => {
    const { words } = await generateSession('es', 'picture-naming', 5, { category: 'food' });
    const ids = words.map((w) => w.id);
    expect(ids).toEqual(expect.arrayContaining(['food17', 'food18', 'food19']));
    expect(ids).toHaveLength(5);
    expect(words.every((w) => w.categories.includes('food'))).toBe(true);
  });

  it('takes due words in queue order when no category is chosen', async () => {
    const due = await getDueWords('es', 5);
    expect(due.map((w) => w.id)).toEqual(['animal0', 'animal1', 'animal2', 'animal3', 'animal4']);
  });
});

// Many sessions over the whole word bank: slow on fake-indexeddb, so more time.
describe('never-seen words are new, not due', { timeout: 60_000 }, () => {
  const RUNS = 8;
  const sessions = (options = {}) =>
    Promise.all(
      Array.from({ length: RUNS }, async () =>
        (await generateSession('es', 'picture-naming', 10, options)).words
      )
    );
  const meanDifficulty = (words: Word[]) =>
    words.reduce((sum, w) => sum + w.difficulty, 0) / words.length;

  // A brand-new user on the real word bank, at the easiest level (1).
  beforeEach(() => seed(WORDS_ES, []));

  it('leaves unseen words out of the due queue', async () => {
    expect(await getDueWords('es', 10)).toEqual([]);
    await seed(WORDS_ES, [card(WORDS_ES[3].id, PAST), card(WORDS_ES[4].id, FUTURE)]);
    expect((await getDueWords('es', 10)).map((w) => w.id)).toEqual([WORDS_ES[3].id]);
  });

  it('gives a new user a varied, easy general session', async () => {
    const all = await sessions();
    for (const words of all) expect(new Set(words.map((w) => w.id)).size).toBe(10);
    expect(new Set(all.map((words) => words.map((w) => w.id).sort().join())).size).toBeGreaterThan(1);
    expect(new Set(all.flat().flatMap((w) => w.categories)).size).toBeGreaterThan(3);
    expect(meanDifficulty(all.flat())).toBeLessThan(meanDifficulty(WORDS_ES));
  });

  it('keeps new-user category practice in the category and near their level', async () => {
    const tools = WORDS_ES.filter((w) => w.categories.includes('tools'));
    const all = await sessions({ category: 'tools' });
    for (const words of all) {
      expect(words).toHaveLength(10);
      expect(words.every((w) => w.categories.includes('tools'))).toBe(true);
    }
    expect(new Set(all.map((words) => words.map((w) => w.id).sort().join())).size).toBeGreaterThan(1);
    expect(meanDifficulty(all.flat())).toBeLessThan(meanDifficulty(tools));
  });
});

describe('scheduler rows of removed geo entities', () => {
  const removed = ['capital-province-c', 'capital-province-ba'];

  it('are ignored by the geo queue', async () => {
    await seed([], [...removed, 'capital-province-o'].map((id) => card(id, PAST)));
    const bankIds = new Set(getGeoBank('spain-map').map((e) => e.id));
    expect(await getDueGeoIds('es', bankIds, 10)).toEqual(['capital-province-o']);
  });

  it('never consume the word queue budget', async () => {
    await seed(many('w', 'food', 2), [...removed, 'w0', 'w1'].map((id) => card(id, PAST)));
    const { words } = await generateSession('es', 'picture-naming', 2);
    expect(words.map((w) => w.id).sort()).toEqual(['w0', 'w1']);
    expect((await getDueWords('es', 2)).map((w) => w.id)).toEqual(['w0', 'w1']);
  });
});

describe('the due map queue', () => {
  it('returns the longest overdue first and leaves out what is not due', async () => {
    const overdue = (id: string, days: number) => card(id, addDays(new Date(), -days));
    await seed([], [overdue('b', 2), card('later', FUTURE), overdue('c', 1), overdue('a', 9)]);
    const ids = new Set(['a', 'b', 'c', 'later']);
    expect(await getDueGeoIds('es', ids, 10)).toEqual(['a', 'b', 'c']);
    expect(await getDueGeoIds('es', ids, 2)).toEqual(['a', 'b']);
  });
});
