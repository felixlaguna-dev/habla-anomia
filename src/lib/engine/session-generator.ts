import type { Language, ExerciseType, Category, Word } from '$lib/types';
import { getWordCategories, wordHasImage } from '$lib/types';
import { IMAGE_DEPENDENT_EXERCISES } from '$lib/exercises/registry';
import { getDueWords } from './spaced-repetition';
import { getRandomWords, getWordsByCategory, getWordById, getCategoryWordCounts } from '$lib/db/words';
import { getAccuracyByCategory } from '$lib/db/attempts';
import { db } from '$lib/db/database';
import { getDifficultyLevel, weightedSampleByDifficulty } from './adaptive-difficulty';
import { shuffleArray } from '$lib/utils/shuffle';
import { getGeoBank, generateGeoSessionPlan } from '$lib/data/geo/geo-session';
import { GEO_EXERCISE_TYPES, type MapExerciseType } from '$lib/data/geo/geo-data';
import { getDueGeoIds } from './spaced-repetition';

export interface SessionPlan {
  exerciseType: ExerciseType;
  words: Word[];
  category?: Category;
  /** Adaptive difficulty level used to generate this session (1.0–5.0). */
  difficultyLevel: number;
}

/** Optional constraints for {@link generateSession}. */
export interface SessionOptions {
  /**
   * Restrict every selection pool to one semantic category. When set, due words
   * come from that category first, then random words within it; the weak-
   * category step is skipped (it would just re-select the same category).
   */
  category?: Category;
}

/**
 * Order words easy-to-hard. Shuffle first so the subsequent stable sort keeps a
 * random order within each difficulty bucket — variety session-to-session, but
 * always progressing from easy to hard within a session.
 */
export function sortByDifficulty(words: Word[]): Word[] {
  return shuffleArray(words).sort((a, b) => a.difficulty - b.difficulty);
}

/**
 * Merge per-category buckets into a category-sorting word list.
 *
 * Each bucket is sampled from its own category pool, so a multi-category
 * word can land in two buckets — sorting it twice would record two attempts
 * and two SM-2 updates for one stimulus, so dedupe by id across buckets.
 * Shuffle before capping so trimming to `wordCount` doesn't systematically
 * drop words from the later buckets. The component derives the bins from
 * the final words' own categories, so deduping can never collapse the list
 * below the >= 2 categories rule (a cross-bucket word carries both).
 */
export function mergeCategoryBuckets(buckets: Word[][], wordCount: number): Word[] {
  const seen = new Set<string>();
  const unique: Word[] = [];
  for (const word of buckets.flat()) {
    if (!seen.has(word.id)) {
      seen.add(word.id);
      unique.push(word);
    }
  }
  return shuffleArray(unique).slice(0, wordCount);
}

/**
 * Pick `n` words from a pool using Gaussian-weighted sampling centered on the
 * adaptive difficulty `level`, then order easy-to-hard. Words near the level
 * are most likely; harder/easier words become progressively rarer. If the pool
 * can't supply `n`, all available words are returned.
 */
function pickWeighted(words: Word[], level: number, n: number): Word[] {
  return sortByDifficulty(weightedSampleByDifficulty(words, level, n));
}

/**
 * Generate a single exercise session.
 *
 * Priority order:
 *   1. Due words from the spaced repetition queue (these BYPASS the difficulty
 *      cap — if SM-2 says a hard word is due, the user has seen it before)
 *   2. Words from the user's weakest categories
 *   3. Random words to fill the remaining slots
 *
 * Candidate pools (except due words) are drawn via Gaussian-weighted sampling
 * centered on the user's per-exercise-type adaptive difficulty level (see
 * {@link getDifficultyLevel}). Harder words are rare but possible, becoming
 * more frequent as the level rises. The final word list is ordered easy-to-hard
 * so sessions ramp up gently.
 *
 * When `options.category` is set, every pool is restricted to that one
 * semantic field — due words from it first, then random words within it, and
 * the weak-category step is skipped.
 */
