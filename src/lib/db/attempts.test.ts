import { describe, it, expect, beforeEach } from 'vitest';
import { resetDb } from '../../../tests/test-db';
import type { Attempt } from '$lib/types';

import {
  accuracyOverTime,
  getAttempts,
  getAccuracyByCategory,
  getAccuracyByExercise,
  getLastPracticeDate,
  getPlaceAccuracyByExercise,
  getRecentFirstTries,
  getTodaysFailures,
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
    expect(accuracyOverTime(await getAttempts('es'), 1)).toMatchObject([half]);
  });
  it('in the recent attempts that seed difficulty', async () => {
    expect((await getRecentFirstTries(50, 'es')).map((a) => a.correct).sort()).toEqual([false, true]);
  });
});

it('a judgement counts for the category that was asked, whatever the word belongs to', async () => {
  await resetDb({
    words: [{ id: 'mesa', language: 'es', categories: ['household'] }],
    attempts: [
      attempt({ word_id: 'mesa', response: 'mesa', correct: false, asked_category: 'animals' }),
      attempt({ word_id: 'mesa', response: 'mesa', asked_category: 'household' }),
      attempt({ word_id: 'mesa' }),
    ],
  });
  expect(await getAccuracyByCategory('es')).toEqual([
    { category: 'household', accuracy: 100, correct: 2, total: 2 },
    { category: 'animals', accuracy: 0, correct: 0, total: 1 },
  ]);
});

it('fails a word in the category it was missed in, and not for a wrong tap', async () => {
  const judged = (word_id: string, over: Partial<Attempt>, minute: number) =>
    attempt({ word_id, exercise_type: 'generative-naming', correct: false, timestamp: new Date(new Date().setHours(0, minute, 0, 0)), ...over });
  await resetDb({
    attempts: [
      judged('playa', { asked_category: 'nature' }, 1),
      judged('playa', { asked_category: 'places', correct: true, response: 'playa' }, 2),
      judged('mesa', { asked_category: 'nature', response: 'mesa' }, 3),
      judged('río', { asked_category: 'nature' }, 4),
      judged('río', { asked_category: 'nature', correct: true, response: 'río' }, 5),
      judged('sol', { response: 'luna', exercise_type: 'yes-no' }, 6),
    ],
  });
  expect(await getTodaysFailures('es')).toEqual([
    { itemId: 'playa', exerciseType: 'generative-naming', category: 'nature' },
    { itemId: 'sol', exerciseType: 'yes-no', category: undefined },
  ]);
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

it('the last practice is the newest attempt, whatever the order of the rows', async () => {
  const on = (day: number) => attempt({ timestamp: new Date(2025, 11, day) });
  await resetDb({ attempts: [on(2), on(9), on(4)] });
  expect(await getLastPracticeDate('es')).toEqual(new Date(2025, 11, 9));
  await resetDb();
  expect(await getLastPracticeDate('es')).toBeUndefined();
});

it('the last practice ignores other languages and attempts dated after now', async () => {
  const now = Date.now();
  const past = new Date(now - 5 * 86_400_000);
  await resetDb({
    attempts: [
      attempt({ timestamp: past }),
      attempt({ timestamp: new Date(now - 1000), language: 'ca' }),
      attempt({ timestamp: new Date(now + 30 * 86_400_000) }),
    ],
  });
  expect(await getLastPracticeDate('es')).toEqual(past);
});
