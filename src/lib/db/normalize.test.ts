import { describe, it, expect } from 'vitest';
import {
  normalizeAttempt,
  normalizeCard,
  normalizeCards,
  normalizeSession,
  type StoredCard,
} from './normalize';
import type { SpacedRepetitionEntry } from '$lib/types';

const TODAY = new Date(2026, 11, 23, 10, 0);
const v3 = (interval: number | null, next_review: StoredCard['next_review'], over: Partial<StoredCard> = {}): StoredCard => ({
  id: 4,
  word_id: 'gato',
  language: 'es',
  interval,
  ease_factor: 2.5,
  repetitions: 3,
  next_review,
  ...over,
});
const day = (d: Date) => [d.getFullYear(), d.getMonth() + 1, d.getDate()];
const SOON = new Date(2026, 11, 25, 9, 0);

describe('normalizeCard on v3 rows', () => {
  it.each([
    // interval, next_review → interval, next_review
    ['1 day, overdue', 1, new Date(2026, 4, 2, 18, 30), 1, [2026, 5, 2]],
    ['6 days, coming up', 6, new Date(2026, 11, 27, 9, 0), 6, [2026, 12, 27]],
    ['16 days, overdue', 16, new Date(2026, 10, 30, 9, 0), 16, [2026, 11, 30]],
    // Last review = 2027-06-01 − 250 days = 2026-09-24; plus 27 days.
    ['250 days, far ahead', 250, new Date(2027, 5, 1, 9, 0), 27, [2026, 10, 21]],
  ] as const)('%s', (_, interval, next, newInterval, newDay) => {
    const card = normalizeCard(v3(interval, next), TODAY);
    expect(card.interval).toBe(newInterval);
    expect(day(card.next_review)).toEqual(newDay);
  });

  it('drops repetitions and keeps identity', () => {
    const card = normalizeCard(v3(6, SOON), TODAY);
    expect(card).not.toHaveProperty('repetitions');
    expect(card).toMatchObject({ id: 4, word_id: 'gato', language: 'es' });
  });

  it('recognises a v3 row whose repetitions are 0', () => {
    const card = normalizeCard(v3(60, SOON, { repetitions: 0 }), TODAY);
    expect(card.interval).toBe(27);
    expect(card).not.toHaveProperty('repetitions');
  });

  it('recognises a row whose repetitions overflowed to null', () => {
    const card = normalizeCard(v3(60, SOON, { repetitions: null }), TODAY);
    expect(card.interval).toBe(27);
    expect(card).not.toHaveProperty('repetitions');
  });

  it('revives a date string into a Date', () => {
    const card = normalizeCard(v3(6, SOON.toISOString()), TODAY);
    expect(card.next_review).toBeInstanceOf(Date);
    expect(day(card.next_review)).toEqual([2026, 12, 25]);
  });

  it('brings an ease the old scheduler let grow back into range', () => {
    expect(normalizeCard(v3(6, SOON, { ease_factor: 3.4 }), TODAY).ease_factor).toBe(2.5);
    expect(normalizeCard(v3(6, SOON, { ease_factor: 1.9 }), TODAY).ease_factor).toBe(1.9);
  });
});

describe.each([['v3', { repetitions: 3 }], ['current', { repetitions: undefined }]])('damaged values in a %s row', (_, over) => {
  it.each([
    ['Invalid Date, huge interval', 120_000_000, new Date(NaN)],
    ['null date', 6, null],
    ['missing date', 6, undefined as unknown as null],
    ['unreadable date', 6, 'soon'],
  ])('%s: due today', (_, interval, next) => {
    expect(day(normalizeCard(v3(interval, next, over), TODAY).next_review)).toEqual([2026, 12, 23]);
  });

  it.each([0, -4, NaN, Infinity, null])('interval %s becomes 1 day', (interval) => {
    const card = normalizeCard(v3(interval, SOON, over), TODAY);
    expect(card.interval).toBe(1);
    expect(day(card.next_review)).toEqual([2026, 12, 25]);
  });

  it.each([NaN, Infinity, null])('ease %s becomes the initial 2.5', (ease_factor) => {
    expect(normalizeCard(v3(6, SOON, { ...over, ease_factor }), TODAY).ease_factor).toBe(2.5);
  });
});

describe('normalizeCard on current rows', () => {
  const mastered: SpacedRepetitionEntry = {
    id: 1,
    word_id: 'gato',
    language: 'es',
    interval: 28,
    ease_factor: 2.4,
    next_review: new Date(2027, 0, 11, 12),
  };

  it('keeps a mastered card mastered, so a new backup restores what it saved', () => {
    expect(normalizeCard(JSON.parse(JSON.stringify(mastered)), TODAY)).toEqual(mastered);
  });

  it('caps an interval above the ceiling at 28 days, from the same last review', () => {
    // Last review = 2027-06-01 − 200 days = 2026-11-13; plus 28 days.
    const card = normalizeCard({ ...mastered, interval: 200, next_review: new Date(2027, 5, 1) }, TODAY);
    expect(card.interval).toBe(28);
    expect(day(card.next_review)).toEqual([2026, 12, 11]);
  });

  it('is idempotent on a migrated card', () => {
    const once = normalizeCard(v3(250, new Date(2027, 5, 1)), TODAY);
    expect(normalizeCard(once, TODAY)).toEqual(once);
  });
});

describe('normalizeCards keeps one card per item and language', () => {
  const pick = (...rows: StoredCard[]) =>
    normalizeCards(rows, TODAY).map((c) => [c.word_id, c.language, c.interval, c.id]);

  it('the smallest interval, wherever it is in the list', () => {
    const [a, b, c] = [v3(16, SOON, { id: 1 }), v3(1, SOON, { id: 2 }), v3(6, SOON, { id: 3 })];
    for (const rows of [[a, b, c], [b, c, a], [c, a, b]]) expect(pick(...rows)).toEqual([['gato', 'es', 1, 2]]);
  });

  it('on equal intervals, the one due first', () => {
    const later = v3(6, new Date(2026, 11, 27), { id: 1 });
    const sooner = v3(6, SOON, { id: 2 });
    expect(pick(later, sooner)).toEqual([['gato', 'es', 6, 2]]);
    expect(pick(sooner, later)).toEqual([['gato', 'es', 6, 2]]);
  });

  it('keeps other items and other languages', () => {
    expect(
      pick(v3(6, SOON, { id: 1 }), v3(1, SOON, { id: 2, language: 'ca' }), v3(3, SOON, { id: 3, word_id: 'perro' }))
    ).toHaveLength(3);
  });
});

describe('other tables with dates', () => {
  it('revives attempt timestamps', () => {
    const row = { word_id: 'gato', exercise_type: 'yes-no', correct: true, response: 'sí', language: 'es' } as const;
    expect(normalizeAttempt({ ...row, timestamp: SOON.toISOString() })).toEqual({ ...row, timestamp: SOON });
  });

  it('revives session dates and leaves an open session open', () => {
    const session = {
      exercises_completed: 5, accuracy: 80, language: 'es' as const, exercise_types: [], started_at: TODAY.toISOString(),
    };
    expect(normalizeSession({ ...session, ended_at: SOON.toISOString() })).toEqual({ ...session, started_at: TODAY, ended_at: SOON });
    expect(normalizeSession(session)).toEqual({ ...session, started_at: TODAY });
  });
});
