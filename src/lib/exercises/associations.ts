// The rounds of "Associations": a few of a word's associations are the cue,
// and the word has to be found among other words that share none of them.
// Pure: the view shows the cues and the options and speaks the answer.

import type { Random } from '$lib/engine/selection';
import type { Word } from '$lib/types';
import { shuffleArray } from '$lib/utils/shuffle';
import { nameKey } from './sources/source';
import { classOf } from './sources/words';
import { chooseFoils } from './text-foils';

/** Most cue items shown: enough to tell the word apart without crowding it. */
export const MOST_CUES = 3;

export interface AssociationRound {
  readonly word: Word;
  /** The cue: some of the word's associations, in the order shown. */
  readonly cues: readonly string[];
  /** The answer and the wrong options, in the order shown. */
  readonly options: readonly string[];
  readonly answerIndex: number;
}

/** Each word's cue list, worked out once: a round compares a word with the whole bank. */
const CUE_ITEMS = new WeakMap<Word, string[]>();

/** The cue items of a word: its associations, trimmed, no empty ones, no repeats and not its own name. */
export function associationsOf(word: Word): string[] {
  let items = CUE_ITEMS.get(word);
  if (!items) {
    const seen = new Set<string>([nameKey(word.word)]);
    items = word.features.associations
      .split(',')
      .map((item) => item.trim())
      .filter((item) => {
        const key = nameKey(item);
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    CUE_ITEMS.set(word, items);
  }
  return items;
}

/**
 * A round for a word: up to three of its associations as the cue, and the word
 * among other words of its class that share none of the cue items — nor are a
 * synonym, an accepted name or a cue item themselves.
 */
export function associationRound(
  word: Word,
  level: number,
  bank: readonly Word[],
  random: Random = Math.random
): AssociationRound | null {
  const items = associationsOf(word);
  if (items.length === 0) return null;
  const cues = shuffleArray(items, random).slice(0, MOST_CUES);

  const cueKeys = new Set(cues.map(nameKey));
  const banned = new Set(
    [word.word, ...(word.synonyms ?? []), ...(word.accepted_names ?? [])].map(nameKey)
  );
  const cls = classOf(word);
  const pool = bank.filter((candidate) => {
    if (candidate.id === word.id || classOf(candidate) !== cls) return false;
    const key = nameKey(candidate.word);
    if (!key || banned.has(key) || cueKeys.has(key)) return false;
    return !associationsOf(candidate).some((item) => cueKeys.has(nameKey(item)));
  });

  const foils = chooseFoils(word, level, pool, random);
  if (foils.length === 0) return null;
  const answer = word.word.trim();
  const options = shuffleArray([answer, ...foils], random);
  return { word, cues, options, answerIndex: options.indexOf(answer) };
}