export async function generateSession(
  language: Language,
  exerciseType: ExerciseType,
  wordCount: number = 10,
  options: SessionOptions = {}
): Promise<SessionPlan> {
  const { category } = options;
  const selectedIds = new Set<string>();
  const words: Word[] = [];
  const needsImage = IMAGE_DEPENDENT_EXERCISES.includes(exerciseType);
  const difficultyLevel = await getDifficultyLevel(exerciseType, language);
  const inCategory = (w: Word) => !category || getWordCategories(w).includes(category);

  // ── Special handling for the map exercises: pure static geo data ──
  // Pool = the exercise's geo bank (geo-data.ts), never db.words — sessions
  // work on a fresh DB with zero seeded words. SM-2-due geo ids get priority
  // like due words; the rest is Gaussian-weighted by the adaptive level so
  // tiers ramp exactly like word difficulty. `options.category` is ignored:
  // the practice chooser offers word categories only.
  if ((GEO_EXERCISE_TYPES as readonly string[]).includes(exerciseType)) {
    const bank = getGeoBank(exerciseType as MapExerciseType);
    const dueIds = await getDueGeoIds(language, new Set(bank.map((e) => e.id)), wordCount);
    return {
      exerciseType,
      words: sortByDifficulty(
        generateGeoSessionPlan(bank, difficultyLevel, wordCount, dueIds, language)
      ),
      difficultyLevel,
    };
  }

  // ── Special handling for category-sorting: need >= 2 categories ──
  // A single forced category can't populate ≥ 2 bins, so this exercise ignores
  // `options.category` (the practice chooser never offers it with one anyway).
  if (exerciseType === 'category-sorting') {
    // Scale category count with session length so the final slice never empties
    // a bin. At wordCount=5 → 3 cats (perCat=2, pool=6, drop 1 — safe); at 10 → 4
    // cats (perCat=3, pool=12, drop 2); at 15 → 4 cats (perCat=4, pool=16, drop 1).
    const categoryCount = Math.min(Math.max(2, Math.ceil(wordCount / 2)), 4);
    const categories = await pickCategories(language, categoryCount, needsImage);
    if (categories.length < 2) {
      return { exerciseType, words: [], difficultyLevel };
    }
    const perCat = Math.max(2, Math.ceil(wordCount / categories.length));
    // Fetch each category's pool in parallel (same shape as the weak-category
    // step below); mergeCategoryBuckets dedupes cross-bucket words and caps.
    const buckets = await Promise.all(categories.map(async (cat) =>
      weightedSampleByDifficulty(
        (await getWordsByCategory(cat, language)).filter(w => !needsImage || wordHasImage(w)),
        difficultyLevel,
        perCat
      )
    ));
    return { exerciseType, words: mergeCategoryBuckets(buckets, wordCount), difficultyLevel };
  }

  // ── Special handling for opposites-synonyms: need words with opposite data ──
  if (exerciseType === 'opposites-synonyms') {
    // Prefer words with opposites (core exercise), fall back to words with synonyms
    const withOpposite = await db.words
      .where('language')
      .equals(language)
      .filter((w: Word) => !!(w.opposite && w.opposite !== '') && (!needsImage || wordHasImage(w)) && inCategory(w))
      .toArray();

    // Viability check is on the raw pool: weighted sampling returns all items
    // when the pool is smaller than requested, so >= 3 here implies >= 3 after
    // sampling.
    if (withOpposite.length >= 3) {
      return { exerciseType, words: pickWeighted(withOpposite, difficultyLevel, wordCount), category, difficultyLevel };
    }

    // Fallback: use words with synonyms
    const withSynonyms = await db.words
      .where('language')
      .equals(language)
      .filter((w: Word) => !!(w.synonyms && w.synonyms.length > 0) && (!needsImage || wordHasImage(w)) && inCategory(w))
      .toArray();

    if (withSynonyms.length === 0) {
      return { exerciseType, words: [], category, difficultyLevel };
    }

    return {
      exerciseType,
      words: pickWeighted(withSynonyms, difficultyLevel, wordCount),
      category,
      difficultyLevel
    };
  }

  // ── Special handling for generative-naming: need a category ──
  if (exerciseType === 'generative-naming') {
    // Honor a forced category; otherwise pick one at random.
    if (category) {
      const catWords = (await getWordsByCategory(category, language))
        .filter(w => !needsImage || wordHasImage(w));
      return {
        exerciseType,
        words: pickWeighted(catWords, difficultyLevel, wordCount),
        category,
        difficultyLevel
      };
    }
    const allCats = await getAllPopulatedCategories(language, needsImage);
    if (allCats.length === 0) {
      return { exerciseType, words: [], difficultyLevel };
    }
    const cat = allCats[Math.floor(Math.random() * allCats.length)];
    const catWords = (await getWordsByCategory(cat, language))
      .filter(w => !needsImage || wordHasImage(w));
    return {
      exerciseType,
      words: pickWeighted(catWords, difficultyLevel, wordCount),
      category: cat,
      difficultyLevel
    };
  }

  // When drilling a category, its pool is fetched lazily on first fill (see the
  // loop below) so returning users whose due words already fill the session
  // never pay the fetch. Weighted sampling is applied once per pool, not per
  // iteration.
  let weightedCategoryPool: Word[] | null = null;

  // ── 1. Priority: due words from spaced repetition (bypass cap) ───────
  // SM-2 already deemed these due — the user has seen them, so difficulty is
  // secondary to review timing. When drilling a category, only due words from
  // it qualify.
  const dueIds = await getDueWords(language, wordCount);
  for (const id of dueIds) {
    if (selectedIds.size >= wordCount) break;
    const word = await getWordById(id);
    if (word && (!needsImage || wordHasImage(word)) && inCategory(word)) {
      selectedIds.add(id);
      words.push(word);
    }
  }

  // ── 2. Fill from weak categories ─────────────────────────────────────
  // Skipped when drilling a single category — "weak categories" has no meaning
  // for a user-chosen field, and the random fill below already covers it.
  if (!category && words.length < wordCount) {
    const weakCategories = await getWeakCategories(language, 3);
    // Gather the full weak pool (deduped — words can span categories) so the
    // floor check sees the real number of usable words. Fetch in parallel.
    const catWordLists = await Promise.all(
      weakCategories.map(cat => getWordsByCategory(cat, language))
    );
    const weakPoolMap = new Map<string, Word>();
    for (const catWords of catWordLists) {
      for (const w of catWords) {
        if ((!needsImage || wordHasImage(w)) && !weakPoolMap.has(w.id)) {
          weakPoolMap.set(w.id, w);
        }
      }
    }
    const remaining = wordCount - words.length;
    const capped = weightedSampleByDifficulty([...weakPoolMap.values()], difficultyLevel, remaining);
    for (const w of shuffleArray(capped)) {
      if (words.length >= wordCount) break;
      if (!selectedIds.has(w.id)) {
        selectedIds.add(w.id);
        words.push(w);
      }
    }
  }

  // ── 3. Fill remaining with random words ──────────────────────────────
  // When drilling a category, draw from its (lazily-fetched, once-sampled)
  // pool; otherwise refetch in a loop so a window that overlaps heavily with
  // already-chosen due/weak words gets another draw instead of leaving the
  // session short. Each fetch is weighted to the user's adaptive level. The
  // guard bounds work when the bank is genuinely too small to fill — we never
  // loop forever.
  let guard = 0;
  while (words.length < wordCount && guard++ < 4) {
    const remaining = wordCount - words.length;
    let randomWords: Word[];
    if (category) {
      if (weightedCategoryPool === null) {
        const pool = (await getWordsByCategory(category, language))
          .filter(w => !needsImage || wordHasImage(w));
        weightedCategoryPool = weightedSampleByDifficulty(pool, difficultyLevel, wordCount);
      }
      randomWords = weightedCategoryPool;
    } else {
      randomWords = await getRandomWords(remaining * 2, language);
      if (needsImage) randomWords = randomWords.filter(wordHasImage);
      randomWords = weightedSampleByDifficulty(randomWords, difficultyLevel, remaining);
    }
    for (const w of shuffleArray(randomWords)) {
      if (words.length >= wordCount) break;
      if (!selectedIds.has(w.id)) {
        selectedIds.add(w.id);
        words.push(w);
      }
    }
  }

  return {
    exerciseType,
    words: sortByDifficulty(words),
    category,
    difficultyLevel
  };
}

