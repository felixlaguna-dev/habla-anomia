import { db } from './database';
import { dayKey } from '$lib/utils/day-key';
import type { Attempt, Language, ExerciseType, Category } from '$lib/types';
import { getWordCategories } from '$lib/types';

/**
 * Whether an attempt counts towards accuracy. A return within the session does
 * not (the item was just shown), and finding an item's place is a different
 * skill with its own figures: see {@link getPlaceAccuracyByExercise}.
 */
function countsForAccuracy(attempt: Attempt): boolean {
  return !attempt.repeat && attempt.direction !== 'place';
}

/**
 * Get all attempts for a given word, ordered by timestamp descending.
 */
export async function getAttemptsByWord(wordId: string): Promise<Attempt[]> {
  return db.attempts
    .where('word_id')
    .equals(wordId)
    .reverse()
    .sortBy('timestamp');
}

/** The whole history of a language. Load it once and derive the figures from it. */
export async function getAttempts(language: Language): Promise<Attempt[]> {
  return db.attempts.where('language').equals(language).toArray();
}

/**
 * When the patient last practised, or undefined if never. An attempt dated after
 * now was saved while the device clock was ahead and says nothing.
 */
export async function getLastPracticeDate(language: Language): Promise<Date | undefined> {
  const last = await db.attempts
    .where('timestamp')
    .belowOrEqual(new Date())
    .reverse()
    .filter(a => a.language === language)
    .first();
  return last?.timestamp;
}

/**
 * Get all attempts on a specific date (YYYY-MM-DD) for a language.
 */
export async function getAttemptsByDate(
  date: string,
  language: Language
): Promise<Attempt[]> {
  const dayStart = new Date(date);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(date);
  dayEnd.setHours(23, 59, 59, 999);

  return db.attempts
    .where('language')
    .equals(language)
    .filter(a => a.timestamp >= dayStart && a.timestamp <= dayEnd)
    .toArray();
}

/**
 * Get all attempts for a specific exercise type in a language.
 */
export async function getAttemptsByExercise(
  exerciseType: ExerciseType,
  language: Language
): Promise<Attempt[]> {
  return db.attempts
    .where({ exercise_type: exerciseType, language })
    .toArray();
}

/**
 * Get the most recent N attempts that count towards accuracy.
 */
export async function getRecentFirstTries(
  count: number,
  language: Language
): Promise<Attempt[]> {
  return db.attempts
    .where('language')
    .equals(language)
    .filter(countsForAccuracy)
    .reverse()
    .sortBy('timestamp')
    .then(arr => arr.slice(0, count));
}

export interface CategoryAccuracy {
  category: Category;
  accuracy: number;
  correct: number;
  total: number;
}

export async function getAccuracyByCategory(language: Language): Promise<CategoryAccuracy[]> {
  return accuracyByCategory(await getAttempts(language));
}

/**
 * Accuracy grouped by category, best first. A judgement counts for the category
 * that was asked, any other attempt for those of its word, read from the bank.
 */
export async function accuracyByCategory(history: readonly Attempt[]): Promise<CategoryAccuracy[]> {
  const attempts = history.filter(countsForAccuracy);

  // Join with words to get categories (multi-category: credit all categories)
  const wordCategories = new Map<string, Category[]>();
  for (const word of await db.words.bulkGet([...new Set(attempts.map(a => a.word_id))])) {
    if (word) wordCategories.set(word.id, getWordCategories(word));
  }

  // Group by category — a word credits ALL its categories
  const grouped = new Map<Category, { correct: number; total: number }>();

  for (const attempt of attempts) {
    const cats = attempt.asked_category ? [attempt.asked_category] : wordCategories.get(attempt.word_id);
    // Skip orphaned attempts whose word was removed from the seed. seedWords()
    // keeps attempts as history but drops the word row, so these have no
    // categories to credit. Verified: the join tolerates missing words.
    if (!cats) continue;
    for (const cat of cats) {
      const entry = grouped.get(cat) ?? { correct: 0, total: 0 };
      entry.total++;
      if (attempt.correct) entry.correct++;
      grouped.set(cat, entry);
    }
  }

  const results: CategoryAccuracy[] = [];
  for (const [category, { correct, total }] of grouped) {
    results.push({
      category,
      accuracy: total > 0 ? (correct / total) * 100 : 0,
      correct,
      total
    });
  }

  return results.sort((a, b) => b.accuracy - a.accuracy);
}

/** The category with the lowest accuracy; of equals, the most practised. Null without attempts. */
export async function getWeakestCategory(language: Language): Promise<Category | null> {
  const [weakest] = (await getAccuracyByCategory(language)).sort(
    (a, b) => a.accuracy - b.accuracy || b.total - a.total
  );
  return weakest?.category ?? null;
}

export interface ExerciseAccuracy {
  exercise_type: ExerciseType;
  accuracy: number;
  correct: number;
  total: number;
}

/**
 * Calculate accuracy grouped by exercise type for a language, optionally
 * counting only attempts made before `before`.
 * Returns an array of { exercise_type, accuracy, correct, total }.
 */
