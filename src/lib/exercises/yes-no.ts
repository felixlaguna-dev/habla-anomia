// The statements of "true or false": about a word's category, place or
// function, half of them true and half false. Pure: the view passes the
// translation and draws the statements.

import { categoriesWithout } from '$lib/engine/category-relations';
import type { Random } from '$lib/engine/selection';
import { getWordCategories, type Word } from '$lib/types';
import { shuffleArray } from '$lib/utils/shuffle';

export type StatementType = 'category' | 'location' | 'function';

export interface YesNoRound {
  readonly word: Word;
  readonly type: StatementType;
  /** What the patient judges true or false. */
  readonly statement: string;
  readonly isTrue: boolean;
  /** The truth told plainly: shown and spoken once the answer is out. */
  readonly correction: string;
}

/** A sentence of the interface in the patient's language. */
export type Translate = (key: string, params?: Record<string, string>) => string;

export function statementText(type: StatementType, value: string, t: Translate): string {
  return t(`exercises.yes_no.statement_${type}`, { value });
}

/** What a statement of this type is about: a category in words, or a phrase of the word itself. */
export function featureValue(word: Word, type: StatementType, t: Translate): string {
  if (type === 'category') return t(`categories.${word.features.category}`);
  return word.features[type];
}

/**
 * A value plainly not the word's: a category it could not be said to belong
 * to, or a feature of a word of another class (one sharing none of its categories).
 */
function falseValue(
  word: Word,
  type: StatementType,
  pool: readonly Word[],
  t: Translate,
  random: Random
): string | null {
  if (type === 'category') {
    const otherCats = categoriesWithout(word);
    if (otherCats.length === 0) return null;
    return t(`categories.${shuffleArray(otherCats, random)[0]}`);
  }
  const wordCats = new Set(getWordCategories(word));
  const correctVal = featureValue(word, type, t).trim().toLowerCase();
  const candidates = pool.filter((other) => {
    if (other.id === word.id) return false;
    if (getWordCategories(other).some((c) => wordCats.has(c))) return false;
    const val = featureValue(other, type, t).trim();
    return val !== '' && val.toLowerCase() !== correctVal;
  });
  if (candidates.length === 0) return null;
  return featureValue(shuffleArray(candidates, random)[0], type, t);
}

/**
 * A round per word: one statement each, of a random type, true for about half
 * the session (shuffled so true and false interleave). A word that cannot get
 * a false statement gets a true one.
 */
export function yesNoRounds(
  words: readonly Word[],
  pool: readonly Word[],
  t: Translate,
  random: Random = Math.random
): YesNoRound[] {
  const types: StatementType[] = ['category', 'location', 'function'];
  const trueCount = Math.ceil(words.length / 2);
  const mask = shuffleArray(
    [...Array<boolean>(trueCount).fill(true), ...Array<boolean>(words.length - trueCount).fill(false)],
    random
  );
  const deduped = [...new Map([...words, ...pool].map((w) => [w.id, w])).values()];

  const rounds: YesNoRound[] = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const type = shuffleArray(types, random)[0];
    const trueVal = featureValue(word, type, t);
    if (!trueVal.trim()) continue;
    const trueStatement = statementText(type, trueVal, t);

    let statement = trueStatement;
    let isTrue = mask[i];
    if (!isTrue) {
      const wrong = falseValue(word, type, deduped, t, random);
      if (wrong === null) isTrue = true;
      else statement = statementText(type, wrong, t);
    }

    rounds.push({
      word,
      type,
      statement,
      isTrue,
      correction: isTrue
        ? t('exercises.yes_no.correction_true', { text: trueStatement })
        : t(`exercises.yes_no.correction_false_${type}`, { value: trueVal }),
    });
  }
  return rounds;
}
