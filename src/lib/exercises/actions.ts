// The rounds of "Acciones": the cue is who does what — the subject and what
// (or where) they act on — and the verb has to be found among other verbs that
// would not fit that cue. Pure: the view shows the cue, the options and, once
// the answer is out, the photo of the action.

import { CLOSER_FROM } from '$lib/engine/foils';
import type { Random } from '$lib/engine/selection';
import type { Word } from '$lib/types';
import { shuffleArray } from '$lib/utils/shuffle';
import { nameKey } from './sources/source';

export interface ActionRound {
  readonly word: Word;
  /** Who does it, with its article: "El niño". */
  readonly who: string;
  /** What they do it to, or where: "una manzana". */
  readonly what: string;
  /** The answer and the wrong options, in the order shown. */
  readonly options: readonly string[];
  readonly answerIndex: number;
}

/**
 * The round for an action word, or null when it has no who/what. Wrong options
 * are other action words — three options below level 2, four from level 2 on —
 * never a verb of the word's `avoid` list (one that would fit the cue too).
 */
export function actionRound(
  word: Word,
  level: number,
  verbs: readonly Word[],
  random: Random = Math.random
): ActionRound | null {
  const action = word.action;
  if (!action || !action.who.trim() || !action.what.trim()) return null;

  const avoid = new Set(action.avoid ?? []);
  const pool = verbs.filter((verb) => verb.id !== word.id && verb.action && !avoid.has(verb.id));
  const wanted = level < CLOSER_FROM ? 2 : 3;
  const foils: string[] = [];
  for (const verb of shuffleArray(pool, random)) {
    if (foils.length === wanted) break;
    if (foils.some((foil) => nameKey(foil) === nameKey(verb.word))) continue;
    foils.push(verb.word.trim());
  }
  if (foils.length === 0) return null;

  const answer = word.word.trim();
  const options = shuffleArray([answer, ...foils], random);
  return { word, who: action.who.trim(), what: action.what.trim(), options, answerIndex: options.indexOf(answer) };
}
