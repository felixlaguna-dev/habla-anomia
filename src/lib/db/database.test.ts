import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import Dexie from 'dexie';
import type { HablaAnomiaDB } from './database';

const NOW = new Date(2026, 11, 23, 10, 0);
const day = (offset: number) => new Date(2026, 11, 23 + offset, 9, 30);
const noon = (offset: number) => new Date(2026, 11, 23 + offset, 12);

type Rows = Record<string, object[]>;
let db: HablaAnomiaDB;

/** Create a database as version 3 of the app left it, then open it with the app. */
async function upgrade(rows: Rows) {
  const old = new Dexie('habla-anomia');
  old.version(3).stores({
    words: 'id, word, language, difficulty',
    attempts: '++id, word_id, exercise_type, correct, timestamp, language',
    sessions: '++id, started_at, language',
    spacedRepetition: '++id, word_id, next_review, language, [word_id+language]',
    settings: 'key',
  });
  for (const [table, data] of Object.entries(rows)) await old.table(table).bulkAdd(data);
  old.close();

  vi.resetModules();
  ({ db } = await import('./database'));
  await db.open();
}

const v3Card = (word_id: string, interval: number, next_review: unknown, over: object = {}) => ({
  word_id, interval, next_review, ease_factor: 2.5, repetitions: 3, language: 'es', ...over,
});

beforeEach(async () => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  await Dexie.delete('habla-anomia');
});
afterEach(() => {
  db.close();
  vi.useRealTimers();
});

describe('upgrade from version 3', () => {
  it('rewrites every card', async () => {
    await upgrade({
      spacedRepetition: [
        v3Card('short', 6, day(2), { ease_factor: 3.1 }),
        v3Card('long', 250, day(200)),
        v3Card('never-passed', 60, day(10), { repetitions: 0 }),
        v3Card('imported', 6, day(-1).toISOString()),
        v3Card('frozen', 120_000_000, new Date(NaN)),
      ],
    });
    expect(db.verno).toBe(5);
    const row = (word_id: string, interval: number, next_review: Date) => ({
      word_id, interval, next_review, ease_factor: 2.5, language: 'es', id: expect.any(Number),
    });
    expect(await db.spacedRepetition.toArray()).toEqual([
      row('short', 6, noon(2)),
      row('long', 27, noon(200 - 250 + 27)),
      row('never-passed', 27, noon(10 - 60 + 27)),
      row('imported', 6, noon(-1)),
      row('frozen', 27, noon(0)),
    ]);
  });

  it('leaves one card per word and language: the most conservative', async () => {
    await upgrade({
      spacedRepetition: [
        v3Card('gato', 16, day(5)),
        v3Card('gato', 1, day(1)),
        v3Card('gato', 40, day(-3)),
        v3Card('gato', 6, day(1), { language: 'ca' }),
      ],
    });
    expect(await db.spacedRepetition.toArray()).toMatchObject([
      { word_id: 'gato', language: 'es', interval: 1, next_review: noon(1) },
      { word_id: 'gato', language: 'ca', interval: 6 },
    ]);
  });

  it('revives the date strings of attempts and sessions and keeps everything else', async () => {
    const attempt = { word_id: 'gato', exercise_type: 'yes-no', correct: true, response: 'sí', language: 'es' };
    const session = { exercises_completed: 5, accuracy: 80, language: 'es', exercise_types: ['yes-no'] };
    await upgrade({
      attempts: [{ ...attempt, timestamp: day(-1).toISOString() }, { ...attempt, timestamp: day(0) }],
      sessions: [{ ...session, started_at: day(-1).toISOString(), ended_at: day(0).toISOString() }],
      settings: [{ key: 'currentStreak', value: 4 }],
    });
    expect(await db.attempts.toArray()).toEqual([
      { id: 1, ...attempt, timestamp: day(-1) },
      { id: 2, ...attempt, timestamp: day(0) },
    ]);
    expect(await db.sessions.toArray()).toEqual([{ id: 1, ...session, started_at: day(-1), ended_at: day(0) }]);
    expect(await db.settings.toArray()).toEqual([{ key: 'currentStreak', value: 4 }]);
  });

  it('keeps how many words used to show as mastered: five successes in a row, words only', async () => {
    await upgrade({
      spacedRepetition: [
        v3Card('gato', 90, day(9), { repetitions: 5 }),
        v3Card('perro', 90, day(9), { repetitions: 8 }),
        v3Card('perro', 90, day(9), { repetitions: 8 }),
        v3Card('sol', 90, day(9), { repetitions: 4 }),
        v3Card('luna', 90, day(9), { repetitions: NaN }),
        v3Card('country-fra', 90, day(9), { repetitions: 6 }),
      ],
    });
    expect(await db.settings.toArray()).toEqual([{ key: 'formerly_mastered', value: 2 }]);
  });

  it('keeps nothing for a user who had no mastered word', async () => {
    await upgrade({ spacedRepetition: [v3Card('gato', 16, day(5))] });
    expect(await db.settings.count()).toBe(0);
  });
});
