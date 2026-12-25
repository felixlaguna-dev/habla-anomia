import { describe, it, expect } from 'vitest';
import { seededRandom } from '../../../tests/random';
import { WORDS_ES } from '$lib/data/words-es';
import { couldBelongTo } from '$lib/engine/category-relations';
import { CATEGORIES, hasCategorySpread, type Category, type Word } from '$lib/types';
import { binsOf, sortingRounds } from './category-sorting';

const byName = (name: string): Word => WORDS_ES.find((w) => w.word === name)!;
const binsFor = (word: Word, categories: Category[]) => {
  // One word of each single category, so the session's bins are exactly those.
  const fillers = categories.map((c) => WORDS_ES.find((w) => w.categories.length === 1 && w.categories[0] === c)!);
  const session = [word, ...fillers.filter((w) => w.id !== word.id)];
  const rounded = sortingRounds(session, seededRandom(1));
  return rounded.find((r) => r.word.id === word.id) ?? null;
};

describe('binsOf', () => {
  it('lists the categories of the session words, once each, in order', () => {
    expect(binsOf([byName('perro'), byName('pollo'), byName('manzana')])).toEqual(['animals', 'food']);
  });
});

describe('sortingRounds', () => {
  it('right bins are exactly the ones the word could belong to', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const categories = [...CATEGORIES].sort(() => seededRandom(seed)() - 0.5).slice(0, 4);
      const session = WORDS_ES.filter((w) => w.categories.some((c) => categories.includes(c))).slice(0, 12);
      for (const round of sortingRounds(session, seededRandom(seed))) {
        round.bins.forEach((bin, i) => {
          expect(round.answers.includes(i), `${round.word.word} / ${bin}`).toBe(couldBelongTo(round.word, bin));
        });
        expect(round.answers.length).toBeGreaterThan(0);
        expect(round.answers.length).toBeLessThan(round.bins.length);
      }
    }
  });

  it('accepts a borderline category and a category that takes the word in', () => {
    const cats: Category[] = ['animals', 'tools', 'food', 'nature'];
    // gato: tools is borderline, nature takes animals in
    expect(binsFor(byName('gato'), cats)!.answers).toEqual([0, 1, 3]);
    // perro: nature takes animals in, not tools
    expect(binsFor(byName('perro'), cats)!.answers).toEqual([0, 3]);
    // vaca: food is borderline as well
    expect(binsFor(byName('vaca'), cats)!.answers).toEqual([0, 2, 3]);
  });

  it('never makes a wrong bin of one the word could be said to belong to', () => {
    const session = WORDS_ES.slice(0, 30);
    for (const round of sortingRounds(session, seededRandom(2))) {
      const wrong = round.bins.filter((_, i) => !round.answers.includes(i));
      for (const bin of wrong) expect(couldBelongTo(round.word, bin), `${round.word.word} / ${bin}`).toBe(false);
    }
  });

  it('leaves out a word that fits every bin (nothing to decide)', () => {
    const perro = byName('perro');
    expect(binsFor(perro, ['animals', 'nature'])).toBeNull();
    expect(binsFor(perro, ['animals', 'food', 'tools', 'nature'])).not.toBeNull();
  });

  it('keeps the session bins the same, in the same order, in every round', () => {
    const session = ['perro', 'gato', 'martillo', 'pan', 'árbol', 'coche'].map(byName);
    const rounds = sortingRounds(session, seededRandom(3));
    const bins = binsOf(session);
    expect(bins).toEqual(['animals', 'tools', 'food', 'nature', 'vehicles']);
    expect(rounds).toHaveLength(session.length);
    for (const round of rounds) expect(round.bins).toEqual(bins);
    expect(hasCategorySpread(session)).toBe(true);
  });

  it('every round holds one of the session words', () => {
    const session = WORDS_ES.slice(0, 20);
    const ids = new Set(session.map((w) => w.id));
    const rounds = sortingRounds(session, seededRandom(4));
    expect(new Set(rounds.map((r) => r.word.id)).size).toBe(rounds.length);
    for (const round of rounds) expect(ids.has(round.word.id)).toBe(true);
  });
});
