import { db } from '$lib/db/database';
import type { Language, SpacedRepetitionEntry } from '$lib/types';

// SM-2 algorithm parameters
export const MIN_EASE = 1.3;
export const INITIAL_INTERVAL = 1; // 1 day
export const DEFAULT_EASE = 2.5;

/** SM-2 state passed into / returned from {@link computeSM2Update}. */
export interface SM2State {
  interval: number;
  ease_factor: number;
  repetitions: number;
}

/**
 * Normalise a quality input to the SM-2 0–5 integer scale.
 * Booleans are accepted for backward compat (true → 5, false → 0).
 */
export function normalizeQuality(qualityOrCorrect: number | boolean): number {
  if (typeof qualityOrCorrect === 'boolean') return qualityOrCorrect ? 5 : 0;
  return Math.max(0, Math.min(5, qualityOrCorrect));
}

/**
 * Pure SM-2 scheduling computation — no DB access.
 *
 * Quality ≥ 3 → interval grows (1 → 6 → round(interval × ease)).
 * Quality < 3 → interval resets to 1, repetitions reset to 0.
 * Ease factor is always adjusted on success and never drops below {@link MIN_EASE}.
 */
export function computeSM2Update(state: SM2State, quality: number): SM2State {
  let { interval, ease_factor, repetitions } = state;

  if (quality >= 3) {
    if (repetitions === 0) {
      interval = 1;
    } else if (repetitions === 1) {
      interval = 6;
    } else {
      interval = Math.round(interval * ease_factor);
    }
    repetitions++;

    ease_factor =
      ease_factor + 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02);
    if (ease_factor < MIN_EASE) ease_factor = MIN_EASE;
  } else {
    repetitions = 0;
    interval = 1;
    // Ease factor is intentionally NOT reset so the word isn't punished indefinitely
  }

  return { interval, ease_factor, repetitions };
}

/**
 * Get word IDs that are due for review (next_review <= now), up to `count`.
 * Also includes words that have NO SR card yet (new words are always "due").
 */
export async function getDueWords(language: Language, count: number): Promise<string[]> {
  const now = new Date();
  const dueIds: string[] = [];

  // 1. Get words with existing SR entries that are due
  const dueEntries = await db.spacedRepetition
    .where('language')
    .equals(language)
    .filter(e => {
      const reviewDate = e.next_review instanceof Date ? e.next_review : new Date(e.next_review);
      return reviewDate <= now;
    })
    .limit(count)
    .toArray();

  for (const entry of dueEntries) {
    dueIds.push(entry.word_id);
  }

  if (dueIds.length >= count) return dueIds.slice(0, count);

  // 2. Fill remaining slots with words that have NO SR card yet (new words = due)
  const srWordIds = new Set(
    (await db.spacedRepetition
      .where('language')
      .equals(language)
      .toArray()
    ).map(e => e.word_id)
  );

  const allWords = await db.words
    .where('language')
    .equals(language)
    .toArray();

  for (const w of allWords) {
    if (dueIds.length >= count) break;
    if (!srWordIds.has(w.id) && !dueIds.includes(w.id)) {
      dueIds.push(w.id);
    }
  }

  return dueIds;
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
  const now = new Date();
  const entries = await db.spacedRepetition
    .where('language')
    .equals(language)
    .filter((e) => {
      const reviewDate = e.next_review instanceof Date ? e.next_review : new Date(e.next_review);
      return geoIds.has(e.word_id) && reviewDate <= now;
    })
    .toArray();

  entries.sort((a, b) => {
    const aT = a.next_review instanceof Date ? a.next_review.getTime() : new Date(a.next_review).getTime();
    const bT = b.next_review instanceof Date ? b.next_review.getTime() : new Date(b.next_review).getTime();
    return aT - bT;
  });
  return entries.slice(0, count).map((e) => e.word_id);
}

