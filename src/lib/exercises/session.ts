// Prepares what an exercise component is given: its source, level and items.

import { getTodaysFailures } from '$lib/db/attempts';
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
  /** In the registry's order: one per exercise, or per category for an exercise about one. */
  reviews: FailureReview[];
  /** Failures left out because their content could not be loaded (a map, offline). */
  notLoaded: number;
}

/** Today's items still failed. One exercise that cannot be loaded does not hold back the others. */
export async function prepareFailureReviews(language: Language): Promise<FailureReviews> {
  const failures = await getTodaysFailures(language);
  const reviews: FailureReview[] = [];
  let notLoaded = 0;
  for (const meta of EXERCISE_REGISTRY) {
    const failed = failures.filter(({ exerciseType }) => exerciseType === meta.type);
    if (failed.length === 0) continue;
    const level = await getDifficultyLevel(meta.type, language);
    try {
      const { source, usable } = await loadContent(meta.type, language);
      const byCategory = new Map<string | undefined, Item[]>();
      for (const { itemId, category: asked } of failed) {
        const item = usable.find(({ id }) => id === itemId);
        // An item that the exercise can no longer ask for has nothing left to show.
        if (!item) continue;
        // Attempts from before the asked category was recorded were on the word's own.
        const category = asked ?? (meta.categoriesPerSession === 1 ? item.categories[0] : undefined);
        byCategory.set(category, [...(byCategory.get(category) ?? []), item]);
      }
      for (const [category, items] of byCategory) reviews.push({ meta, source, level, items, category });
    } catch (e) {
      console.warn(`Failed to load ${meta.type}:`, e);
      notLoaded += failed.length;
    }
  }
  return { reviews, notLoaded };
}
