// Rows from an older version of the app → the current shape. Used at the two
// places old rows can enter: the Dexie v4 upgrade and the restore of a backup
// file (JSON, so its dates are strings, and what JSON cannot write is null).
// Everything past them can rely on the types.

import { INITIAL_EASE, MASTERED, MAX_INTERVAL, addDays, clampEase } from '$lib/engine/spaced-repetition';
import { GEO_ENTITIES } from '$lib/data/geo/geo-data';
import type { Attempt, Session, SpacedRepetitionEntry } from '$lib/types';

/**
 * Longest interval carried over from the previous scheduler. One day short of
 * mastered: it promoted words on yes/no guesses, so mastery must be shown again.
 */
const MAX_CARRIED_INTERVAL = MASTERED - 1;

type Stored<T, DateKey extends keyof T> = Omit<T, DateKey> & { [K in DateKey]: T[K] | string };
export type StoredAttempt = Stored<Attempt, 'timestamp'>;
export type StoredSession = Stored<Session, 'started_at' | 'ended_at'>;

/** The previous scheduler had no ceiling, so its dates and numbers can have overflowed. */
export interface StoredCard extends Omit<SpacedRepetitionEntry, 'interval' | 'ease_factor' | 'next_review'> {
  interval: number | null;
  ease_factor: number | null;
  next_review: Date | string | null;
  /**
   * Only the previous scheduler wrote this, which is how its rows are told apart.
   * NaN (null in a file) after it practised a card of the current one.
   */
  repetitions?: number | null;
}

/** Damaged values are replaced: interval 1, initial ease, due today. */
export function normalizeCard({ repetitions, ...row }: StoredCard, today: Date): SpacedRepetitionEntry {
  const longest = repetitions === undefined ? MAX_INTERVAL : MAX_CARRIED_INTERVAL;
  const stored = isFiniteNumber(row.interval) && row.interval > 0 ? row.interval : 1;
  const interval = Math.min(stored, longest);
  // Same last review day, new interval.
  const next_review = addDays(new Date(row.next_review ?? NaN), interval - stored);

  return {
    ...row,
    interval,
    ease_factor: isFiniteNumber(row.ease_factor) ? clampEase(row.ease_factor) : INITIAL_EASE,
    next_review: isNaN(+next_review) ? addDays(today, 0) : next_review,
  };
}

/**
 * Normalise a whole table, leaving one card per item and language. Imports used
 * to be able to add a second one; the most conservative is kept: the shortest
 * interval, then the one due first.
 */
export function normalizeCards(rows: readonly StoredCard[], today: Date): SpacedRepetitionEntry[] {
  const kept = new Map<string, SpacedRepetitionEntry>();
  for (const row of rows) {
    const card = normalizeCard(row, today);
    const key = `${card.language}:${card.word_id}`;
    const other = kept.get(key);
    if (!other || isMoreConservative(card, other)) kept.set(key, card);
  }
  return [...kept.values()];
}

/**
 * Settings key: how many words the previous version showed as mastered. Written
 * once, when its cards are converted, because nothing can tell afterwards.
 */
export const FORMERLY_MASTERED_KEY = 'formerly_mastered';

/**
 * How many words the previous version counted as mastered: five successes in a
 * row in any exercise. Map entities are left out, as they are of today's count.
 */
export function countFormerlyMastered(rows: readonly StoredCard[]): number {
  const mapIds = new Set(GEO_ENTITIES.map((entity) => entity.id));
  const mastered = rows.filter((row) => (row.repetitions ?? 0) >= 5 && !mapIds.has(row.word_id));
  return new Set(mastered.map((row) => row.word_id)).size;
}

function isMoreConservative(a: SpacedRepetitionEntry, b: SpacedRepetitionEntry): boolean {
  return a.interval < b.interval || (a.interval === b.interval && a.next_review < b.next_review);
}

function isFiniteNumber(value: number | null): value is number {
  return Number.isFinite(value);
}

export function normalizeAttempt(row: StoredAttempt): Attempt {
  return { ...row, timestamp: new Date(row.timestamp) };
}

export function normalizeSession({ ended_at, ...row }: StoredSession): Session {
  return {
    ...row,
    started_at: new Date(row.started_at),
    ...(ended_at && { ended_at: new Date(ended_at) }),
  };
}
