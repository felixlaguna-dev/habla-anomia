import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { resetDb } from '../../../tests/test-db';
import type { Attempt, ExerciseType } from '$lib/types';

import { getDailyPlan } from './daily-plan';

const TYPES: ExerciseType[] = [
  'picture-naming',
  'word-matching',
  'semantic-features',
  'yes-no',
  'odd-one-out',
];
const YESTERDAY = new Date(2026, 11, 22, 18, 0);
const TODAY = new Date(2026, 11, 23, 9, 0);

function attempt(exercise_type: ExerciseType, timestamp: Date, correct = true): Attempt {
  return { word_id: 'w', exercise_type, timestamp, correct, language: 'es' } as Attempt;
}

async function planTypes(attempts: Attempt[]) {
  await resetDb({ attempts });
  return (await getDailyPlan('es', TYPES)).map((p) => p.type);
}

describe('getDailyPlan', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date(2026, 11, 23, 20, 0), toFake: ['Date'] });
  });
  afterEach(() => vi.useRealTimers());

  it('offers the first three types to a new user and keeps them once completed', async () => {
    const plan = await planTypes([]);
    expect([...plan].sort()).toEqual(TYPES.slice(0, 3).sort());
    const done: Attempt[] = [];
    for (const type of plan) {
      done.push(attempt(type, TODAY));
      expect(await planTypes(done)).toEqual(plan);
    }
  });

  it('takes untried types first, then the weakest, unchanged by practice done today', async () => {
    const history = [
      attempt('picture-naming', YESTERDAY, true),
      attempt('word-matching', YESTERDAY, false),
      attempt('semantic-features', YESTERDAY, true),
      attempt('yes-no', YESTERDAY, true),
    ];
    const plan = await planTypes(history);
    expect(plan).toEqual(expect.arrayContaining(['odd-one-out', 'word-matching']));
    const today = [
      attempt('odd-one-out', TODAY),
      attempt('word-matching', TODAY),
      attempt('word-matching', TODAY),
      attempt('yes-no', TODAY, false),
    ];
    expect(await planTypes([...history, ...today])).toEqual(plan);
  });

  it('moves on the next day', async () => {
    const plan = await planTypes([attempt('picture-naming', YESTERDAY)]);
    expect(plan).toEqual(['word-matching', 'semantic-features', 'yes-no']);
  });

  it('marks types tried before today', async () => {
    await resetDb({ attempts: TYPES.slice(0, 4).map((t) => attempt(t, YESTERDAY)) });
    const plan = await getDailyPlan('es', TYPES);
    expect(plan.filter((p) => !p.tried).map((p) => p.type)).toEqual(['odd-one-out']);
  });

  it('lists naming exercises before the ones that rehearse the names', async () => {
    const types: ExerciseType[] = ['yes-no', 'semantic-features', 'sentence-completion', 'world-map'];
    await resetDb();
    expect((await getDailyPlan('es', types)).map((p) => p.type)).toEqual([
      'sentence-completion',
      'yes-no',
      'semantic-features',
    ]);
  });
});
