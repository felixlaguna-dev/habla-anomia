import { db } from './database';
import { dayKey } from '$lib/utils/day-key';
import { getGeoEntity } from '$lib/data/geo/geo-data';
import { toPseudoWord } from '$lib/data/geo/geo-session';
import type { Attempt, Language, ExerciseType, Category, Word } from '$lib/types';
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

/** Accuracy grouped by category, best first. Reads the categories of the words from the bank. */
export async function accuracyByCategory(history: readonly Attempt[]): Promise<CategoryAccuracy[]> {
  const attempts = history.filter(countsForAccuracy);

  // Join with words to get categories (multi-category: credit all categories)
  const wordCategories = new Map<string, Category[]>();
  for (const word of await db.words.bulkGet([...new Set(attempts.map(a => a.word_id))])) {
    if (word) wordCategories.set(word.id, getWordCategories(word));
  }

  // Group by category — each word credits ALL its categories
  const grouped = new Map<Category, { correct: number; total: number }>();

  for (const attempt of attempts) {
    const cats = wordCategories.get(attempt.word_id);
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

/** {@link getAccuracyByExercise} for place-finding trials: "where is it?". */
export async function getPlaceAccuracyByExercise(language: Language): Promise<ExerciseAccuracy[]> {
  return groupByExercise((await getAttempts(language)).filter(a => a.direction === 'place' && !a.repeat));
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

/**
 * Get today's failed words grouped by exercise type.
 *
 * A word is included for a given exercise type if its most recent attempt
 * today for that type was incorrect. Words that were later answered correctly
 * (in a retry or a new session) are excluded — only still-failing words
 * surface so the review card disappears once everything is cleared.
 *
 * Resolves word_ids to full Word objects via db.words.bulkGet; orphaned attempts
 * (word removed from seed) are silently dropped.
 */
export async function getTodaysFailures(
  language: Language
): Promise<Map<ExerciseType, Word[]>> {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date();
  todayEnd.setHours(23, 59, 59, 999);

  const attempts = await db.attempts
    .where('language')
    .equals(language)
    .filter(a => a.timestamp >= todayStart && a.timestamp <= todayEnd)
    .toArray();

  // Track the latest attempt per (word_id, exercise_type). Dexie's filter
  // result isn't guaranteed sorted by timestamp, so we compare explicitly.
  // Single map — the key is only for dedup; wordId/exerciseType are read
  // from the value so we never parse the key string back apart.
  interface LatestAttempt { ms: number; correct: boolean; wordId: string; exerciseType: ExerciseType; }
  const latest = new Map<string, LatestAttempt>();
  for (const a of attempts) {
    const ms = a.timestamp.getTime();
    const key = `${a.word_id}::${a.exercise_type}`;
    const prev = latest.get(key);
    if (!prev || ms > prev.ms) {
      latest.set(key, { ms, correct: a.correct, wordId: a.word_id, exerciseType: a.exercise_type });
    }
  }

  // Group still-failing word_ids by exercise type
  const failingByType = new Map<ExerciseType, Set<string>>();
  for (const { correct, wordId, exerciseType } of latest.values()) {
    if (correct) continue;
    if (!failingByType.has(exerciseType)) failingByType.set(exerciseType, new Set());
    failingByType.get(exerciseType)!.add(wordId);
  }

  // Resolve word_ids to Word objects in a single bulkGet round-trip. Map-exercise
  // attempts store geo pseudo-word ids that never live in db.words — resolve
  // those from the static geo bank so today's map failures stay reviewable.
  const allWordIds = [...new Set([...failingByType.values()].flatMap(s => [...s]))];
  const wordMap = new Map<string, Word>();
  for (const word of await db.words.bulkGet(allWordIds)) {
    if (word) wordMap.set(word.id, word);
  }
  for (const id of allWordIds) {
    if (wordMap.has(id)) continue;
    const entity = getGeoEntity(id);
    if (entity) wordMap.set(id, toPseudoWord(entity, language));
  }

  const result = new Map<ExerciseType, Word[]>();
  for (const [exType, wordIds] of failingByType) {
    const words = [...wordIds].map(id => wordMap.get(id)).filter((w): w is Word => !!w);
    if (words.length > 0) result.set(exType, words);
  }

  return result;
}

/**
 * Count distinct words practiced (any attempt, correct or incorrect) in the
 * last `days` days.
 */
export function countDistinctWords(attempts: readonly Attempt[], days: number): number {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days + 1);
  startDate.setHours(0, 0, 0, 0);

  return new Set(attempts.filter(a => a.timestamp >= startDate).map(a => a.word_id)).size;
}
