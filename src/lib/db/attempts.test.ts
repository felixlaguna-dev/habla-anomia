import { describe, it, expect, beforeEach } from 'vitest';
import { resetDb } from '../../../tests/test-db';
import type { Attempt } from '$lib/types';

import {
  getAccuracyByCategory,
  getAccuracyByExercise,
  getAccuracyOverTime,
  getPlaceAccuracyByExercise,
  getRecentFirstTries,
} from './attempts';

const attempt = (over: Partial<Attempt>): Attempt => ({
  word_id: 'gato', exercise_type: 'world-map', correct: true, response: '', timestamp: new Date(), language: 'es', ...over,
});

beforeEach(() => resetDb({
  words: [{ id: 'gato', language: 'es', categories: ['animals'] }],
  attempts: [
    attempt({}),
    attempt({ correct: false, direction: 'name' }),
    attempt({ repeat: true }),
    attempt({ correct: false, direction: 'place' }),
    attempt({ direction: 'place' }),
    attempt({ direction: 'place' }),
    attempt({ direction: 'place', repeat: true }),
  ],
}));

const half = { accuracy: 50, correct: 1, total: 2 };

describe('accuracy counts first presentations and leaves place-finding out', () => {
  it('by exercise', async () => {
    expect(await getAccuracyByExercise('es')).toEqual([{ exercise_type: 'world-map', ...half }]);
  });
  it('by category', async () => {
    expect(await getAccuracyByCategory('es')).toEqual([{ category: 'animals', ...half }]);
  });
  it('over time', async () => {
    expect(await getAccuracyOverTime(1, 'es')).toMatchObject([half]);
  });
  it('in the recent attempts that seed difficulty', async () => {
    expect((await getRecentFirstTries(50, 'es')).map((a) => a.correct).sort()).toEqual([false, true]);
  });
});

it('place-finding has its own accuracy', async () => {
  const [row] = await getPlaceAccuracyByExercise('es');
  expect(row).toMatchObject({ exercise_type: 'world-map', correct: 2, total: 3 });
});

it('recent attempts come newest first, before the count is applied', async () => {
  const on = (day: number, response: string) => attempt({ response, timestamp: new Date(2026, 11, day) });
  await resetDb({ attempts: [on(2, 'middle'), on(1, 'oldest'), on(3, 'newest')] });
  expect((await getRecentFirstTries(2, 'es')).map((a) => a.response)).toEqual(['newest', 'middle']);
});
