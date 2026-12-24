import Dexie, { type Table } from 'dexie';
import {
  FORMERLY_MASTERED_KEY,
  countFormerlyMastered,
  normalizeAttempt,
  normalizeCards,
  normalizeSession,
} from './normalize';
import type { Word, Attempt, Session, SpacedRepetitionEntry, AppSettings, Person } from '$lib/types';

export class HablaAnomiaDB extends Dexie {
  words!: Table<Word, string>;
  attempts!: Table<Attempt, number>;
  sessions!: Table<Session, number>;
  spacedRepetition!: Table<SpacedRepetitionEntry, number>;
  settings!: Table<{ key: string; value: any }, string>;
  people!: Table<Person, string>;

  constructor() {
    super('habla-anomia');
    this.version(1).stores({
      words: 'id, word, category, language, difficulty',
      attempts: '++id, word_id, exercise_type, correct, timestamp, language',
      sessions: '++id, started_at, language',
      spacedRepetition: '++id, word_id, next_review, language',
      settings: 'key'
    });

    // v2: add compound index for efficient SR lookups
    this.version(2).stores({
      spacedRepetition: '++id, word_id, next_review, language, [word_id+language]'
    });

    // v3: category → categories (array). Drop category index, keep language.
    // Migrate existing data: convert category (string) → categories (array)
    this.version(3).stores({
      words: 'id, word, language, difficulty'
    }).upgrade(tx => {
      return tx.table('words').toCollection().modify(word => {
        if (word.category && !word.categories) {
          word.categories = [word.category];
          delete word.category;
        }
      });
    });

    // v4: graded scheduler. Cards lose `repetitions`, inflated intervals and
    // duplicates. Also revives date strings that earlier versions wrote when
    // importing a backup, and keeps how many words used to show as mastered, to
    // explain the drop. No index changes.
    this.version(4).stores({}).upgrade(async tx => {
      const formerlyMastered = countFormerlyMastered(await tx.table('spacedRepetition').toArray());
      if (formerlyMastered > 0) {
        await tx.table('settings').put({ key: FORMERLY_MASTERED_KEY, value: formerlyMastered });
      }
      const rewrite = async (name: string, normalize: (rows: any[]) => object[]) => {
        const table = tx.table(name);
        const rows = normalize(await table.toArray());
        await table.clear();
        await table.bulkAdd(rows);
      };
      await rewrite('spacedRepetition', rows => normalizeCards(rows, new Date()));
      await rewrite('attempts', rows => rows.map(normalizeAttempt));
      await rewrite('sessions', rows => rows.map(normalizeSession));
    });

    // v5: the personal faces deck "Mi gente". Photos are blobs in the device's
    // database and never leave it except through the user's own backup file.
    this.version(5).stores({
      people: 'id, created_at'
    });
  }
}

export const db = new HablaAnomiaDB();
