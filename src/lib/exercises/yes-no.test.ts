import { describe, it, expect } from 'vitest';
import { seededRandom } from '../../../tests/random';
import { WORDS_ES } from '$lib/data/words-es';
import { couldBelongTo } from '$lib/engine/category-relations';
import es from '$lib/i18n/es.json';
import { CATEGORIES, getWordCategories, type Word } from '$lib/types';
import { featureValue, yesNoRounds, type Translate } from './yes-no';

const t: Translate = (key, params) => {
  const value = key.split('.').reduce<any>((node, part) => node?.[part], es);
  if (typeof value !== 'string') return key;
  return params ? Object.entries(params).reduce((str, [k, v]) => str.replace(`{${k}}`, v), value) : value;
};

const rounds = (words: Word[] = WORDS_ES.slice(0, 40), seed = 1) =>
  yesNoRounds(words, WORDS_ES, t, seededRandom(seed));

describe('yesNoRounds', () => {
  it('makes one round per word, a statement per type, with its correction', () => {
    const all = rounds();
    expect(all).toHaveLength(40);
    for (const round of all) {
      expect(round.statement.trim()).not.toBe('');
      expect(round.correction.trim()).not.toBe('');
      expect(['category', 'location', 'function']).toContain(round.type);
    }
    expect(new Set(all.map((r) => r.type)).size).toBe(3);
  });

  it('makes about half the statements true', () => {
    for (const seed of [1, 2, 3]) {
      const all = rounds(WORDS_ES.slice(0, 40), seed);
      const trueCount = all.filter((r) => r.isTrue).length;
      expect(trueCount).toBeGreaterThanOrEqual(15);
      expect(trueCount).toBeLessThanOrEqual(25);
    }
  });

  it('a true statement says the word’s own value; a false one says another', () => {
    for (const round of rounds(WORDS_ES.slice(0, 120), 4)) {
      const own = featureValue(round.word, round.type, t);
      if (round.isTrue) {
        expect(round.statement).toBe(t(`exercises.yes_no.statement_${round.type}`, { value: own }));
        expect(round.correction).toBe(t('exercises.yes_no.correction_true', {
          text: t(`exercises.yes_no.statement_${round.type}`, { value: own }),
        }));
      } else {
        expect(round.statement).not.toBe(t(`exercises.yes_no.statement_${round.type}`, { value: own }));
        expect(round.correction).toBe(t(`exercises.yes_no.correction_false_${round.type}`, { value: own }));
      }
    }
  });

  it('a false category statement is a category the word could not belong to', () => {
    const falseCat = rounds(WORDS_ES.slice(0, 200), 5).filter((r) => !r.isTrue && r.type === 'category');
    expect(falseCat.length).toBeGreaterThan(0);
    for (const round of falseCat) {
      const category = CATEGORIES.find(
        (c) => t(`exercises.yes_no.statement_category`, { value: t(`categories.${c}`) }) === round.statement
      )!;
      expect(category, round.word.word).toBeDefined();
      expect(couldBelongTo(round.word, category), `${round.word.word} / ${category}`).toBe(false);
    }
  });

  it('a false location or function comes from a word sharing none of its categories', () => {
    const falseOther = rounds(WORDS_ES.slice(0, 200), 6).filter((r) => !r.isTrue && r.type !== 'category');
    expect(falseOther.length).toBeGreaterThan(0);
    for (const round of falseOther) {
      const own = new Set(getWordCategories(round.word));
      expect(round.statement).not.toContain(featureValue(round.word, round.type, t));
      const sources = WORDS_ES.filter(
        (w) =>
          t(`exercises.yes_no.statement_${round.type}`, { value: featureValue(w, round.type, t) }) === round.statement
      );
      const apart = sources.filter((source) => !getWordCategories(source).some((c) => own.has(c)));
      expect(apart.length, round.word.word).toBeGreaterThan(0);
    }
  });

  it('is repeatable for a given seed, and different across seeds', () => {
    expect(rounds(WORDS_ES.slice(0, 20), 9)).toEqual(rounds(WORDS_ES.slice(0, 20), 9));
    const one = rounds(WORDS_ES.slice(0, 20), 1).map((r) => r.statement).join('|');
    const two = rounds(WORDS_ES.slice(0, 20), 2).map((r) => r.statement).join('|');
    expect(one).not.toBe(two);
  });
});
