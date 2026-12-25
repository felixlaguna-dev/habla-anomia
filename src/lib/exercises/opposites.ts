// The rounds of "opposites and synonyms": for a word, its right answer (its
// opposite when it has one, a synonym otherwise) and the wrong options, chosen
// on purpose. Pure: the view draws the options and speaks the answer.

import { closeness } from '$lib/engine/category-relations';
import { CLOSER_FROM, CLOSEST_ABOVE } from '$lib/engine/foils';
import type { Random } from '$lib/engine/selection';
import type { Word } from '$lib/types';
import { shuffleArray } from '$lib/utils/shuffle';
import { nameKey } from './sources/source';
import { classOf } from './sources/words';

export type Relation = 'opposite' | 'synonym';

export interface RelationRound {
  readonly word: Word;
  readonly relation: Relation;
  /** The right answer. */
  readonly answer: string;
  /** The answer and the wrong options, in the order shown. */
  readonly options: readonly string[];
  readonly answerIndex: number;
}

/** The synonyms a word can be asked for: never the word itself. */
export function acceptedSynonyms(word: Word): string[] {
  const own = nameKey(word.word);
  return (word.synonyms ?? []).map((name) => name.trim()).filter((name) => name !== '' && nameKey(name) !== own);
}

/** The word, with every other name or answer it has: never a wrong option. */
function ownNames(word: Word): Set<string> {
  return new Set(
    [word.word, word.opposite ?? '', ...(word.synonyms ?? []), ...(word.accepted_names ?? [])]
      .map((name) => nameKey(name))
      .filter((name) => name !== '')
  );
}

/** Close to the word: of one of its categories, or of a category related to them. */
function isClose(word: Word, foil: Word): boolean {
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
function kindsAt(level: number, word: Word): ((foil: Word) => boolean)[] {
  const close = (foil: Word) => isClose(word, foil);
  const far = (foil: Word) => !close(foil);
  if (level < CLOSER_FROM) return [far, far];
  if (level <= CLOSEST_ABOVE) return [close, far, far];
  return [close, close, far];
}

/**
 * The round for a word, or null when it has no answer to ask for. Wrong
 * options are other words of its class, never a synonym, accepted name or its
 * opposite, nor a word that lists it as a synonym of its own.
 */
export function relationRound(
  word: Word,
  level: number,
  bank: readonly Word[],
  random: Random = Math.random
): RelationRound | null {
  const relation: Relation = word.opposite?.trim() ? 'opposite' : 'synonym';
  const answer = relation === 'opposite' ? word.opposite!.trim() : acceptedSynonyms(word)[0];
  if (!answer) return null;

  const banned = ownNames(word);
  const own = nameKey(word.word);
  const cls = classOf(word);
  const pool = bank.filter((candidate) => {
    if (candidate.id === word.id || classOf(candidate) !== cls) return false;
    const key = nameKey(candidate.word);
    if (!key || banned.has(key)) return false;
    return !(candidate.synonyms ?? []).some((name) => nameKey(name) === own);
  });

  const kinds = kindsAt(level, word);
  let left = shuffleArray([...pool], random);
  const foils: string[] = [];
  for (const fits of [...kinds, ...kinds.map(() => () => true)]) {
    if (foils.length === kinds.length) break;
    const foil = left.find(fits);
    if (!foil) continue;
    foils.push(foil.word.trim());
    left = left.filter((candidate) => nameKey(candidate.word) !== nameKey(foil.word));
  }
  if (foils.length === 0) return null;

  const options = shuffleArray([answer, ...foils], random);
  return { word, relation, answer, options, answerIndex: options.indexOf(answer) };
}