/**
 * Update the spaced repetition entry for a word after an attempt.
 *
 * Uses SM-2 algorithm:
 *   quality 0-5 (0=complete failure, 5=perfect recall).
 *   Quality >= 3 → interval grows. Quality < 3 → interval resets to 1 day.
 *
 * Accepts either a number (0-5) or boolean (true=5, false=0) for backward compat.
 */
export async function updateAfterAttempt(
  wordId: string,
  language: Language,
  qualityOrCorrect: number | boolean
): Promise<void> {
  const quality = normalizeQuality(qualityOrCorrect);

  // Try compound index first, fall back to filter
  let entry = await db.spacedRepetition
    .where('[word_id+language]')
    .equals([wordId, language] as any)
    .first();

  if (!entry) {
    entry = await db.spacedRepetition
      .where('language')
      .equals(language)
      .filter(e => e.word_id === wordId)
      .first();
  }

  if (!entry) {
    // Auto-initialise then recurse once
    await initializeSR(wordId, language);
    return updateAfterAttempt(wordId, language, qualityOrCorrect);
  }

  const { interval, ease_factor, repetitions } = computeSM2Update(
    { interval: entry.interval, ease_factor: entry.ease_factor, repetitions: entry.repetitions },
    quality
  );

  // Compute next review date
  const nextReview = new Date();
  nextReview.setDate(nextReview.getDate() + interval);

  await db.spacedRepetition.update(entry.id!, {
    interval,
    ease_factor,
    repetitions,
    next_review: nextReview
  });
}

/**
 * Create an initial spaced repetition entry for a word.
 * If one already exists this is a no-op.
 * next_review is set to NOW (immediately due) so new words appear in sessions.
 */
export async function initializeSR(
  wordId: string,
  language: Language
): Promise<void> {
  // Check for existing entry via compound index, fall back to filter
  let existing = await db.spacedRepetition
    .where('[word_id+language]')
    .equals([wordId, language] as any)
    .first();

  if (!existing) {
    existing = await db.spacedRepetition
      .where('language')
      .equals(language)
      .filter(e => e.word_id === wordId)
      .first();
  }

  if (existing) return; // already initialised

  // New words are immediately due (next_review = now)
  const entry: Omit<SpacedRepetitionEntry, 'id'> = {
    word_id: wordId,
    next_review: new Date(),
    interval: INITIAL_INTERVAL,
    ease_factor: DEFAULT_EASE,
    repetitions: 0,
    language
  };

  await db.spacedRepetition.add(entry as SpacedRepetitionEntry);
}

/**
 * Get aggregate stats about spaced repetition progress for a language.
 * Now includes "new" words (those with no SR card at all).
 */
export async function getSRStats(language: Language): Promise<{
  due: number;
  learning: number;
  mastered: number;
  new: number;
}> {
  const now = new Date();
  const all = await db.spacedRepetition
    .where('language')
    .equals(language)
    .toArray();

  let due = 0;
  let learning = 0;
  let mastered = 0;

  for (const entry of all) {
    const reviewDate =
      entry.next_review instanceof Date
        ? entry.next_review
        : new Date(entry.next_review);

    if (reviewDate <= now) {
      due++;
    }

    if (entry.repetitions < 3) {
      learning++;
    } else if (entry.repetitions >= 5) {
      mastered++;
    }
  }

  // Count words with no SR entry = "new"
  const srWordIds = new Set(all.map(e => e.word_id));
  const allWords = await db.words
    .where('language')
    .equals(language)
    .toArray();
  const newCount = allWords.filter(w => !srWordIds.has(w.id)).length;

  return { due, learning, mastered, new: newCount };
}

/**
 * Return the next scheduled review date for a word, or null if no SR entry exists.
 */
export async function getNextReviewDate(
  wordId: string
): Promise<Date | null> {
  const entry = await db.spacedRepetition
    .filter(e => e.word_id === wordId)
    .first();

  if (!entry) return null;

  return entry.next_review instanceof Date
    ? entry.next_review
    : new Date(entry.next_review);
}
