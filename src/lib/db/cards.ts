import { db } from './database';
import { FORMERLY_MASTERED_KEY } from './normalize';
import { getSetting } from './settings';
import { MASTERED, isDue } from '$lib/engine/spaced-repetition';
import type { Language, Word } from '$lib/types';

/**
 * Get up to `count` words that are due for review.
 * A word without an SR card has never been practised: it is new, not due.
 *
 * Only words passing `isEligible` are considered, so a constrained session
 * (e.g. one category) gets its own due words rather than whatever is left of
 * the general queue. SR rows whose id is not a word in the bank (geo entities,
 * which have their own queue in getDueGeoIds) never take a slot.
 */
export async function getDueWords(
  language: Language,
  count: number,
  isEligible: (word: Word) => boolean = () => true
): Promise<Word[]> {
  const today = new Date();
  const [words, entries] = await Promise.all([
    db.words.where('language').equals(language).filter(isEligible).toArray(),
    db.spacedRepetition.where('language').equals(language).toArray(),
  ]);

  const wordsById = new Map(words.map((w) => [w.id, w]));
  return entries
    .filter((e) => isDue(e, today))
    .map((e) => wordsById.get(e.word_id))
    .filter((w): w is Word => !!w)
    .slice(0, count);
}

/**
 * Geo counterpart of {@link getDueWords}: ids from the static geo banks that
 * are due for review, oldest `next_review` first. Geo ids reach the SR table
 * through the same recordTrial path as words; membership in `geoIds` is what
 * separates them (they are never in db.words).
 */
export async function getDueGeoIds(
  language: Language,
  geoIds: ReadonlySet<string>,
  count: number
): Promise<string[]> {
  const today = new Date();
  const entries = await db.spacedRepetition
    .where('language')
    .equals(language)
    .filter((e) => geoIds.has(e.word_id) && isDue(e, today))
    .toArray();

  entries.sort((a, b) => +a.next_review - +b.next_review);
  return entries.slice(0, count).map((e) => e.word_id);
}

/**
 * How the words of the bank stand with the scheduler. Every word is exactly one
 * of new (no card), learning or mastered. Cards that are not for a word of the
 * bank (map entities, removed items) are left out.
 */
export async function getSRStats(language: Language): Promise<{
  due: number;
  learning: number;
  mastered: number;
  new: number;
}> {
  const today = new Date();
  const [wordIds, entries] = await Promise.all([
    db.words.where('language').equals(language).primaryKeys(),
    db.spacedRepetition.where('language').equals(language).toArray(),
  ]);

  const bank = new Set(wordIds);
  const cards = entries.filter((e) => bank.has(e.word_id));
  const mastered = cards.filter((c) => c.interval >= MASTERED).length;

  return {
    due: cards.filter((c) => isDue(c, today)).length,
    learning: cards.length - mastered,
    mastered,
    new: wordIds.length - cards.length,
  };
}

/**
 * Whether to explain that words are now counted as mastered more strictly: the
 * previous version showed more of them than there are today.
 */
export async function isMasteryStillLower(mastered: number): Promise<boolean> {
  return mastered < ((await getSetting<number>(FORMERLY_MASTERED_KEY)) ?? 0);
}
