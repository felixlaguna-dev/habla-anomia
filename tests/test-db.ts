import { db } from '$lib/db/database';

type TableName = 'words' | 'attempts' | 'sessions' | 'settings' | 'spacedRepetition' | 'people';
type Seed = Partial<Record<TableName, readonly object[]>>;

/**
 * Replace the content of the app's database, for unit tests. It is the real
 * Dexie over fake-indexeddb (see setupFiles in vite.config.ts). Rows may be
 * partial: give the fields the test is about.
 *
 * With fake timers, fake only `Date`: IndexedDB needs the real ones.
 */
export async function resetDb(seed: Seed = {}): Promise<void> {
  await Promise.all(db.tables.map((table) => table.clear()));
  for (const [name, rows] of Object.entries(seed)) await db.table(name).bulkAdd(rows);
}