export async function getAccuracyByExercise(
  language: Language,
  before?: Date
): Promise<ExerciseAccuracy[]> {
  const attempts = await getAttempts(language);
  return accuracyByExercise(before ? attempts.filter(a => a.timestamp < before) : attempts);
}

/**
 * {@link getAccuracyByExercise} for place-finding trials: "where is it?". Returns
 * count: a place is only ever asked for when its item comes back.
 */
export async function getPlaceAccuracyByExercise(language: Language): Promise<ExerciseAccuracy[]> {
  return groupByExercise((await getAttempts(language)).filter(a => a.direction === 'place'));
}

/** Accuracy grouped by exercise type, best first. */
export function accuracyByExercise(attempts: readonly Attempt[]): ExerciseAccuracy[] {
  return groupByExercise(attempts.filter(countsForAccuracy));
}

function groupByExercise(attempts: readonly Attempt[]): ExerciseAccuracy[] {
  const grouped = new Map<ExerciseType, { correct: number; total: number }>();

  for (const attempt of attempts) {
    const entry = grouped.get(attempt.exercise_type) ?? { correct: 0, total: 0 };
    entry.total++;
    if (attempt.correct) entry.correct++;
    grouped.set(attempt.exercise_type, entry);
  }

  const results: ExerciseAccuracy[] = [];
  for (const [exercise_type, { correct, total }] of grouped) {
    results.push({
      exercise_type,
      accuracy: total > 0 ? (correct / total) * 100 : 0,
      correct,
      total
    });
  }

  return results.sort((a, b) => b.accuracy - a.accuracy);
}

/**
 * Daily accuracy over the last N days for charts.
 * Returns an array of { date, accuracy, correct, total }.
 */
export function accuracyOverTime(
  attempts: readonly Attempt[],
  days: number
): Array<{ date: string; accuracy: number; correct: number; total: number }> {
  const now = new Date();
  const startDate = new Date(now);
  startDate.setDate(startDate.getDate() - days + 1);
  startDate.setHours(0, 0, 0, 0);

  // Group by date string YYYY-MM-DD
  const grouped = new Map<string, { correct: number; total: number }>();

  // Initialize all days in range
  for (let i = 0; i < days; i++) {
    const d = new Date(startDate);
    d.setDate(d.getDate() + i);
    const key = dayKey(d);
    grouped.set(key, { correct: 0, total: 0 });
  }

  for (const attempt of attempts) {
    if (attempt.timestamp < startDate || !countsForAccuracy(attempt)) continue;
    const key = dayKey(attempt.timestamp);
    const entry = grouped.get(key);
    if (entry) {
      entry.total++;
      if (attempt.correct) entry.correct++;
    }
  }

  const results: Array<{ date: string; accuracy: number; correct: number; total: number }> = [];
  for (const [date, { correct, total }] of grouped) {
    results.push({
      date,
      accuracy: total > 0 ? (correct / total) * 100 : 0,
      correct,
      total
    });
  }

  return results;
}

/** An item still failed today, in the exercise and, if one was asked, the category it was failed in. */
export interface Failure {
  itemId: string;
  exerciseType: ExerciseType;
  category?: Category;
}

/**
 * Today's failures. An item is one for an exercise (and the category asked) if
 * its most recent attempt there today was incorrect: items answered correctly
 * later, in a retry or a new session, are left out, so the review card
 * disappears once everything is cleared. Failures are about naming: finding the
 * item's place neither makes nor clears one.
 */
export async function getTodaysFailures(language: Language): Promise<Failure[]> {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date();
  todayEnd.setHours(23, 59, 59, 999);

  const attempts = await db.attempts
    .where('language')
    .equals(language)
    .filter(a => a.direction !== 'place' && a.timestamp >= todayStart && a.timestamp <= todayEnd)
    .toArray();

  // Dexie's filter result isn't guaranteed sorted by timestamp, so compare explicitly.
  const latest = new Map<string, Attempt>();
  for (const a of attempts) {
    const key = `${a.word_id}::${a.exercise_type}::${a.asked_category ?? ''}`;
    const prev = latest.get(key);
    if (!prev || a.timestamp > prev.timestamp) latest.set(key, a);
  }

  return [...latest.values()]
    .filter(a => !a.correct && !isWrongTap(a))
    .map(a => ({ itemId: a.word_id, exerciseType: a.exercise_type, category: a.asked_category }));
}

/** A tap on a word of another category: the patient did not fail to find that word. */
const isWrongTap = (a: Attempt) => !!a.asked_category && !a.correct && a.response !== '';

/**
 * Count distinct words of the bank practiced (any attempt, correct or incorrect)
 * in the last `days` days. Map entities and bones are not words.
 */
export async function countDistinctWords(attempts: readonly Attempt[], days: number): Promise<number> {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days + 1);
  startDate.setHours(0, 0, 0, 0);

  const ids = new Set(attempts.filter(a => a.timestamp >= startDate).map(a => a.word_id));
  return db.words.where('id').anyOf([...ids]).count();
}
