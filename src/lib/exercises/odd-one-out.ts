// The rounds of "the odd one out": three words of one category and an
// intruder that could not belong to it. Pure: the view draws the cards and
// names the category once the answer is out.

import { closeness, couldBelongTo } from '$lib/engine/category-relations';
import type { Random } from '$lib/engine/selection';
import { getWordCategories, type Category, type Word } from '$lib/types';
import { shuffleArray } from '$lib/utils/shuffle';

export interface OddRound {
  /** The four cards, in the order shown. */
  readonly cards: readonly Word[];
  readonly intruderIndex: number;
  readonly intruder: Word;
  /** The category the other three belong to, which the intruder cannot. */
  readonly category: Category;
}

/**
 * A round for each intruder that can have one: three words of a category the
 * intruder could not belong to, none of which could belong to any of the
 * intruder's categories. An easy intruder stands out from a distant category,
 * a hard one from a related category.
 */
export function oddRounds(
  intruders: readonly Word[],
  pool: readonly Word[],
  random: Random = Math.random
): OddRound[] {
  const byCategory = new Map<Category, Word[]>();
  for (const word of pool) {
    for (const category of getWordCategories(word)) {
      if (!byCategory.has(category)) byCategory.set(category, []);
      byCategory.get(category)!.push(word);
    }
  }
  return intruders
    .map((intruder) => oddRound(intruder, byCategory, random))
    .filter((round): round is OddRound => round !== null);
}

function oddRound(
  intruder: Word,
  byCategory: Map<Category, Word[]>,
  random: Random
): OddRound | null {
  const intruderCats = getWordCategories(intruder);
  if (intruderCats.length === 0) return null;

  const safeByCat = new Map<Category, Word[]>();
  for (const [category, words] of byCategory) {
    if (couldBelongTo(intruder, category)) continue;
    const safe = words.filter(
      (word) => word.id !== intruder.id && !intruderCats.some((own) => couldBelongTo(word, own))
    );
    if (safe.length >= 3) safeByCat.set(category, safe);
  }
  if (safeByCat.size === 0) return null;

  const wanted = intruder.difficulty > 2 ? 1 : -1;
  const [category] = shuffleArray([...safeByCat.keys()], random).sort(
    (a, b) => wanted * (closeness(intruder, b) - closeness(intruder, a))
  );
  const three = shuffleArray(safeByCat.get(category)!, random).slice(0, 3);
  const cards = shuffleArray([...three, intruder], random);
  return { cards, intruderIndex: cards.indexOf(intruder), intruder, category };
}
