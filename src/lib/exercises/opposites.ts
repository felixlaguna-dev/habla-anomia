// The rounds of "opposites and synonyms": for a word, its right answer (its
// opposite when it has one, a synonym otherwise) and the wrong options, chosen
// on purpose. Pure: the view draws the options and speaks the answer.

import type { Random } from '$lib/engine/selection';
import type { Word } from '$lib/types';
import { shuffleArray } from '$lib/utils/shuffle';
import { nameKey } from './sources/source';
import { classOf } from './sources/words';
import { chooseFoils } from './text-foils';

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

  const foils = chooseFoils(word, level, pool, random);
  if (foils.length === 0) return null;

  const options = shuffleArray([answer, ...foils], random);
  return { word, relation, answer, options, answerIndex: options.indexOf(answer) };
}
