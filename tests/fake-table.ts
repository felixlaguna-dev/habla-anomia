/**
 * Minimal in-memory stand-in for a Dexie table, for unit tests only (vitest
 * runs in node, without IndexedDB). Supports the one query shape the tested
 * code uses: `where(field).equals(value)[.filter(fn)].toArray()`.
 */
export function fakeTable<T extends object>(rows: T[]) {
  const collection = (items: T[]) => ({
    filter: (fn: (row: T) => boolean) => collection(items.filter(fn)),
    toArray: async () => [...items],
  });
  return {
    where: (field: keyof T) => ({
      equals: (value: unknown) => collection(rows.filter((r) => r[field] === value)),
    }),
  };
}