/**
 * Return the categories with the lowest accuracy for a given language.
 * Falls back to categories with the fewest attempts, then random order.
 */
export async function getWeakCategories(
  language: Language,
  count: number = 3
): Promise<Category[]> {
  const accuracyData = await getAccuracyByCategory(language);

  // Sort by accuracy ascending (weakest first), break ties by most attempts
  const sorted = [...accuracyData].sort((a, b) => {
    if (a.accuracy !== b.accuracy) return a.accuracy - b.accuracy;
    return b.total - a.total;
  });

  const weak = sorted.slice(0, count).map(d => d.category);

  // If no accuracy data yet, return random categories from the word bank
  if (weak.length === 0) {
    const allCategories = await getAllPopulatedCategories(language);
    return shuffleArray(allCategories).slice(0, count);
  }

  return weak;
}

// ─── Internal helpers ────────────────────────────────────────────────────

/**
 * All categories that actually have words in the DB for a given language
 * (optionally image-bearing). Delegates to the shared tally in the db layer so
 * the "scan the language, count by category" loop has one home.
 */
async function getAllPopulatedCategories(language: Language, needsImage: boolean = false): Promise<Category[]> {
  const counts = await getCategoryWordCounts(language, needsImage);
  return [...counts.keys()].sort();
}

/**
 * Pick N distinct categories from the word bank (randomly).
 * If needsImage is true, only picks categories that have image-bearing words.
 */
async function pickCategories(
  language: Language,
  count: number,
  needsImage: boolean = false
): Promise<Category[]> {
  const all = await getAllPopulatedCategories(language, needsImage);
  return shuffleArray(all).slice(0, count);
}

