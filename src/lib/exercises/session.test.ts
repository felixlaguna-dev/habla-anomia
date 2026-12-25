import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { resetDb } from '../../../tests/test-db';
import { WORDS_ES } from '$lib/data/words-es';
import { db } from '$lib/db/database';
import { addDays } from '$lib/engine/spaced-repetition';
import { hasCategorySpread, type ExerciseType, type Word, type SpacedRepetitionEntry, type Person } from '$lib/types';
import { EXERCISE_REGISTRY, getExerciseMeta } from './registry';
import { FIGURE_BANKS } from './sources/figures';
import { prepareFailureReviews, prepareSession } from './session';
import { FAMOUS_TRIAGE_KEY } from './famous-triage';
import { FAMOUS } from '$lib/data/people/famous';

const NOW = new Date(2026, 11, 23, 10);
const card = (word_id: string, interval: number, inDays: number): SpacedRepetitionEntry => ({
  word_id, interval, ease_factor: 2.5, next_review: addDays(NOW, inDays), language: 'es',
});
const prepare = (type: ExerciseType, category?: string) =>
  prepareSession(getExerciseMeta(type)!, 'es', 10, category);
const withCategory = (category: string) =>
  WORDS_ES.filter((w) => (w.categories as string[]).includes(category));
const people = (n: number): Person[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `person-${i}`, name: `Nombre ${i}`, relation: 'Tu hija', sex: 'f',
    photo: new Blob(['x'], { type: 'image/jpeg' }), created_at: i,
  }));

