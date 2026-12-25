import { describe, it, expect } from 'vitest';
import { seededRandom } from '../../../tests/random';
import { WORDS_ES } from '$lib/data/words-es';
import type { Word } from '$lib/types';
import { actionRound, type ActionRound } from './actions';
import { nameKey } from './sources/source';

const verbs = WORDS_ES.filter((w) => w.categories.includes('actions'));
const roundOf = (word: Word, level = 3, seed = 1): ActionRound => {
  const round = actionRound(word, level, verbs, seededRandom(seed));
  if (!round) throw new Error(`no round for ${word.word}`);
  return round;
};
const foilsOf = (round: ActionRound) => round.options.filter((_, i) => i !== round.answerIndex);

describe('the action words', () => {
  it('all have who and what for the cue, and any verb they avoid is another action word', () => {
    expect(verbs).toHaveLength(29);
    const ids = new Set(verbs.map((w) => w.id));
    for (const verb of verbs) {
      expect(verb.action, verb.word).toBeDefined();
      expect(verb.action!.who.trim(), verb.word).not.toBe('');
      expect(verb.action!.what.trim(), verb.word).not.toBe('');
      for (const avoided of verb.action!.avoid ?? []) {
        expect(ids.has(avoided), `${verb.word} avoids ${avoided}`).toBe(true);
        expect(avoided).not.toBe(verb.id);
      }
    }
  });
});

describe('actionRound', () => {
  it('every verb gets a round with its who and what, the verb as answer, 3 or 4 distinct options', () => {
    for (const verb of verbs) {
      const round = roundOf(verb);
      expect(round.who).toBe(verb.action!.who);
      expect(round.what).toBe(verb.action!.what);
      expect(round.options[round.answerIndex], verb.word).toBe(verb.word);
      expect(new Set(round.options.map(nameKey)).size, verb.word).toBe(round.options.length);
      expect([3, 4], verb.word).toContain(round.options.length);
    }
  });

  it('never offers a verb that would also fit the cue', () => {
    for (const verb of verbs) {
      const avoid = new Set(verb.action!.avoid ?? []);
      for (const foil of foilsOf(roundOf(verb))) {
        const candidate = verbs.find((v) => nameKey(v.word) === nameKey(foil))!;
        expect(avoid.has(candidate.id), `${verb.word} → ${foil}`).toBe(false);
      }
    }
  });

  it('wrong options are other verbs', () => {
    for (const verb of verbs) {
      for (const foil of foilsOf(roundOf(verb))) {
        expect(verbs.some((v) => nameKey(v.word) === nameKey(foil)), `${verb.word} → ${foil}`).toBe(true);
        expect(nameKey(foil)).not.toBe(nameKey(verb.word));
      }
    }
  });

  it('offers three options below level 2 and four from level 2 on', () => {
    const comer = verbs.find((w) => w.word === 'comer')!;
    expect(roundOf(comer, 1).options).toHaveLength(3);
    expect(roundOf(comer, 1.9).options).toHaveLength(3);
    expect(roundOf(comer, 2).options).toHaveLength(4);
    expect(roundOf(comer, 5).options).toHaveLength(4);
  });

  it('is repeatable for a given seed, and varies across seeds', () => {
    const comer = verbs.find((w) => w.word === 'comer')!;
    expect(roundOf(comer, 3, 7)).toEqual(roundOf(comer, 3, 7));
    const seen = new Set([1, 2, 3, 4, 5, 6, 7, 8].map((seed) => roundOf(comer, 3, seed).options.join()));
    expect(seen.size).toBeGreaterThan(1);
  });

  it('returns null for a word with no who or what', () => {
    const plain: Word = { ...verbs[0], action: undefined };
    expect(actionRound(plain, 3, verbs, seededRandom(1))).toBeNull();
  });
});
