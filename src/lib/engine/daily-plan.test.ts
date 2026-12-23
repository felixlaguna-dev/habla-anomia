import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fakeTable } from '../../../tests/fake-table';
import type { Attempt, ExerciseType } from '$lib/types';

const tables = vi.hoisted(() => ({ db: {} as Record<string, unknown> }));
vi.mock('$lib/db/database', () => tables);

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
  tables.db.attempts = fakeTable(attempts);
  return (await getDailyPlan('es', TYPES)).map((p) => p.type);
}

describe('getDailyPlan', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 23, 20, 0));
  });
  afterEach(() => vi.useRealTimers());

  it('offers the first three types to a new user and keeps them once completed', async () => {
    const plan = await planTypes([]);
    expect(plan).toEqual(TYPES.slice(0, 3));
    const done: Attempt[] = [];
    for (const type of plan) {
      done.push(attempt(type, TODAY));
      expect(await planTypes(done)).toEqual(plan);
    }
  });

  it('puts untried types first, then the weakest, unchanged by practice done today', async () => {
    const history = [
      attempt('picture-naming', YESTERDAY, true),
      attempt('word-matching', YESTERDAY, false),
      attempt('semantic-features', YESTERDAY, true),
      attempt('yes-no', YESTERDAY, true),
    ];
    const plan = await planTypes(history);
    expect(plan.slice(0, 2)).toEqual(['odd-one-out', 'word-matching']);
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
    tables.db.attempts = fakeTable(TYPES.slice(0, 4).map((t) => attempt(t, YESTERDAY)));
    const plan = await getDailyPlan('es', TYPES);
    expect(plan.map((p) => p.tried)).toEqual([false, true, true]);
  });
});