beforeAll(() => resetDb({ words: WORDS_ES }));
beforeEach(async () => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  await db.spacedRepetition.clear();
  await db.attempts.clear();
  await db.people.clear();
  await db.settings.delete(FAMOUS_TRIAGE_KEY);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('prepareSession', () => {
  it.each(EXERCISE_REGISTRY.map((meta) => meta.type))('gives a new user a session of %s', async (type) => {
    // Mi gente has no bank of its own: the helper adds the people.
    if (type === 'faces') await db.people.bulkAdd(people(10));
    // The famous deck only holds the people the triage chose for practice.
    if (type === 'famous-faces') {
      await db.settings.put({
        key: FAMOUS_TRIAGE_KEY,
        value: Object.fromEntries(FAMOUS.slice(0, 10).map((person) => [person.id, 'tip'])),
      });
    }
    const { items, level } = await prepare(type);
    // Seven continents are all a beginner can be asked on the world map.
    expect(items).toHaveLength(type === 'world-map' ? 7 : 10);
    expect(level).toBe(1);
  });

  it('reviews due words first, only of the chosen category', async () => {
    const food = withCategory('food').slice(0, 4);
    await db.spacedRepetition.bulkAdd([
      ...withCategory('animals').map((w) => card(w.id, 20, -3)),
      ...food.map((w) => card(w.id, 20, -1)),
      card('country-fra', 1, -9), // of another source
    ]);
    const ids = (await prepare('picture-naming', 'food')).items.map((i) => i.id);
    expect(ids).toEqual(expect.arrayContaining(food.map((w) => w.id)));
    expect(ids.every((id) => withCategory('food').some((w) => w.id === id))).toBe(true);
    expect(ids).toHaveLength(10);
  });

  it('gives opposites and synonyms words with an opposite or a synonym', async () => {
    const { items } = await prepare('opposites-synonyms');
    expect(items.length).toBeGreaterThan(0);
    expect(
      (items as Word[]).every((w) => !!w.opposite?.trim() || (w.synonyms?.length ?? 0) > 0)
    ).toBe(true);
  });

  it('uses the level stored for the exercise', async () => {
    await db.settings.put({ key: 'difficulty_levels', value: { 'yes-no': 4, 'picture-naming': 1 } });
    const { items, level } = await prepare('yes-no');
    await db.settings.delete('difficulty_levels');
    expect(level).toBe(4);
    expect(items.reduce((sum, i) => sum + i.difficulty, 0) / 10).toBeGreaterThan(2);
  });

  it('treats an exercise that rehearses the name as support, not as naming', async () => {
    const due = withCategory('food').slice(0, 10);
    await db.spacedRepetition.bulkAdd(due.map((w) => card(w.id, 20, -1)));
    const { items } = await prepare('semantic-features');
    expect(items.filter((i) => due.some((w) => w.id === i.id))).toEqual([]);
  });

  it('puts the chosen category first in exercises about categories', async () => {
    await db.spacedRepetition.bulkAdd(withCategory('tools').slice(0, 5).map((w) => card(w.id, 1, 1)));
    for (let i = 0; i < 5; i++) {
      expect((await prepare('generative-naming', 'music')).category).toBe('music');
      const sorting = await prepare('category-sorting', 'music');
      expect(sorting.category).toBe('music');
      expect(sorting.items.some((item) => item.categories.includes('music'))).toBe(true);
    }
  });

  it('is a normal session in a chosen category when the learning set is full of others', async () => {
    await db.spacedRepetition.bulkAdd(withCategory('vehicles').slice(0, 10).map((w) => card(w.id, 3, 1)));
    expect((await prepare('picture-naming')).items.every((i) => withCategory('vehicles').some((w) => w.id === i.id))).toBe(true);
    expect((await prepare('picture-naming', 'music')).items).toHaveLength(10);
  });

  it('shows mostly the words being learned in a support exercise', async () => {
    const learning = ['animals', 'food', 'places', 'tools', 'music'].flatMap((c) => withCategory(c).slice(0, 2));
    await db.spacedRepetition.bulkAdd(learning.map((w) => card(w.id, 1, 1)));
    const { items } = await prepare('yes-no');
    expect(items.filter((i) => learning.some((w) => w.id === i.id))).toHaveLength(6);
  });

  it('builds sorting bins from the words being learned, always at least two', async () => {
    const learning = withCategory('tools').slice(0, 10);
    await db.spacedRepetition.bulkAdd(learning.map((w) => card(w.id, 1, 1)));
    for (let i = 0; i < 15; i++) {
      const { items } = await prepareSession(getExerciseMeta('category-sorting')!, 'es', 5);
      expect(items).toHaveLength(5);
      expect(hasCategorySpread(items)).toBe(true);
      expect(items.filter((item) => learning.some((w) => w.id === item.id))).toHaveLength(3);
    }
  });

  it('keeps generative naming to one category, that of a word being learned', async () => {
    await db.spacedRepetition.add(card(withCategory('music')[0].id, 1, 1));
    const { items, category } = await prepare('generative-naming');
    expect(items.every((i) => i.categories.includes(category!))).toBe(true);
    expect(withCategory('music')[0].categories[0]).toBe(category);
  });
});

describe('prepareFailureReviews', () => {
  const attempt = (word_id: string, exercise_type: ExerciseType, correct: boolean, hour: number) => ({
    word_id, exercise_type, correct, response: '', language: 'es', timestamp: new Date(2026, 11, 23, hour),
  });

  it('finds what is still failed today, in every source, and nothing else', async () => {
    const [cleared, failed] = WORDS_ES;
    await db.attempts.bulkAdd([
      attempt(cleared.id, 'picture-naming', false, 8),
      attempt(cleared.id, 'picture-naming', true, 9),
      attempt(failed.id, 'picture-naming', false, 9),
      attempt('removed-word', 'picture-naming', false, 9),
      attempt('removed-word', 'yes-no', false, 9),
      attempt('country-fra', 'world-map', false, 9),
      { ...attempt(cleared.id, 'yes-no', false, 9), timestamp: addDays(NOW, -1) },
    ] as never[]);
    const { reviews, notLoaded } = await prepareFailureReviews('es');
    expect(notLoaded).toBe(0);
    expect(reviews.map(({ meta, items }) => [meta.type, items.map((i) => i.word)])).toEqual([
      ['picture-naming', [failed.word]],
      ['world-map', ['Francia']],
    ]);
  });

  it('reviews an exercise about one category once for each that was asked', async () => {
    const id = (word: string) => WORDS_ES.find((w) => w.word === word)!.id;
    const missed = (word: string, asked_category?: string) =>
      ({ ...attempt(id(word), 'generative-naming', false, 9), ...(asked_category && { asked_category }) });
    await db.attempts.bulkAdd([
      missed('playa', 'places'), missed('hotel', 'places'), missed('playa', 'nature'),
      missed('tren'), // from before the category asked was recorded
      { ...missed('mesa', 'places'), response: 'mesa' }, // a wrong tap
    ] as never[]);
    const { reviews } = await prepareFailureReviews('es');
    expect(reviews.map(({ category, items }) => [category, items.map((i) => i.word)])).toEqual([
      ['places', ['playa', 'hotel']],
      ['nature', ['playa']],
      ['vehicles', ['tren']],
    ]);
  });

  it('reviews what it can load and counts what it cannot', async () => {
    const [failed] = WORDS_ES;
    vi.spyOn(FIGURE_BANKS.world, 'loadFigure').mockRejectedValue(new Error('offline'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await db.attempts.bulkAdd([
      attempt('country-fra', 'world-map', false, 9),
      attempt('continent-asia', 'world-map', false, 9),
    ] as never[]);
    expect(await prepareFailureReviews('es')).toEqual({ reviews: [], notLoaded: 2 });

    await db.attempts.bulkAdd([
      attempt(failed.id, 'picture-naming', false, 9),
      attempt('province-bi', 'spain-map', false, 9),
    ] as never[]);
    const { reviews, notLoaded } = await prepareFailureReviews('es');
    expect(reviews.map(({ meta, items }) => [meta.type, items.map((i) => i.word)])).toEqual([
      ['picture-naming', [failed.word]],
      ['spain-map', ['Bizkaia']],
    ]);
    expect(notLoaded).toBe(2);
    expect(warn).toHaveBeenCalled();
  });
});
