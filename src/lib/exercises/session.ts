// Prepares what an exercise component is given: its source, level and items.

import { getTodaysFailedIds } from '$lib/db/attempts';
import { getCards } from '$lib/db/cards';
import { getDifficultyLevel } from '$lib/engine/adaptive-difficulty';
import { pickCategories, planSession } from '$lib/engine/selection';
import type { ExerciseType, Item, Language } from '$lib/types';
import { EXERCISE_REGISTRY, type ExerciseMeta } from './registry';
import { loadContent } from './sources';
import type { ItemSource } from './sources/source';

export interface ExerciseSession {
  source: ItemSource;
  /** The patient's difficulty level for this exercise (1–5). */
  level: number;
  items: Item[];
  /** The category the session is about, when it is about one. */
  category?: string;
}

/** A new session, restricted to one category if the patient chose one. */
export async function prepareSession(
  { type, trialKind, categoriesPerSession }: ExerciseMeta,
  language: Language,
  length: number,
  chosen?: string
): Promise<ExerciseSession> {
  const [{ source, usable }, cards, level] = await Promise.all([
    loadContent(type, language),
    getCards(language),
    getDifficultyLevel(type, language),
  ]);
  const today = new Date();
  const categories = [
    ...new Set([
      ...(chosen ? [chosen] : []),
      ...pickCategories(usable, cards, level, categoriesPerSession ?? 0, today),
    ]),
  ].slice(0, categoriesPerSession ?? 1);
  const bank = categories.length > 0
    ? usable.filter((item) => item.categories.some((c) => categories.includes(c)))
    : usable;
  const focus = trialKind === 'naming' ? 'naming' : 'support';

  return {
    source,
    level,
    items: planSession({ bank, cards, focus, level, length, today }),
    category: categories[0],
  };
}

export interface FailureReview extends ExerciseSession {
  meta: ExerciseMeta;
}

export interface FailureReviews {
  /** One review per exercise, in the registry's order. */
  reviews: FailureReview[];
  /** Failures left out because their content could not be loaded (a map, offline). */
  notLoaded: number;
}

/** Today's items still failed. One exercise that cannot be loaded does not hold back the others. */
export async function prepareFailureReviews(language: Language): Promise<FailureReviews> {
  const failed = await getTodaysFailedIds(language);
  const reviews: FailureReview[] = [];
  let notLoaded = 0;
  for (const meta of EXERCISE_REGISTRY) {
    const ids = failed.get(meta.type);
    if (!ids) continue;
    const level = await getDifficultyLevel(meta.type, language);
    try {
      const { source } = await loadContent(meta.type, language);
      // An item removed from its bank since then has nothing left to show.
      const items = source.items.filter(({ id }) => ids.has(id));
      if (items.length > 0) reviews.push({ meta, source, level, items });
    } catch (e) {
      console.warn(`Failed to load ${meta.type}:`, e);
      notLoaded += ids.size;
    }
  }
  return { reviews, notLoaded };
}
