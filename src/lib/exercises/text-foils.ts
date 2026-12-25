// The wrong options of the choice exercises that offer words — opposites and
// synonyms, associations: other words of the same class, never another right
// answer, closer as the level rises. Pure.

import { closeness } from '$lib/engine/category-relations';
import { CLOSER_FROM, CLOSEST_ABOVE } from '$lib/engine/foils';
import type { Random } from '$lib/engine/selection';
import type { Word } from '$lib/types';
import { shuffleArray } from '$lib/utils/shuffle';
import { nameKey } from './sources/source';

/** Close to the word: of one of its categories, or of a category related to them. */
export function isClose(word: Word, foil: Word): boolean {
  const own = word.categories;
  return (
    foil.categories.some((category) => own.includes(category)) ||
    own.some((category) => closeness(foil, category) === 1)
  );
}

/**
 * The kinds of wrong option at a level, rarest first so that none takes
 * another's only candidate: unrelated at low levels, closer later.
 */
export function foilKinds(level: number, word: Word): ((foil: Word) => boolean)[] {
  const close = (foil: Word) => isClose(word, foil);
  const far = (foil: Word) => !close(foil);
  if (level < CLOSER_FROM) return [far, far];
  if (level <= CLOSEST_ABOVE) return [close, far, far];
  return [close, close, far];
}

/**
 * The wrong options for a word, taken from its bank of valid foils (the
 * caller leaves out everything that is right or too near to be wrong). A kind
 * of foil the bank cannot supply is replaced by any valid foil left, one word
 * of each name.
 */
export function chooseFoils(
  word: Word,
  level: number,
  pool: readonly Word[],
  random: Random = Math.random
): string[] {
  const kinds = foilKinds(level, word);
  let left = shuffleArray([...pool], random);
  const foils: string[] = [];
  for (const fits of [...kinds, ...kinds.map(() => () => true)]) {
    if (foils.length === kinds.length) break;
    const foil = left.find(fits);
    if (!foil) continue;
    foils.push(foil.word.trim());
    left = left.filter((candidate) => nameKey(candidate.word) !== nameKey(foil.word));
  }
  return foils;
}
