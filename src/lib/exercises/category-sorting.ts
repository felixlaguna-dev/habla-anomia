// The rounds of "sort by category": the session's bins and the word being
// sorted. A bin the word could be said to belong to is a right answer; any
// other is plainly wrong. Pure: the view draws the bins and speaks the word.

import { couldBelongTo } from '$lib/engine/category-relations';
import type { Random } from '$lib/engine/selection';
import { getWordCategories, type Category, type Word } from '$lib/types';
import { shuffleArray } from '$lib/utils/shuffle';

export interface SortingRound {
  readonly word: Word;
  /** The session's bins, in the order first seen. */
  readonly bins: readonly Category[];
  /** The right bins: a tap on any of them files the word. */
  readonly answers: readonly number[];
}

/** The categories of a session's words: its sorting bins, in the order first seen. */
export const binsOf = (words: readonly Word[]): Category[] => [...new Set(words.flatMap(getWordCategories))];

/**
 * A round per word that can be sorted without arguing: every bin the word
 * could belong to is right, every other bin wrong. A word that fits every bin
 * (nothing to decide) or none (cannot happen for a session word) is left out.
 */
export function sortingRounds(words: readonly Word[], random: Random = Math.random): SortingRound[] {
  const bins = binsOf(words);
  return shuffleArray(words, random).flatMap((word) => {
    const answers = bins.flatMap((bin, i) => (couldBelongTo(word, bin) ? [i] : []));
    if (answers.length === 0 || answers.length === bins.length) return [];
    return [{ word, bins, answers }];
  });
}
