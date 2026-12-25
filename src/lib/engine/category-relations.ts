// How close the categories of the word bank are in meaning: the one definition,
// for every exercise that contrasts one category with another.

import { CATEGORIES, type Category, type Item } from '$lib/types';

type Pair = readonly [Category, Category];

/** Easy to tell apart. */
const DISTANT: readonly Pair[] = [
  ['food', 'vehicles'],
  ['animals', 'tools'],
  ['clothing', 'vehicles'],
  ['body-parts', 'food'],
  ['emotions', 'household'],
  ['weather', 'tools'],
  ['professions', 'nature'],
  ['toys', 'body-parts'],
  ['music', 'vehicles'],
  ['technology', 'animals'],
  ['sports', 'emotions'],
  ['places', 'food'],
  ['actions', 'technology'],
  ['colors', 'vehicles'],
  ['family', 'tools'],
  ['school', 'vehicles'],
];

/** Hard to tell apart. */
const RELATED: readonly Pair[] = [
  ['food', 'nature'],
  ['animals', 'nature'],
  ['clothing', 'household'],
  ['body-parts', 'emotions'],
  ['tools', 'household'],
  ['vehicles', 'places'],
  ['weather', 'nature'],
  ['colors', 'nature'],
  ['sports', 'toys'],
  ['school', 'technology'],
  ['music', 'emotions'],
  ['family', 'emotions'],
  ['actions', 'sports'],
  ['professions', 'school'],
  ['food', 'animals'],
];

/**
 * Categories that take in the whole of others: nobody is wrong to call a dog, the
 * rain or a lemon "nature". Said here because marking the 130 words one by one
 * would only repeat this line.
 */
const TAKES_IN: Partial<Record<string, readonly string[]>> = {
  nature: ['animals', 'weather', 'food'],
};

/** 1 for related categories, -1 for distant ones, 0 for any others. */
export type Closeness = -1 | 0 | 1;

/** How close an item is to a category it does not belong to: as close as its closest category. */
export function closeness({ categories }: Pick<Item, 'categories'>, category: string): Closeness {
  const isPair = ([a, b]: Pair) =>
    (a === category && categories.includes(b)) || (b === category && categories.includes(a));
  if (RELATED.some(isPair)) return 1;
  const isDistant = (own: string) =>
    DISTANT.some(([a, b]) => (a === category && b === own) || (b === category && a === own));
  return categories.every(isDistant) ? -1 : 0;
}

export const belongsTo = ({ categories }: Pick<Item, 'categories'>, category: string): boolean =>
  categories.includes(category);

/**
 * Whether the item could be said to belong to the category: it does, or that can
 * be defended. Only a category for which this is false may be shown as wrong.
 */
export const couldBelongTo = (item: Pick<Item, 'categories' | 'borderline'>, category: string): boolean =>
  [category, ...(TAKES_IN[category] ?? [])].some((c) => belongsTo(item, c)) ||
  !!item.borderline?.includes(category);

/** The categories that are wrong for the item without any doubt. */
export const categoriesWithout = (item: Pick<Item, 'categories' | 'borderline'>): Category[] =>
  CATEGORIES.filter((category) => !couldBelongTo(item, category));
