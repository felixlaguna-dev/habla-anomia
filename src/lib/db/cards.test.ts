import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { resetDb } from '../../../tests/test-db';
import type { SpacedRepetitionEntry } from '$lib/types';
import { getSRStats, isMasteryStillLower } from './cards';

const at = (day: number, hour = 12) => new Date(2026, 11, day, hour);
const card = (word_id: string, interval: number, next_review: Date): SpacedRepetitionEntry => ({
  word_id, interval, next_review, ease_factor: 2.5, language: 'es',
});
const seed = (...spacedRepetition: SpacedRepetitionEntry[]) =>
  resetDb({ words: ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, language: 'es' })), spacedRepetition });

beforeEach(() => {
  vi.useFakeTimers({ now: at(23, 9), toFake: ['Date'] });
});
afterEach(() => vi.useRealTimers());

describe('getSRStats', () => {
  it('counts due words by calendar day', async () => {
    await seed(
      card('a', 3, at(20)),
      card('b', 3, at(23, 22)), // due today, later than the current time
      card('c', 3, at(24, 0))
    );
    expect((await getSRStats('es')).due).toBe(2);
  });

  it('puts every word in exactly one of new, learning and mastered (28 days or more)', async () => {
    await seed(card('a', 1, at(24)), card('b', 27, at(24)), card('c', 28, at(24)));
    expect(await getSRStats('es')).toEqual({ due: 0, learning: 2, mastered: 1, new: 2 });
  });

  it('ignores cards that are not for a word of the bank', async () => {
    await seed(card('country-fra', 1, at(20)), card('country-ita', 90, at(24)), card('removed-word', 40, at(20)));
    expect(await getSRStats('es')).toEqual({ due: 0, learning: 0, mastered: 0, new: 5 });
  });
});

describe('isMasteryStillLower', () => {
  it('until today\'s count catches up with the one of the previous version', async () => {
    await resetDb({ settings: [{ key: 'formerly_mastered', value: 2 }] });
    expect([await isMasteryStillLower(0), await isMasteryStillLower(1)]).toEqual([true, true]);
    expect([await isMasteryStillLower(2), await isMasteryStillLower(3)]).toEqual([false, false]);
  });

  it('never for a new user', async () => {
    await resetDb();
    expect(await isMasteryStillLower(0)).toBe(false);
  });
});
