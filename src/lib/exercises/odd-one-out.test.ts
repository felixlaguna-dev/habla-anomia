import { describe, it, expect } from 'vitest';
import { seededRandom } from '../../../tests/random';
import { WORDS_ES } from '$lib/data/words-es';
import { couldBelongTo } from '$lib/engine/category-relations';
import { getWordCategories } from '$lib/types';
import { oddRounds } from './odd-one-out';

const roundsWith = (seed = 1) => oddRounds(WORDS_ES, WORDS_ES, seededRandom(seed));

describe('oddRounds', () => {
  it('makes a round for most words, each with four distinct cards', { timeout: 60_000 }, () => {
    const rounds = roundsWith();
    expect(rounds.length).toBeGreaterThan(WORDS_ES.length / 2);
    for (const round of rounds) {
      expect(new Set(round.cards.map((card) => card.id)).size).toBe(4);
      expect(round.cards[round.intruderIndex]).toBe(round.intruder);
    }
  });

  it('the three others all belong to the round category, and the intruder cannot', { timeout: 60_000 }, () => {
    for (const round of roundsWith()) {
      const others = round.cards.filter((_, i) => i !== round.intruderIndex);
      for (const other of others) {
        expect(getWordCategories(other), other.word).toContain(round.category);
      }
      expect(couldBelongTo(round.intruder, round.category), round.intruder.word).toBe(false);
    }
  });

  it('none of the three could belong to any category of the intruder', { timeout: 60_000 }, () => {
    for (const round of roundsWith(2)) {
      const intruderCats = getWordCategories(round.intruder);
      const others = round.cards.filter((_, i) => i !== round.intruderIndex);
      for (const other of others) {
        for (const category of intruderCats) {
          expect(couldBelongTo(other, category), `${other.word} vs ${round.intruder.word} (${category})`).toBe(false);
        }
      }
    }
  });

  it('every round names the category its three others share', { timeout: 60_000 }, () => {
    for (const round of roundsWith(3)) {
      const others = round.cards.filter((_, i) => i !== round.intruderIndex);
      const shared = getWordCategories(others[0]).filter((category) =>
        others.every((other) => getWordCategories(other).includes(category))
      );
      expect(shared).toContain(round.category);
    }
  });

  it('drops an intruder that cannot stand out (every word is an animal or could be)', () => {
    const gato = WORDS_ES.find((w) => w.word === 'gato')!;
    const pool = WORDS_ES.filter((w) => ['animals', 'nature', 'tools'].some((c) => w.categories.includes(c as never)));
    const rounds = oddRounds([gato], pool, seededRandom(1));
    for (const round of rounds) {
      expect(couldBelongTo(gato, round.category)).toBe(false);
      for (const card of round.cards.filter((_, i) => i !== round.intruderIndex)) {
        expect(couldBelongTo(card, 'animals')).toBe(false);
        expect(couldBelongTo(card, 'tools')).toBe(false);
      }
    }
    // A pool of nothing but animals leaves gato no category to stand out from.
    const onlyAnimals = WORDS_ES.filter((w) => w.categories.length === 1 && w.categories[0] === 'animals');
    expect(oddRounds([gato], onlyAnimals, seededRandom(1))).toEqual([]);
  });

  it('is repeatable for a given seed', () => {
    const a = oddRounds(WORDS_ES.slice(0, 20), WORDS_ES, seededRandom(5));
    const b = oddRounds(WORDS_ES.slice(0, 20), WORDS_ES, seededRandom(5));
    expect(a).toEqual(b);
  });
});
