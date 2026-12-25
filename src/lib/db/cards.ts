import { db } from './database';
import { FORMERLY_MASTERED_KEY } from './normalize';
import { getSetting } from './settings';
import { MASTERED, isDue } from '$lib/engine/spaced-repetition';
import type { Language, SpacedRepetitionEntry } from '$lib/types';

/** Every scheduler card of a language by item id, whatever bank the item is from. */
export async function getCards(language: Language): Promise<Map<string, SpacedRepetitionEntry>> {
  const cards = await db.spacedRepetition.where('language').equals(language).toArray();
  return new Map(cards.map((card) => [card.word_id, card]));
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
